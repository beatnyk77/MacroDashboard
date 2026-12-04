-- compute-financial-conditions had no cron job, so the seven FCI metrics (BARCLAYS_GLOBAL_FCI,
-- COMMODITIES_CYCLE_ZSCORE, FCI_*_ZSCORE) were never written. Run it daily at 07:15 UTC, after
-- ingest-fred (06:00 UTC) has refreshed the inputs. Same auth pattern as the other cron jobs:
-- service key from vault, same fallback chain.
SELECT cron.schedule('compute-financial-conditions-daily', '15 7 * * *', $$
  SELECT net.http_post(
    url := 'https://debdriyzfcwvgrhzzzre.supabase.co/functions/v1/compute-financial-conditions',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || COALESCE(
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1),
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SERVICE_ROLE_KEY' LIMIT 1)
      ),
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);
