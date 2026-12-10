-- =====================================================
-- Net Liquidity Z-Score composite (gq_net_liquidity_zscore)
-- =====================================================
-- The docs have advertised this composite since launch and it has never had a
-- series, so /api/v1/composite-scores has always reported it as missing. The
-- inputs were already being ingested daily: US_NET_LIQUIDITY_USD_BN is written by
-- sync_us_net_liquidity() from public.vw_net_liquidity.
--
-- Definition, taken from the view rather than invented here:
--   net liquidity (USD bn) = (WALCL - WTREGEN - RRPONTSYD * 1000) / 1000
--     WALCL      Fed total assets, weekly, millions USD  (FRED WALCL)
--     WTREGEN    Treasury General Account, millions USD  (FRED WTREGEN)
--     RRPONTSYD  Overnight reverse repo, billions USD    (FRED RRPONTSYD)
--   z = (value - mean) / stddev over a trailing window of 1300 daily observations
--       (about five years of business days), recomputed per observation date.
--   percentile = percent_rank over the full stored history.
--
-- Provenance is recorded as api_live because every input is a live FRED series;
-- the derived nature is carried in source_ref and in the catalog methodology note.
--
-- This migration adds the composite as its own metric id so the API, the docs and
-- the site can all read one series, and a sync function that keeps it in step
-- with the underlying series. Nothing is fabricated: if the underlying series has
-- no observation for a date, no composite row is written for that date.

begin;

INSERT INTO metrics (id, name, description, source_id, native_frequency, display_frequency, unit, unit_label, tier, category, expected_interval_days, methodology_note, is_active)
VALUES (
  'gq_net_liquidity_zscore',
  'Net Liquidity Z-Score',
  'Standardised US net liquidity: Fed total assets less the Treasury General Account less overnight reverse repo, expressed as a z-score against its trailing five-year distribution. Positive means liquidity is above its recent norm.',
  (SELECT id FROM data_sources WHERE name = 'FRED'),
  'daily', 'daily', 'z', 'z-score', 'core', 'liquidity', 5,
  'net liquidity (USD bn) = (WALCL - WTREGEN - RRPONTSYD * 1000) / 1000, from FRED series ingested daily. z = (value - mean) / stddev over a trailing window of 1300 daily observations, recomputed for each observation date; percentile is the rank over the full stored history. Derived from US_NET_LIQUIDITY_USD_BN via public.vw_net_liquidity. Not a forecast.',
  true
)
ON CONFLICT (id) DO UPDATE SET
  description = EXCLUDED.description,
  methodology_note = EXCLUDED.methodology_note,
  is_active = true;

CREATE OR REPLACE FUNCTION public.sync_net_liquidity_zscore()
RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_written integer;
BEGIN
  INSERT INTO public.metric_observations (metric_id, as_of_date, value, percentile, last_updated_at, provenance, source_ref)
  SELECT
    'gq_net_liquidity_zscore',
    as_of_date,
    ROUND(z_score::numeric, 4),
    ROUND(percentile::numeric, 1),
    NOW(),
    'api_live',
    'computed:vw_net_liquidity(WALCL-WTREGEN-RRPONTSYD) z over 1300 obs'
  FROM public.vw_net_liquidity
  WHERE as_of_date IS NOT NULL AND z_score IS NOT NULL
  ORDER BY as_of_date DESC
  LIMIT 60
  ON CONFLICT (metric_id, as_of_date) DO UPDATE SET
    value = EXCLUDED.value,
    percentile = EXCLUDED.percentile,
    source_ref = EXCLUDED.source_ref,
    last_updated_at = NOW();

  GET DIAGNOSTICS v_written = ROW_COUNT;
  RETURN v_written;
END;
$$;

COMMENT ON FUNCTION public.sync_net_liquidity_zscore() IS 'Copies the net liquidity z-score from vw_net_liquidity into metric_observations for gq_net_liquidity_zscore. Runs daily after sync_us_net_liquidity().';

-- Daily, ten minutes after the net liquidity sync at 06:45 UTC.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sync-net-liquidity-zscore-daily') THEN
    PERFORM cron.unschedule('sync-net-liquidity-zscore-daily');
  END IF;
END $$;

SELECT cron.schedule(
  'sync-net-liquidity-zscore-daily',
  '55 6 * * *',
  $job$ SELECT public.sync_net_liquidity_zscore(); $job$
);

SELECT public.sync_net_liquidity_zscore();

commit;
