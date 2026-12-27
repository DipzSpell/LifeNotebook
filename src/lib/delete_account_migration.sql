-- ═══════════════════════════════════════════════════════════════════
-- "Delete account" in Profile
-- Run this once in: Supabase Dashboard → SQL Editor → New Query
--
-- Creates one function. Running this file deletes nothing. The function
-- deletes only the account of the person who is signed in and calls it.
-- ═══════════════════════════════════════════════════════════════════

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid := auth.uid();
  tbl text;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  -- Tables that don't clean up by themselves when the account goes
  foreach tbl in array array['journal_entries', 'notebooks', 'trades', 'health_readings', 'user_states'] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('delete from public.%I where user_id = $1', tbl) using me;
    end if;
  end loop;

  -- profiles and login_attempts follow through "on delete cascade"
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
