-- Metric id rename with working aliases, 2026-12-11. Approved by the site owner.
-- Two ids no longer describe what their series holds:
--   CN_CREDIT_GDP_PCT   -> CN_DOMESTIC_CREDIT_CNY_MN  (China domestic credit, millions of CNY)
--   BOP_CURRENT_ACCOUNT_GDP -> US_GOODS_SERVICES_TRADE_BALANCE_USD_MN (US goods and services
--                              trade balance, millions of USD)
-- The old ids keep resolving through public.metric_aliases and public.resolve_metric_id(text).
-- Every row changed is copied to audit_backup first. Nothing else is touched.

begin;

create schema if not exists audit_backup;

create table if not exists audit_backup.metrics_rename_20261211 as
  select * from public.metrics where id in ('CN_CREDIT_GDP_PCT','BOP_CURRENT_ACCOUNT_GDP');
create table if not exists audit_backup.metric_observations_rename_20261211 as
  select * from public.metric_observations where metric_id in ('CN_CREDIT_GDP_PCT','BOP_CURRENT_ACCOUNT_GDP');
create table if not exists audit_backup.latest_metrics_rename_20261211 as
  select * from public.latest_metrics where metric_id in ('CN_CREDIT_GDP_PCT','BOP_CURRENT_ACCOUNT_GDP');

-- 1. Copy each catalog row to its new id, move the observations, drop the old catalog row.
--    metric_observations.metric_id references metrics(id) without ON UPDATE CASCADE, so the new
--    row has to exist before the children move. to_jsonb keeps every column the table has gained
--    since 001_initial_schema, so no column is silently reset to its default.
do $$
declare
  pairs constant text[][] := array[
    ['CN_CREDIT_GDP_PCT', 'CN_DOMESTIC_CREDIT_CNY_MN'],
    ['BOP_CURRENT_ACCOUNT_GDP', 'US_GOODS_SERVICES_TRADE_BALANCE_USD_MN']
  ];
  old_id text; new_id text; r jsonb;
begin
  for i in 1 .. array_length(pairs, 1) loop
    old_id := pairs[i][1];
    new_id := pairs[i][2];
    if exists (select 1 from public.metrics where id = new_id) then
      raise notice 'skipping %, already present', new_id;
      continue;
    end if;
    select to_jsonb(m) into r from public.metrics m where m.id = old_id;
    if r is null then
      raise notice 'skipping %, not found', old_id;
      continue;
    end if;
    r := jsonb_set(r, '{id}', to_jsonb(new_id));
    insert into public.metrics select * from jsonb_populate_record(null::public.metrics, r);
    -- The sync trigger on metric_observations creates the latest_metrics row for the new id as soon
    -- as the observations move, so carry the old row over only if it is still missing, then drop it.
    update public.metric_observations set metric_id = new_id where metric_id = old_id;
    insert into public.latest_metrics (metric_id, as_of_date, value, last_updated_at, z_score, provenance)
    select new_id, as_of_date, value, last_updated_at, z_score, provenance
    from public.latest_metrics where metric_id = old_id
    on conflict (metric_id) do nothing;
    delete from public.latest_metrics where metric_id = old_id;
    delete from public.metrics where id = old_id;
  end loop;
end $$;

-- 2. The alias record: old id -> current id, with the reason it moved.
create table if not exists public.metric_aliases (
  old_metric_id text primary key,
  new_metric_id text not null references public.metrics(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.metric_aliases enable row level security;
drop policy if exists metric_aliases_public_read on public.metric_aliases;
create policy metric_aliases_public_read on public.metric_aliases for select using (true);

create or replace function public.resolve_metric_id(p_id text)
returns text language sql stable security invoker as $$
  select coalesce(
    (select new_metric_id from public.metric_aliases where old_metric_id = p_id),
    p_id
  );
$$;
grant execute on function public.resolve_metric_id(text) to anon, authenticated;

insert into public.metric_aliases (old_metric_id, new_metric_id, reason) values
  ('CN_CREDIT_GDP_PCT', 'CN_DOMESTIC_CREDIT_CNY_MN',
   'Renamed 2026-12-11. The series is China domestic credit (FRED CRDQCNAPABIS) in millions of CNY, not a percentage of GDP.'),
  ('BOP_CURRENT_ACCOUNT_GDP', 'US_GOODS_SERVICES_TRADE_BALANCE_USD_MN',
   'Renamed 2026-12-11. The series is the US goods and services trade balance (FRED BOPGSTB) in millions of USD, not a current account share of GDP.')
on conflict (old_metric_id) do update
  set new_metric_id = excluded.new_metric_id, reason = excluded.reason;

commit;

-- Verification
select old_metric_id, new_metric_id from public.metric_aliases order by 1;
select metric_id, metric_name, unit, value, as_of_date, staleness_flag
from public.vw_latest_metrics
where metric_id in ('CN_DOMESTIC_CREDIT_CNY_MN','US_GOODS_SERVICES_TRADE_BALANCE_USD_MN')
order by 1;
select resolve_metric_id('CN_CREDIT_GDP_PCT') as cn, resolve_metric_id('BOP_CURRENT_ACCOUNT_GDP') as bop, resolve_metric_id('US_M2') as passthrough;
select count(*) as metrics_in_view from public.vw_latest_metrics;
