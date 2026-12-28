  -- ═══════════════════════════════════════════════════════════════════════════
  -- LifeNotebook — Login security migration
  --
  -- Fixes an email leak: resolve_login_email(identifier) returned any user's
  -- email to anyone who knew (or guessed) their username or phone number,
  -- without signing in. The replacement returns it only when the account's
  -- password is supplied too, and limits wrong guesses.
  --
  -- Run this in: Supabase Dashboard → SQL Editor → New Query
  -- Needs profiles_migration.sql to have been run first. Safe to re-run.
  -- ═══════════════════════════════════════════════════════════════════════════
  
  begin;
  
  create extension if not exists pgcrypto with schema extensions;
  
  -- 1. Remove the leaking function
  drop function if exists public.resolve_login_email(text);
  
  -- 2. Attempt counter. This check bypasses Supabase Auth's own rate limits, so
  --    it needs its own. RLS on with no policies: only the function can use it.
  create table if not exists public.login_attempts (
    user_id      uuid        primary key references auth.users on delete cascade,
    attempts     int         not null default 0,
    window_start timestamptz not null default now()
  );
  alter table public.login_attempts enable row level security;
  revoke all on public.login_attempts from public, anon, authenticated;
  
  -- 3. Replacement: the email, or null for ANY failure (unknown user, wrong
  --    password, too many attempts), so the reply doesn't say which it was.
  --    Max 10 attempts per account per 15 minutes. Email login is unaffected,
  --    so nobody can be locked out of their account through this.
  create or replace function public.resolve_login_email(identifier text, password text)
  returns text
  language plpgsql
  security definer
  set search_path = ''
  volatile
  as $$
  declare
    candidate record;
    tries     int;
  begin
    -- Two rows are possible: one user's username can equal another's phone
    for candidate in
      select u.id, u.email, u.encrypted_password as hash
      from public.profiles p
      join auth.users u on u.id = p.user_id
      where lower(p.username) = lower(identifier)
         or p.phone = identifier
    loop
      -- Google/GitHub accounts have no password
      continue when candidate.hash is null or candidate.hash not like '$2%';
  
      -- Count before checking; the row lock makes parallel guesses queue up
      insert into public.login_attempts as a (user_id, attempts, window_start)
      values (candidate.id, 1, now())
      on conflict (user_id) do update set
        attempts = case when a.window_start < now() - interval '15 minutes'
                        then 1 else a.attempts + 1 end,
        window_start = case when a.window_start < now() - interval '15 minutes'
                            then now() else a.window_start end
      returning a.attempts into tries;
  
      continue when tries > 10;
  
      if extensions.crypt(password, candidate.hash) = candidate.hash then
        delete from public.login_attempts where user_id = candidate.id;
        return candidate.email;
      end if;
    end loop;
  
    return null;
  end;
  $$;
  
  revoke all on function public.resolve_login_email(text, text) from public, authenticated;
  grant execute on function public.resolve_login_email(text, text) to anon;
  
  commit;
  
  -- Make the API pick up the new function straight away
  notify pgrst, 'reload schema';
  
  -- Verify: this must list exactly one row, "identifier text, password text"
  select pg_get_function_identity_arguments(oid) as arguments
  from pg_proc
  where proname = 'resolve_login_email' and pronamespace = 'public'::regnamespace;
