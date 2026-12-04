# Supabase key migration: legacy JWT keys to publishable/secret keys

Why: a legacy service_role JWT was committed to this public repo (scripts/trigger-new-desks-ingest.mjs,
since removed from the tree but still in git history). The legacy JWT secret cannot be regenerated, only
revoked, which disables the legacy anon and service_role keys together. Everything that uses them has to
move first.

## What this branch changes (code only, nothing live yet)
- Every edge function now reads its service key as `SB_SECRET_KEY`, falling back to the injected
  `SUPABASE_SERVICE_ROLE_KEY`. Setting the new secret on the functions switches them over with no redeploy.
  `mobile-bootstrap` also prefers `SB_PUBLISHABLE_KEY` over `SUPABASE_ANON_KEY`.
- `supabase/config.toml`: `verify_jwt = false` for all functions. The new keys are not JWTs, so the gateway
  JWT check would reject them. Auth that matters is still done inside functions (CRON_SECRET and service key
  compare in send-daily-brief, send-weekly-digest, growth-actions, shared handler).
- Note: the gateway JWT check was never real protection (the anon JWT is public in the site bundle), so
  turning it off does not open anything that was closed. A follow-up should enforce a shared secret on the
  cron-only functions (the shared handler already supports CRON_SECRET, currently unset).

## Production order (each step is reversible until the last one)
1. Merge this branch. The deploy-supabase-functions workflow redeploys all functions. Behaviour is unchanged
   because the legacy key is still the fallback.
2. Dashboard > Edge Functions > Secrets: add `SB_SECRET_KEY` (a secret key made for functions) and
   `SB_PUBLISHABLE_KEY` (the publishable key). Check one function runs (check-data-health) and the next
   scheduled ingest still logs success.
3. Vault: replace the value of the vault secret `SERVICE_ROLE_KEY` with the same new secret key
   (`select vault.update_secret(id, 'NEW_VALUE') from vault.secrets where name='SERVICE_ROLE_KEY'`).
   85 active cron jobs read it. Watch `cron.job_run_details` and `net._http_response` for 401s on the next runs.
   One job reads `app.settings.service_role_key`; update that setting too.
4. Site: set `VITE_SUPABASE_ANON_KEY` to the publishable key in Cloudflare Pages env and the GitHub Actions
   secret, rebuild and deploy. Check the homepage, data tiles and DataHealth page load.
5. GitHub Actions `SUPABASE_SERVICE_ROLE_KEY` already holds a secret key (done 2026-12-04, ingest run #75 passed).
6. Last: Dashboard > JWT Keys > Legacy JWT Secret: create standby key rotation if prompted, then revoke the
   legacy secret. Confirm the leaked key now returns 401 and re-run ingest, one cron job, and the site.

Rollback before step 6: put the legacy values back (vault secret, site env). After step 6 there is no rollback
for the legacy keys, only forward fixes with the new keys.
