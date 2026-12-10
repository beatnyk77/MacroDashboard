-- Reverses 20261211000000_api_keys.sql.
--
-- Puts the retired plaintext table back under the live name and drops the hashed
-- table and its function. The old table had 0 rows at retirement; if keys were
-- issued since, dropping public.api_keys destroys them, so run this only with
-- the owner's say-so.
begin;

drop function if exists public.api_key_check(text);
drop table if exists public.api_keys;

do $$
begin
  if exists (select 1 from information_schema.tables
              where table_schema = 'public' and table_name = 'api_keys_legacy_20261211')
  then
    execute 'alter table public.api_keys_legacy_20261211 rename to api_keys';
    execute 'grant select, insert, update, delete on public.api_keys to anon, authenticated';
    execute 'create policy "Users can view their own API keys" on public.api_keys for select using (auth.uid() = user_id)';
  end if;
end $$;

commit;
