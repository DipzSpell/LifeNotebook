-- ═══════════════════════════════════════════════════════════════════
-- LNbook crash reports: what went wrong in the app, and how often
-- Run this once in: Supabase Dashboard → SQL Editor → New Query
--
-- To see them later: Table Editor → app_errors, or run
--   select last_seen, times, version, place, page, device, message
--   from public.app_errors order by last_seen desc;
--
-- Fixed them all? Start with an empty list again:
--   delete from public.app_errors;
-- ═══════════════════════════════════════════════════════════════════

-- The same error is one row that counts up. It doesn't say who had it.
create table if not exists public.app_errors (
  id         text        primary key,
  times      int         not null default 1,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  version    text        not null,
  place      text        not null,
  page       text        not null,
  device     text        not null,
  message    text        not null,
  stack      text        not null
);
create index if not exists app_errors_first_seen_idx on public.app_errors (first_seen);

-- Only you can read it, here in the dashboard. The app can only add to it,
-- through the function below.
alter table public.app_errors enable row level security;
revoke all on public.app_errors from public, anon, authenticated;

create or replace function public.report_error(
  p_message text, p_stack text, p_page text, p_version text, p_place text, p_device text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  error_id text;
begin
  if coalesce(btrim(p_message), '') = '' then return; end if;

  error_id := md5(concat_ws('|', left(p_message, 300), split_part(coalesce(p_stack, ''), E'\n', 1), left(p_version, 20), left(p_place, 20)));

  update public.app_errors
     set times = least(times, 1000000) + 1, last_seen = now(),
         page = left(coalesce(p_page, ''), 60), device = left(coalesce(p_device, ''), 80)
   where id = error_id;
  if found then return; end if;

  -- Anyone can call this, so nobody can fill the database with it
  if (select count(*) from public.app_errors where first_seen > now() - interval '1 day') >= 200 then return; end if;

  insert into public.app_errors (id, version, place, page, device, message, stack)
  values (error_id, left(coalesce(p_version, ''), 20), left(coalesce(p_place, ''), 20), left(coalesce(p_page, ''), 60),
          left(coalesce(p_device, ''), 80), left(p_message, 300), left(coalesce(p_stack, ''), 3000))
  on conflict (id) do update set times = public.app_errors.times + 1, last_seen = now();
end;
$$;

revoke all on function public.report_error(text, text, text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- Should answer: ready
select 'ready' as crash_reports from pg_proc where proname = 'report_error';
