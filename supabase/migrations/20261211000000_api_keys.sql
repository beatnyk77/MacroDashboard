-- =====================================================
-- API keys for the public REST API (/api/v1)
-- =====================================================
-- Keys are stored as SHA-256 hashes only; the plaintext key is returned once by
-- the checkout verify function and never persisted. Validation, the daily quota
-- and the usage counter live in api_key_check() so the Cloudflare Pages Function
-- can authenticate with the public anon key and never needs a service key to
-- read this table.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.api_keys (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash              text NOT NULL UNIQUE,
  key_prefix            text NOT NULL,
  email                 text NOT NULL,
  plan                  text NOT NULL DEFAULT 'pro' CHECK (plan IN ('free', 'pro', 'test')),
  status                text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  daily_limit           integer NOT NULL DEFAULT 100,
  requests_today        integer NOT NULL DEFAULT 0,
  usage_date            date NOT NULL DEFAULT CURRENT_DATE,
  created_at            timestamptz NOT NULL DEFAULT NOW(),
  last_used_at          timestamptz,
  expires_at            timestamptz,
  razorpay_order_id     text,
  razorpay_payment_id   text UNIQUE,
  payment_mode          text CHECK (payment_mode IN ('test', 'live'))
);

COMMENT ON TABLE public.api_keys IS 'Hashed API keys for the public REST API. No client role has direct access; see api_key_check().';
COMMENT ON COLUMN public.api_keys.key_hash IS 'SHA-256 hex of the plaintext key. The plaintext is never stored.';
COMMENT ON COLUMN public.api_keys.requests_today IS 'Requests used on usage_date; reset by api_key_check() at the first call of a new day.';

CREATE INDEX IF NOT EXISTS api_keys_email_idx ON public.api_keys (email);

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_keys FROM anon, authenticated;

-- No policies are defined on purpose: only the service role (key issuing after a
-- verified payment) and the SECURITY DEFINER function below can touch this table.

CREATE OR REPLACE FUNCTION public.api_key_check(p_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_row  public.api_keys%ROWTYPE;
BEGIN
  IF p_key IS NULL OR length(p_key) < 8 THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid');
  END IF;

  v_hash := encode(digest(p_key, 'sha256'), 'hex');

  SELECT * INTO v_row FROM public.api_keys WHERE key_hash = v_hash;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid');
  END IF;

  IF v_row.status <> 'active' THEN
    RETURN jsonb_build_object('valid', false, 'reason', v_row.status);
  END IF;

  IF v_row.expires_at IS NOT NULL AND v_row.expires_at < NOW() THEN
    UPDATE public.api_keys SET status = 'expired' WHERE id = v_row.id;
    RETURN jsonb_build_object('valid', false, 'reason', 'expired', 'expires_at', v_row.expires_at);
  END IF;

  IF v_row.usage_date <> CURRENT_DATE THEN
    UPDATE public.api_keys
       SET requests_today = 0, usage_date = CURRENT_DATE
     WHERE id = v_row.id;
    v_row.requests_today := 0;
  END IF;

  IF v_row.requests_today >= v_row.daily_limit THEN
    RETURN jsonb_build_object(
      'valid', false,
      'reason', 'rate_limited',
      'limit', v_row.daily_limit,
      'plan', v_row.plan
    );
  END IF;

  UPDATE public.api_keys
     SET requests_today = requests_today + 1,
         last_used_at = NOW()
   WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'valid', true,
    'plan', v_row.plan,
    'limit', v_row.daily_limit,
    'remaining', v_row.daily_limit - v_row.requests_today - 1,
    'expires_at', v_row.expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.api_key_check(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.api_key_check(text) TO anon, authenticated;

COMMENT ON FUNCTION public.api_key_check(text) IS 'Validates an API key, enforces the daily quota and increments usage. Returns jsonb {valid, plan, limit, remaining, reason}.';
