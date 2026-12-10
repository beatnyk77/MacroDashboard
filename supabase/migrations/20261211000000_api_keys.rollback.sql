-- Reverses 20261211000000_api_keys.sql.
-- The table is created by that migration, so there is no prior state to restore.
-- Dropping it removes any issued keys with it: run this only if no client holds
-- a key, or after telling them.
begin;
drop function if exists public.api_key_check(text);
drop table if exists public.api_keys;
commit;
