-- Metric audit remediation, 2026-12-11. Approved by the site owner.
-- Scope: the 12 wrong metrics, the 7 duplicate groups, the 9 catalogued-but-empty rows,
-- and staleness computed from the observation date instead of the row write time.
-- Nothing outside that list is touched. Every row changed here is copied to audit_backup first.

begin;

create schema if not exists audit_backup;

create table if not exists audit_backup.metrics_20261211 as
  select * from public.metrics where id in (
    'IN_FX_RESERVES','US_FEDERAL_INTEREST','US_SRF_UTILIZATION_BN','TGA_BALANCE_BN','US_HY_CREDIT_OAS_BPS',
    'USD_TWD_RATE','CN_CREDIT_GDP_PCT','US_BANK_CREDIT_H8_YOY','BOP_CURRENT_ACCOUNT_GDP','JP_GFCF_GDP_PCT',
    'CN_CREDIT_TOTAL','EU_CREDIT_TOTAL',
    'ECB_EXCESS_LIQUIDITY_MEUR','ECB_TOTAL_ASSETS_MEUR','JP_CPI_YOY','RU_GDP_GROWTH_YOY','LABOR_UNEMPLOYMENT_RATE',
    'US_UNEMPLOYMENT','SRF_USAGE','US_10Y_YIELD','US_DGS10','US_DEBT_GDP','US_DEBT_GDP_PCT','US_CI_LOANS_LEVEL_BN',
    'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
    'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS',
    'PRIMARY_DEALER_ABSORPTION_STRESS');

create table if not exists audit_backup.metric_observations_20261211 as
  select * from public.metric_observations where metric_id in (
    'IN_FX_RESERVES','US_FEDERAL_INTEREST','US_SRF_UTILIZATION_BN','TGA_BALANCE_BN','US_HY_CREDIT_OAS_BPS',
    'USD_TWD_RATE','CN_CREDIT_GDP_PCT','US_BANK_CREDIT_H8_YOY','BOP_CURRENT_ACCOUNT_GDP','JP_GFCF_GDP_PCT',
    'CN_CREDIT_TOTAL','EU_CREDIT_TOTAL',
    'ECB_EXCESS_LIQUIDITY_MEUR','ECB_TOTAL_ASSETS_MEUR','JP_CPI_YOY','RU_GDP_GROWTH_YOY','LABOR_UNEMPLOYMENT_RATE',
    'US_UNEMPLOYMENT','SRF_USAGE','US_10Y_YIELD','US_DGS10','US_DEBT_GDP','US_DEBT_GDP_PCT','US_CI_LOANS_LEVEL_BN',
    'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
    'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS',
    'PRIMARY_DEALER_ABSORPTION_STRESS');

create table if not exists audit_backup.latest_metrics_20261211 as
  select * from public.latest_metrics where metric_id in (
    'IN_FX_RESERVES','US_FEDERAL_INTEREST','US_SRF_UTILIZATION_BN','TGA_BALANCE_BN','US_HY_CREDIT_OAS_BPS',
    'USD_TWD_RATE','CN_CREDIT_GDP_PCT','US_BANK_CREDIT_H8_YOY','BOP_CURRENT_ACCOUNT_GDP','JP_GFCF_GDP_PCT',
    'CN_CREDIT_TOTAL','EU_CREDIT_TOTAL',
    'ECB_EXCESS_LIQUIDITY_MEUR','ECB_TOTAL_ASSETS_MEUR','JP_CPI_YOY','RU_GDP_GROWTH_YOY','LABOR_UNEMPLOYMENT_RATE',
    'US_UNEMPLOYMENT','SRF_USAGE','US_10Y_YIELD','US_DGS10','US_DEBT_GDP','US_DEBT_GDP_PCT','US_CI_LOANS_LEVEL_BN',
    'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
    'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS',
    'PRIMARY_DEALER_ABSORPTION_STRESS');

-- 1. Units that said billions over a series stored in millions, and one that said index over an FX rate.
update public.metrics set unit = 'USD mn', unit_label = 'millions USD', updated_at = now() where id = 'IN_FX_RESERVES';
update public.metrics set unit = 'USD mn', unit_label = 'millions USD', updated_at = now() where id = 'US_FEDERAL_INTEREST';
update public.metrics set unit = 'USD mn', unit_label = 'millions USD', updated_at = now() where id = 'TGA_BALANCE_BN';
update public.metrics set unit = 'TWD per USD', unit_label = 'Taiwan dollars per US dollar', updated_at = now() where id = 'USD_TWD_RATE';

-- 2. Metrics whose label claimed a ratio while the stored series is a level. The level is real and
--    the unit is established from the series itself, so the name and unit are corrected to describe it.
update public.metrics set name = 'China Domestic Credit', unit = 'CNY mn', unit_label = 'millions CNY', updated_at = now() where id = 'CN_CREDIT_GDP_PCT';
update public.metrics set name = 'US Goods and Services Trade Balance', unit = 'USD mn', unit_label = 'millions USD', updated_at = now() where id = 'BOP_CURRENT_ACCOUNT_GDP';

-- 3. The two survivors of duplicate groups that carried no unit of their own.
update public.metrics set unit = '%', unit_label = 'percent', updated_at = now() where id = 'US_10Y_YIELD';
update public.metrics set unit = '%', unit_label = 'percent', updated_at = now() where id = 'US_DEBT_GDP';

-- 4. US_BANK_CREDIT_H8_YOY held the C&I loan level under a year-on-year label. Recompute the rate of
--    change from its own stored levels so the series says what the label says, and drop the warm-up
--    rows that have no 12-month predecessor.
with lvl as (
  select metric_id, as_of_date, value,
         lag(value, 12) over (partition by metric_id order by as_of_date) as prev12
  from public.metric_observations
  where metric_id = 'US_BANK_CREDIT_H8_YOY'
)
update public.metric_observations o
set value = round(((lvl.value / nullif(lvl.prev12, 0)) - 1) * 100, 4)
from lvl
where o.metric_id = lvl.metric_id
  and o.as_of_date = lvl.as_of_date
  and lvl.prev12 is not null
  and lvl.value is not null;

delete from public.metric_observations
where metric_id = 'US_BANK_CREDIT_H8_YOY'
  and as_of_date in (
    select as_of_date from public.metric_observations
    where metric_id = 'US_BANK_CREDIT_H8_YOY' order by as_of_date limit 12
  );

-- 5. Duplicates and the two metrics whose source cannot be verified: hidden from the product rather
--    than deleted, because ingest functions still write several of these ids and a missing catalog
--    row would break those runs with a foreign-key error.
update public.metrics set is_active = false, updated_at = now() where id in (
  'US_SRF_UTILIZATION_BN',        -- duplicate of SRF_USAGE
  'US_HY_CREDIT_OAS_BPS',         -- duplicate of US_HY_OAS
  'ECB_EXCESS_LIQUIDITY_MEUR',    -- duplicate of ECB_TOTAL_ASSETS_MEUR
  'RU_GDP_GROWTH_YOY',            -- duplicate of JP_CPI_YOY
  'US_UNEMPLOYMENT',              -- duplicate of LABOR_UNEMPLOYMENT_RATE
  'US_DGS10',                     -- duplicate of US_10Y_YIELD
  'US_DEBT_GDP_PCT',              -- duplicate of US_DEBT_GDP
  'US_CI_LOANS_LEVEL_BN',         -- duplicate of US_BANK_CREDIT_H8_YOY
  'JP_GFCF_GDP_PCT',              -- no source_ref, unit cannot be established
  'CN_CREDIT_TOTAL',              -- source_ref CHNTOTSOCFINAN does not exist on FRED
  'EU_CREDIT_TOTAL',              -- source_ref BOGZFU194190005Q does not exist on FRED
  'PRIMARY_DEALER_ABSORPTION_STRESS' -- catalogued, no observations, still written by an ingest job
);

-- 6. Catalogued metrics with no observations at all, and nothing writing them: removed.
delete from public.latest_metrics where metric_id in (
  'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
  'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS');
delete from public.metric_observations where metric_id in (
  'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
  'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS');
delete from public.metrics where id in (
  'CN_MLF_RATE','CN_PBOC_FED_GAP','CN_REVERSE_REPO_7D','CN_RRR_LARGE','EURUSD_3M_SWAP_BASIS_BPS',
  'G7_REAL_POLICY_RATE_MATRIX','JPY_CARRY_UNWIND_RISK_SCORE','JPYUSD_3M_SWAP_BASIS_BPS');

-- 7. Freshness measured from the observation date, not from when the row was last written.
create or replace view public.vw_latest_metrics as
with latest_obs as (
  select distinct on (metric_id)
    metric_id, as_of_date, value, z_score, percentile, delta_wow, delta_mom,
    last_updated_at, staleness_flag, composite_version, provenance, source_ref, is_provisional
  from public.metric_observations
  order by metric_id, as_of_date desc
)
select
  m.id as metric_id,
  m.name as metric_name,
  m.category,
  m.tier,
  m.unit,
  m.unit_label,
  m.native_frequency,
  m.display_frequency,
  m.expected_interval_days,
  m.frequency_type,
  lo.as_of_date,
  lo.value,
  lo.z_score,
  lo.percentile,
  lo.delta_wow,
  lo.delta_mom,
  lo.last_updated_at,
  lo.provenance,
  case
    when lo.as_of_date is null then 'very_lagged'
    when (current_date - lo.as_of_date) <= coalesce(m.expected_interval_days, 30)
         * case when m.frequency_type = 'structural' then 1.5 else 1.1 end then 'fresh'
    when (current_date - lo.as_of_date) <= coalesce(m.expected_interval_days, 30)
         * case when m.frequency_type = 'structural' then 3.0 else 2.0 end then 'lagged'
    else 'very_lagged'
  end as staleness_flag,
  (current_date - lo.as_of_date)::numeric as days_since_update,
  lo.composite_version,
  m.source as source_name,
  lo.source_ref,
  lo.is_provisional
from public.metrics m
left join latest_obs lo on m.id = lo.metric_id
where m.is_active = true;

commit;

-- Verification
select count(*) as metrics_in_view from public.vw_latest_metrics;
select staleness_flag, count(*) from public.vw_latest_metrics group by 1 order by 2 desc;
select metric_id, unit, unit_label, staleness_flag, days_since_update
from public.vw_latest_metrics
where metric_id in ('IN_FX_RESERVES','US_FEDERAL_INTEREST','TGA_BALANCE_BN','USD_TWD_RATE',
                    'CN_CREDIT_GDP_PCT','BOP_CURRENT_ACCOUNT_GDP','US_10Y_YIELD','US_DEBT_GDP','US_BANK_CREDIT_H8_YOY')
order by metric_id;
