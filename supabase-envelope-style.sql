-- Run after supabase-schema.sql and supabase-media.sql in Supabase SQL Editor.
begin;
alter table public.events add column if not exists envelope_style text;
-- Preserve the appearance of existing invitations.
update public.events e set envelope_style = case
  when not e.envelope_intro then 'none'
  when exists (select 1 from public.event_assets a where a.event_id = e.id and a.slot = 'envelope') then 'custom'
  when e.template = 'rose' then 'flower'
  else 'classic'
end where e.envelope_style is null;
alter table public.events alter column envelope_style set default 'none';
alter table public.events alter column envelope_style set not null;
alter table public.events drop constraint if exists events_envelope_style_check;
alter table public.events add constraint events_envelope_style_check
  check (envelope_style in ('none', 'flower', 'classic', 'custom'));
commit;
