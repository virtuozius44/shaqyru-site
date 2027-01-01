-- Run in the Supabase SQL Editor after supabase-schema.sql and supabase-media.sql.
begin;
alter table public.events add column if not exists envelope_intro boolean not null default false;
alter table public.event_assets drop constraint if exists event_assets_slot_check;
alter table public.event_assets add constraint event_assets_slot_check
  check (slot in ('cover', 'envelope', 'background', 'gallery', 'decor', 'music'));
commit;
