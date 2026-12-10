-- Park the duplicate unsourced pair: JP_CPI_YOY and RU_GDP_GROWTH_YOY.
--
-- Approved by the owner on 2026-12-11 (relayed by the main agent): deactivate
-- both rather than pick one, because neither has a source and both carry the
-- same constant 2.6 across the same six dates. Keeping either one only chooses
-- which unsourced number survives.
--
-- Deactivate, never delete: an ingest function may still write these ids, and
-- deleting the catalog row would break the foreign key and fail the whole
-- ingest batch. Parked until a real series is wired up.
--
-- Rows as they were are copied to audit_backup first.

begin;

create schema if not exists audit_backup;

create table if not exists audit_backup.metrics_parked_20261211 as
  select * from public.metrics where id in ('JP_CPI_YOY','RU_GDP_GROWTH_YOY');

update public.metrics
set is_active = false,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'parked', true,
      'parked_on', '2026-12-11',
      'parked_reason', 'Duplicate of another unsourced series; both carry the constant value 2.6 on the same six dates. Deactivated rather than deleted so any ingest writing this id keeps working. Needs a real source before it is shown again.'
    ),
    methodology_note = concat_ws(' ',
      nullif(methodology_note, ''),
      'Parked 2026-12-11: no source and a constant value, pending a real ingest.'),
    updated_at = now()
where id in ('JP_CPI_YOY','RU_GDP_GROWTH_YOY');

commit;
