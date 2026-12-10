-- Exact reversal of 20261211000200_metric_id_rename_aliases.sql.
-- Rows as they were are in audit_backup.metrics_rename_20261211,
-- audit_backup.metric_observations_rename_20261211 and audit_backup.latest_metrics_rename_20261211.
begin;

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
    if exists (select 1 from public.metrics where id = old_id) then
      continue;
    end if;
    select to_jsonb(m) into r from public.metrics m where m.id = new_id;
    if r is null then continue; end if;
    r := jsonb_set(r, '{id}', to_jsonb(old_id));
    insert into public.metrics select * from jsonb_populate_record(null::public.metrics, r);
    update public.metric_observations set metric_id = old_id where metric_id = new_id;
    insert into public.latest_metrics (metric_id, as_of_date, value, last_updated_at, z_score, provenance)
    select old_id, as_of_date, value, last_updated_at, z_score, provenance
    from public.latest_metrics where metric_id = new_id
    on conflict (metric_id) do nothing;
    delete from public.latest_metrics where metric_id = new_id;
    delete from public.metrics where id = new_id;
  end loop;
end $$;

drop function if exists public.resolve_metric_id(text);
drop table if exists public.metric_aliases;

commit;
