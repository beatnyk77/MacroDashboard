-- Enable Row Level Security on tables that were created without it.
-- Behaviour: the public site (anon key) can still READ the public macro data tables.
-- Nobody but the service role can write. ingestion_logs stays readable because the site's data-health widgets read it with the anon key.
-- Review before applying: this was checked read-only on 2026-12-04 (anon could read all of these tables).
-- Idempotent: safe to run twice.

DO $$
DECLARE
  t text;
  public_read text[] := ARRAY[
    'ingestion_logs','upcoming_events','tic_foreign_holders','gold_historical_shocks','india_asi',
    'cie_bulk_block_deals','cie_upcoming_ipos','frusg_net_cost','frusg_balance_sheet',
    'frusg_net_position','frusg_reconciliations','frusg_cash_balance','mts_agency_outlays',
    'treasury_receipts_by_dept','agency_code_map'
  ];
BEGIN
  FOREACH t IN ARRAY public_read LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_public_read', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)', t || '_public_read', t);
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;
