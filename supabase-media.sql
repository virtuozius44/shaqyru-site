-- Run after supabase-schema.sql in the Supabase SQL Editor.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invitation-media', 'invitation-media', false, 20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp3'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.event_assets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  slot text not null check (slot in ('cover', 'envelope', 'background', 'gallery', 'decor', 'music')),
  object_path text not null unique check (split_part(object_path, '/', 1) = event_id::text),
  file_name text not null check (char_length(file_name) between 1 and 160),
  created_at timestamptz not null default now()
);
create index if not exists event_assets_event_idx on public.event_assets(event_id, created_at);
-- Gallery accepts multiple files. Other sections use one file at a time.
create unique index if not exists event_assets_single_slot_idx
  on public.event_assets(event_id, slot) where slot <> 'gallery';
alter table public.event_assets enable row level security;
grant select on public.event_assets to anon, authenticated;
grant insert, update, delete on public.event_assets to authenticated;

drop policy if exists "admins manage event assets" on public.event_assets;
create policy "admins manage event assets" on public.event_assets
  for all to authenticated using ((select public.is_shaqyru_admin()))
  with check ((select public.is_shaqyru_admin()));
drop policy if exists "guests read live event assets" on public.event_assets;
create policy "guests read live event assets" on public.event_assets
  for select to anon, authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.published and e.expires_at > now())
  );

drop policy if exists "admins manage invitation media" on storage.objects;
create policy "admins manage invitation media" on storage.objects
  for all to authenticated
  using (bucket_id = 'invitation-media' and (select public.is_shaqyru_admin()))
  with check (bucket_id = 'invitation-media' and (select public.is_shaqyru_admin()));
drop policy if exists "guests read live invitation media" on storage.objects;
create policy "guests read live invitation media" on storage.objects
  for select to anon, authenticated using (
    bucket_id = 'invitation-media' and exists (
      select 1 from public.event_assets a join public.events e on e.id = a.event_id
      where a.object_path = storage.objects.name and e.published and e.expires_at > now()
    )
  );
commit;
