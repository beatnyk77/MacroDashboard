-- Rollback for 20261211000700_deactivate_h8_bank_credit.sql (kept out of supabase/migrations so CI never applies it).
-- Run by hand after the H.8 ingest is repaired and the series re-derived.
BEGIN;
-- series reads -431.93 (2026-10-01), -429.81 (09-01), -414.36 (08-01) and
-- -357.02 (07-01). A year-over-year growth rate cannot be minus 431 percent, so
-- the ingest that computes it is structurally wrong and has been for months.
--
-- A false figure comes off before the fix is designed, so the metric is
-- deactivated now. The interbank desk reads vw_latest_metrics, which excludes
-- inactive metrics, so the card stops rendering the number instead of showing
-- it with a DANGER badge. The stress index inside compute-daily-macro-signal
-- stops reading it for the same reason.
--
-- Rollback, when the ingest is repaired and the series re-derived:
--   UPDATE public.metrics SET is_active = true WHERE id = 'US_BANK_CREDIT_H8_YOY';
-- (also kept in staged-migrations/rollbacks/)

BEGIN;

UPDATE public.metrics
   SET is_active = false
 WHERE id = 'US_BANK_CREDIT_H8_YOY'
   AND is_active IS DISTINCT FROM false;

COMMIT;

UPDATE public.metrics SET is_active = true WHERE id = 'US_BANK_CREDIT_H8_YOY';

COMMIT;
