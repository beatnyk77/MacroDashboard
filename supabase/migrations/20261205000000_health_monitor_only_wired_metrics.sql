-- Health monitor: only count metrics that something actually writes.
--
-- Why: vw_data_staleness_monitor (and _v2) listed every active metric, including ones
-- that no edge function, script or workflow has ever written (placeholders, removed
-- features, one-time batch loads). They showed up as "stale" forever and drowned the
-- real failures in the health alert.
--
-- How: metrics.has_writer (default true). Metrics known to have no writer are set to
-- false. The two monitor views filter on it. vw_latest_metrics (what the site reads) is
-- NOT changed, so tiles and pages keep showing the last known values.
-- Reversible: UPDATE public.metrics SET has_writer = true WHERE id = '...';
-- Classification came from a repo scan (supabase/functions, scripts, workflows) on 2026-12-05.

ALTER TABLE public.metrics ADD COLUMN IF NOT EXISTS has_writer boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.metrics.has_writer IS
  'false = no scheduled job writes this metric; excluded from the staleness monitor and health alert.';

UPDATE public.metrics SET has_writer = false WHERE id IN (
  'CN_MLF_RATE',
  'CN_PBOC_FED_GAP',
  'CN_REVERSE_REPO_7D',
  'CN_RRR_LARGE',
  'TOTAL_PUBLIC_DEBT',
  'GOLD_MONTHLY_RETURN',
  'US_TREASURY_GOLD_TONNES',
  'GOLD_SHANGHAI_USD',
  'CN_CREDIT_TOTAL',
  'GLOBAL_OTHER_SHARE_PCT',
  'JP_CREDIT_TOTAL',
  'GOLD_COMEX_SHANGHAI_SPREAD_PCT',
  'EU_CREDIT_TOTAL',
  'SILVER_SHANGHAI_USD',
  'SILVER_COMEX_SHANGHAI_SPREAD_PCT',
  'IN_WAGE_GROWTH',
  'IN_ENERGY_ELECTRICITY_CONS',
  'IN_ENERGY_RENEWABLE_SHARE',
  'IN_PLFS_UR_URBAN',
  'IN_PLFS_UR_RURAL',
  'IN_CPI_FUEL_YOY',
  'IN_ENERGY_COAL_PROD',
  'ED_F_FRONT',
  'IN_GDP_CONSTANT_LEVEL',
  'IN_HOURS_WORKED',
  'IN_PLFS_LFPR_URBAN',
  'IN_PLFS_LFPR_RURAL',
  'PRIMARY_DEALER_TREASURY_HOLDINGS_BN',
  'ED_F_DEFERRED',
  'OIL_REFINING_CAPACITY_US',
  'OIL_IMPORTS_CONCENTRATION_US',
  'OIL_IMPORT_DEPENDENCY_US',
  'US_POWER_COAL_PCT',
  'US_POWER_OTHER_PCT',
  'US_POWER_RENEWABLE_PCT',
  'EU_POWER_RENEWABLE_PCT',
  'EU_POWER_OTHER_PCT',
  'EU_POWER_COAL_PCT',
  'IN_POWER_RENEWABLE_PCT',
  'IN_POWER_OTHER_PCT',
  'IN_POWER_COAL_PCT',
  'CN_POWER_RENEWABLE_PCT',
  'CN_POWER_OTHER_PCT',
  'CN_POWER_COAL_PCT',
  'POLICY_DIVERGENCE_INDEX',
  'FLOW_VACANCIES_TO_TIGHTNESS',
  'BOP_RESERVES_MONTHS',
  'BOP_SHORT_TERM_DEBT_GDP',
  'BOP_VULNERABILITY_SCORE',
  'FLOW_CORE_TO_REGIME',
  'FLOW_EQUITY_TO_RISK_ASSETS',
  'FLOW_HEADLINE_TO_REGIME',
  'FLOW_MORTGAGE_TO_HOUSING',
  'FLOW_TO_RISK_ASSETS',
  'FLOW_TO_SAFE_HAVENS',
  'FLOW_TREASURIES_TO_SAFE_HAVEN',
  'ACTIVITY_REGIME_SCORE',
  'HOUSING_REGIME_SCORE',
  'INFLATION_REGIME_SCORE',
  'LABOR_TIGHTNESS_SCORE',
  'PMI_EA_COMPOSITE_PROXY',
  'CN_DEBT_USD_TN',
  'EU_GDP_PPP_TN',
  'EU_GDP_NOMINAL_TN',
  'EU_GDP_GROWTH_YOY',
  'RU_GDP_GROWTH_YOY',
  'EU_CPI_YOY',
  'RU_CPI_YOY',
  'IN_DEBT_USD_TN',
  'JP_CPI_YOY',
  'IN_POLICY_RATE',
  'JP_GDP_GROWTH_YOY',
  'RU_POLICY_RATE',
  'RU_GDP_PPP_TN',
  'RU_GDP_NOMINAL_TN',
  'EU_POLICY_RATE',
  'UST_MATURITY_6M_PCT',
  'UST_MATURITY_12M_PCT',
  'GLOBAL_EUR_SHARE_PCT',
  'SILVER_COMEX_USD',
  'CN_FAI_YOY',
  'NET_LIQUIDITY_IMPULSE_26W_PCT',
  'NET_LIQUIDITY_IMPULSE_13W_PCT',
  'CFTC_LEVERAGED_FUTURES_SHORT_BN',
  'PRIMARY_DEALER_REPO_FINANCING_BN',
  'SOFR_IORB_SPREAD_BPS',
  'TREASURY_BASIS_BLOWOUT_RISK',
  'CN_REAL_YIELD_10Y'
);

DROP VIEW IF EXISTS public.vw_data_staleness_monitor_v2 CASCADE;
DROP VIEW IF EXISTS public.vw_data_staleness_monitor CASCADE;

CREATE VIEW public.vw_data_staleness_monitor
WITH (security_invoker = true) AS
SELECT
  v.metric_id,
  v.metric_name,
  v.days_since_update::INTEGER,
  v.expected_interval_days,
  v.frequency_type,
  UPPER(v.staleness_flag) AS status,
  v.provenance
FROM public.vw_latest_metrics v
JOIN public.metrics m ON m.id = v.metric_id
WHERE m.has_writer = TRUE;

CREATE VIEW public.vw_data_staleness_monitor_v2
WITH (security_invoker = true) AS
SELECT
  v.metric_id,
  v.metric_name,
  v.days_since_update,
  v.expected_interval_days,
  v.frequency_type,
  v.provenance,
  v.source_ref,
  v.is_provisional,
  UPPER(v.staleness_flag) AS status
FROM public.vw_latest_metrics v
JOIN public.metrics m ON m.id = v.metric_id
WHERE v.metric_id IS NOT NULL
  AND m.has_writer = TRUE;

GRANT SELECT ON public.vw_data_staleness_monitor, public.vw_data_staleness_monitor_v2
  TO anon, authenticated, service_role;
