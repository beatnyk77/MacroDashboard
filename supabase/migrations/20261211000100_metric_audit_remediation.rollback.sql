-- Exact reversal of 20261211000100_metric_audit_remediation.sql.
-- Every row the forward migration changed was copied to audit_backup before it ran.
begin;

-- 1. Restore catalog rows exactly as they were (units, names, is_active).
update public.metrics m
set name = b.name, unit = b.unit, unit_label = b.unit_label, is_active = b.is_active, updated_at = now()
from audit_backup.metrics_20261211 b
where m.id = b.id;

-- 2. Put back any catalog row that was deleted.
insert into public.metrics
select * from audit_backup.metrics_20261211 b
where not exists (select 1 from public.metrics m where m.id = b.id);

-- 3. Restore observation values that were rewritten (US_BANK_CREDIT_H8_YOY).
update public.metric_observations o
set value = b.value
from audit_backup.metric_observations_20261211 b
where o.metric_id = b.metric_id and o.as_of_date = b.as_of_date and o.value is distinct from b.value;

-- 4. Put back observation rows that were deleted.
insert into public.metric_observations
select * from audit_backup.metric_observations_20261211 b
where not exists (
  select 1 from public.metric_observations o
  where o.metric_id = b.metric_id and o.as_of_date = b.as_of_date
);

-- 5. Restore the latest_metrics rows.
insert into public.latest_metrics
select * from audit_backup.latest_metrics_20261211 b
where not exists (select 1 from public.latest_metrics l where l.metric_id = b.metric_id);

-- 6. Put back the previous view definition (staleness from row write time).
create or replace view public.vw_latest_metrics as
with latest_obs as (
  select distinct on (metric_id)
    metric_id, as_of_date, value, z_score, percentile, delta_wow, delta_mom,
    last_updated_at, staleness_flag, composite_version, provenance, source_ref, is_provisional
  from public.metric_observations
  order by metric_id, as_of_date desc
)
select
  m.id as metric_id, m.name as metric_name, m.category, m.tier, m.unit, m.unit_label,
  m.native_frequency, m.display_frequency, m.expected_interval_days, m.frequency_type,
  lo.as_of_date, lo.value, lo.z_score, lo.percentile, lo.delta_wow, lo.delta_mom,
  lo.last_updated_at, lo.provenance,
  coalesce(lo.staleness_flag,
    case
      when m.frequency_type = 'structural' then
        case when extract(epoch from (now() - lo.last_updated_at)) / 86400 <= m.expected_interval_days * 1.5 then 'fresh'
             when extract(epoch from (now() - lo.last_updated_at)) / 86400 <= m.expected_interval_days * 3.0 then 'lagged'
             else 'very_lagged' end
      else
        case when extract(epoch from (now() - lo.last_updated_at)) / 86400 <= m.expected_interval_days * 1.1 then 'fresh'
             when extract(epoch from (now() - lo.last_updated_at)) / 86400 <= m.expected_interval_days * 2.0 then 'lagged'
             else 'very_lagged' end
    end) as staleness_flag,
  extract(epoch from (now() - lo.last_updated_at)) / 86400 as days_since_update,
  lo.composite_version, m.source as source_name, lo.source_ref, lo.is_provisional
from public.metrics m
left join latest_obs lo on m.id = lo.metric_id
where m.is_active = true;

commit;
