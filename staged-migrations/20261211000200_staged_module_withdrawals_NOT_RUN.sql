-- 20261211000200_staged_module_withdrawals_NOT_RUN.sql
--
-- STAGED. NOT APPLIED. Nothing in this file has been run against the live
-- project. It is here so that, once the owner approves the withdraw, it is one
-- command:  supabase db push --include-all  (or paste in the SQL editor).
--
-- Three independent changes, each reversible and each recorded in the header.
--
-- 1. Retire TED_SPREAD. The series has not moved since 2022-01-21 (1,785 days
--    at the time of the audit) because the Fed discontinued the TED rate in
--    January 2022. It is still is_active = true and still carries a value
--    (0.09 bps), so any page that reads it publishes a five-year-old number as
--    current. Rollback: UPDATE metrics SET is_active = true WHERE id = 'TED_SPREAD';
--
-- 2. Deactivate the four BRICS aggregate series behind the Brics Trade
--    Settlement and Central Bank Gold Purchases labs. All four are already
--    inactive at the time of writing; this is an idempotent restatement so the
--    withdraw survives an ingest that tries to reactivate them.
--    Rollback: set is_active = true on the same four ids.
--
-- 3. Deactivate the five China debt composites that the strip, the hero, the
--    metric pages and the methods page still read. Same note: already inactive,
--    restated for safety. The composite formulas are wrong (a 2031 IMF WEO
--    projection divided by today's central government debt, and credit/GDP fed
--    in as 281,351.572 where a ratio was expected), so they must not come back
--    without a rebuild.
--    Rollback: set is_active = true on the same five ids.
--
-- 4. Bound the zombie desk's at-risk sum. vw_corporate_zombie_stress_summary
--    reports total_debt_at_risk_usd = 7,582,008,008,626 (7.58 trillion dollars)
--    across 37 issuers, of which 5 are zombies. The largest single totalDebt
--    seen in the most recent interest_coverage_ratio rows is 45.6 billion, so
--    the sum cannot be right as published. Cause not yet confirmed; the likely
--    path is calculation_inputs->>'totalDebt' carrying total liabilities rather
--    than debt for financial issuers, with no bound. This adds an explicit
--    plausibility bound and reports the excluded rows instead of summing them
--    silently. The original total stays available as total_debt_at_risk_raw_usd
--    so the discrepancy is visible, not hidden.

BEGIN;

UPDATE public.metrics
   SET is_active = false
 WHERE id = 'TED_SPREAD'
   AND is_active IS DISTINCT FROM false;

UPDATE public.metrics
   SET is_active = false
 WHERE id IN (
   'BRICS_GDP_PPP_TN',
   'BRICS_GOLD_HOLDINGS_TONNES',
   'BRICS_GOLD_SHARE_PCT',
   'BRICS_USD_RESERVE_SHARE_PCT'
 )
   AND is_active IS DISTINCT FROM false;

UPDATE public.metrics
   SET is_active = false
 WHERE id IN (
   'CN_ICEBERG_RATIO',
   'CN_LGFV_DEBT_TN',
   'CN_MONETIZATION_PRESSURE',
   'CN_DEBT_WALL_PROXIMITY',
   'CN_LAND_FISCAL_DEPENDENCE_PCT'
 )
   AND is_active IS DISTINCT FROM false;

-- 4. zombie at-risk bound -------------------------------------------------
-- Dropped and recreated rather than CREATE OR REPLACE: the new definition adds
-- two columns in the middle, and Postgres refuses to replace a view whose
-- existing columns change position or name. No CASCADE, so if anything depends
-- on this view the statement fails and the transaction aborts with nothing
-- applied, which is the behaviour we want.
DROP VIEW IF EXISTS public.vw_corporate_zombie_stress_summary;

CREATE VIEW public.vw_corporate_zombie_stress_summary AS
WITH active_issuers AS (
  SELECT id, cik, ticker, issuer_name, sector
  FROM public.sec_corporate_issuers
  WHERE is_active = true
),
latest_zombie_signals AS (
  SELECT DISTINCT ON (issuer_id, signal_id)
    issuer_id, signal_id, numeric_value, unit, calculation_inputs, observed_at
  FROM public.sec_corporate_signals
  WHERE signal_id IN ('interest_coverage_ratio', 'pro_forma_refi_icr', 'zombie_tier', 'cash_runway_quarters')
  ORDER BY issuer_id, signal_id, observed_at DESC, created_at DESC
),
issuer_metrics AS (
  SELECT
    ai.id AS issuer_id,
    ai.ticker,
    ai.sector,
    icr.numeric_value AS current_icr,
    refi.numeric_value AS pro_forma_icr,
    tier.unit AS zombie_tier,
    runway.numeric_value AS cash_runway,
    COALESCE((refi.calculation_inputs->>'totalDebt')::numeric, (icr.calculation_inputs->>'totalDebt')::numeric, 0) AS total_debt,
    GREATEST(icr.observed_at, refi.observed_at, tier.observed_at) AS latest_observed_at
  FROM active_issuers ai
  LEFT JOIN latest_zombie_signals icr ON icr.issuer_id = ai.id AND icr.signal_id = 'interest_coverage_ratio'
  LEFT JOIN latest_zombie_signals refi ON refi.issuer_id = ai.id AND refi.signal_id = 'pro_forma_refi_icr'
  LEFT JOIN latest_zombie_signals tier ON tier.issuer_id = ai.id AND tier.signal_id = 'zombie_tier'
  LEFT JOIN latest_zombie_signals runway ON runway.issuer_id = ai.id AND runway.signal_id = 'cash_runway_quarters'
),
flagged AS (
  SELECT *,
    (current_icr < 1.0 OR (current_icr >= 1.0 AND pro_forma_icr < 1.0)) AS at_risk,
    -- 500bn of debt for one issuer is not credible in this universe; the largest
    -- figure actually observed is 45.6bn. Rows above the bound are excluded from
    -- the sum and counted, never silently added.
    (total_debt <= 500000000000) AS debt_plausible
  FROM issuer_metrics
)
SELECT
  COUNT(*)::integer AS total_active_issuers,
  COUNT(*) FILTER (WHERE current_icr IS NOT NULL)::integer AS scanned_issuers,
  COUNT(*) FILTER (WHERE current_icr < 1.0)::integer AS confirmed_zombies_count,
  ROUND((COUNT(*) FILTER (WHERE current_icr < 1.0)::numeric / NULLIF(COUNT(*) FILTER (WHERE current_icr IS NOT NULL), 0)) * 100, 1) AS confirmed_zombies_pct,
  COUNT(*) FILTER (WHERE current_icr >= 1.0 AND pro_forma_icr < 1.0)::integer AS rollover_zombies_count,
  ROUND((COUNT(*) FILTER (WHERE current_icr >= 1.0 AND pro_forma_icr < 1.0)::numeric / NULLIF(COUNT(*) FILTER (WHERE current_icr IS NOT NULL), 0)) * 100, 1) AS rollover_zombies_pct,
  COALESCE(SUM(total_debt) FILTER (WHERE at_risk AND debt_plausible), 0)::numeric AS total_debt_at_risk_usd,
  COALESCE(SUM(total_debt) FILTER (WHERE at_risk), 0)::numeric AS total_debt_at_risk_raw_usd,
  COUNT(*) FILTER (WHERE at_risk AND NOT debt_plausible)::integer AS at_risk_issuers_excluded_for_scale,
  ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY cash_runway)::numeric, 1) AS median_distress_cash_runway,
  MAX(latest_observed_at) AS latest_observed_at
FROM flagged;

ALTER VIEW public.vw_corporate_zombie_stress_summary SET (security_invoker = true);
GRANT SELECT ON public.vw_corporate_zombie_stress_summary TO anon, authenticated;

COMMIT;
