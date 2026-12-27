-- ═══════════════════════════════════════════════════════════════════════════
-- LifeNotebook — allow readings that come from a watch via Health Connect
-- Run in: Supabase Dashboard → SQL Editor → New Query. Safe to re-run.
-- Needs health_sync_migration.sql to have been run first. Deletes no data.
-- ═══════════════════════════════════════════════════════════════════════════
alter table public.health_readings
  drop constraint if exists health_readings_source_check;

alter table public.health_readings
  add constraint health_readings_source_check
  check (source in ('google_fit', 'bluetooth', 'manual', 'health_connect'));

-- Verify: the result must mention health_connect
select pg_get_constraintdef(oid) as rule
from pg_constraint where conname = 'health_readings_source_check';
