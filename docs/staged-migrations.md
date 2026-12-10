# Staged migrations: where they live and why

A migration that is written but not approved to run does **not** go in
`supabase/migrations/`.

The workflow `.github/workflows/deploy-supabase-migrations.yml` triggers on any
push to `main` that touches `supabase/migrations/**` and applies every file in
that directory with the Supabase CLI. A filename, a header comment, or an
`_NOT_RUN` suffix changes nothing: the CLI applies it like any other migration.

## The rule

- Approved, runnable migrations: `supabase/migrations/`.
- Staged, awaiting approval: `staged-migrations/` at the repo root, with the
  same timestamp prefix and a header saying what approval is needed and what the
  rollback is.
- To apply one, move it into `supabase/migrations/` and push, or run it by hand
  in the SQL editor. Either way it is an explicit act.

## Why this file exists

On 11 December 2026 a staged migration named
`20261211000200_staged_module_withdrawals_NOT_RUN.sql` was committed under
`supabase/migrations/`. The push that shipped the code also shipped the
migration, and it was applied to the live project before the code it was
sequenced behind was live. Nothing was lost and the change was reversible, but
the sequencing the owner had asked for was not honoured, and the `_NOT_RUN`
suffix gave a false sense of safety.

Staged work must be outside the directory that CI watches.
