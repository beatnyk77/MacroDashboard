-- =====================================================
-- 20261117200000_security_subscriber_hardening.sql
-- Security Hardening for Subscriber Acquisition & Metrics:
-- 1. Enforces server-side token generation on subscribers insert.
--    Prevents client-side double opt-in bypass (GQ-SEC-003).
-- 2. Revokes public execution of get_subscriber_stats() RPC
--    to prevent unauthorized disclosure of traction metrics (GQ-SEC-008).
-- =====================================================

-- 1. Ensure confirm_token has a cryptographically secure default
ALTER TABLE public.subscribers ALTER COLUMN confirm_token SET DEFAULT encode(gen_random_bytes(32), 'hex');

-- Server-side token generator trigger
CREATE OR REPLACE FUNCTION public.set_subscriber_token()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Force unpredictable 64-character token generated securely on the server
    NEW.confirm_token := encode(gen_random_bytes(32), 'hex');
    -- Always force pending status on initial insert
    NEW.status := 'pending';
    NEW.confirmed_at := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_subscriber_token ON public.subscribers;
CREATE TRIGGER trg_set_subscriber_token
BEFORE INSERT ON public.subscribers
FOR EACH ROW
EXECUTE FUNCTION public.set_subscriber_token();

COMMENT ON FUNCTION public.set_subscriber_token() IS
    'Guarantees confirm_token is generated cryptographically server-side, preventing client token spoofing.';

-- 2. Revoke public execution on get_subscriber_stats()
REVOKE EXECUTE ON FUNCTION public.get_subscriber_stats() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_subscriber_stats() TO service_role;

COMMENT ON FUNCTION public.get_subscriber_stats() IS
    'Restricted to service_role to protect confidential traction and subscriber telemetry.';
