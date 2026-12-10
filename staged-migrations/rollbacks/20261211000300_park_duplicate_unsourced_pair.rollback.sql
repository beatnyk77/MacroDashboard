-- Reverses 20261211000300. Restores is_active from the pre-change copy.
begin;

update public.metrics m
set is_active = b.is_active,
    metadata = b.metadata,
    methodology_note = b.methodology_note,
    updated_at = now()
from audit_backup.metrics_parked_20261211 b
where m.id = b.id;

commit;
