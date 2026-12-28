-- Run in Supabase SQL Editor. Then create an Auth user for the site owner and
-- add that user's UUID to admin_members using the final INSERT below.
create extension if not exists pgcrypto;

create table if not exists public.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_shaqyru_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$ select exists (select 1 from public.admin_members where user_id = (select auth.uid())) $$;
revoke all on function public.is_shaqyru_admin() from public;
grant execute on function public.is_shaqyru_admin() to authenticated;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  first_name text not null check (char_length(first_name) between 1 and 40),
  second_name text not null check (char_length(second_name) between 1 and 40),
  event_date date not null,
  event_time time not null,
  venue text not null check (char_length(venue) between 1 and 100),
  address text not null check (char_length(address) between 1 and 160),
  hosts text not null default '',
  template text not null default 'rose',
  expires_at timestamptz not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  guest_name text not null check (char_length(guest_name) between 1 and 80),
  attendance text not null check (attendance in ('yes', 'with_partner', 'no', 'pending')),
  wish text not null default '' check (char_length(wish) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists rsvps_event_created_idx on public.rsvps (event_id, created_at desc);

alter table public.admin_members enable row level security;
alter table public.events enable row level security;
alter table public.rsvps enable row level security;

drop policy if exists "admins can view own membership" on public.admin_members;
create policy "admins can view own membership" on public.admin_members
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "admins manage events" on public.events;
create policy "admins manage events" on public.events
  for all to authenticated using ((select public.is_shaqyru_admin()))
  with check ((select public.is_shaqyru_admin()));
drop policy if exists "guests can view live published events" on public.events;
create policy "guests can view live published events" on public.events
  for select to anon, authenticated using (published and expires_at > now());

drop policy if exists "admins manage rsvps" on public.rsvps;
create policy "admins manage rsvps" on public.rsvps
  for all to authenticated using ((select public.is_shaqyru_admin()))
  with check ((select public.is_shaqyru_admin()));
drop policy if exists "guests can submit to a live event" on public.rsvps;
create policy "guests can submit to a live event" on public.rsvps
  for insert to anon, authenticated with check (
    exists (select 1 from public.events e
      where e.id = event_id and e.published and e.expires_at > now())
  );

-- Public invitation creation is constrained to validated fields and unique random slugs.
create or replace function public.create_public_event(
  p_first_name text, p_second_name text, p_event_date date, p_event_time time,
  p_venue text, p_address text, p_hosts text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare new_slug text := 'event-' || replace(gen_random_uuid()::text, '-', '');
begin
  if char_length(trim(p_first_name)) not between 1 and 40
    or char_length(trim(p_second_name)) not between 1 and 40
    or char_length(trim(p_venue)) not between 1 and 100
    or char_length(trim(p_address)) not between 1 and 160
    or char_length(coalesce(trim(p_hosts), '')) > 100 then
    raise exception 'Invalid invitation details';
  end if;
  insert into public.events (slug, first_name, second_name, event_date, event_time, venue, address, hosts, template, expires_at, published)
  values (new_slug, trim(p_first_name), trim(p_second_name), p_event_date, p_event_time, trim(p_venue), trim(p_address), coalesce(trim(p_hosts), ''), 'rose', now() + interval '180 days', true);
  return new_slug;
end;
$$;
revoke all on function public.create_public_event(text, text, date, time, text, text, text) from public;
grant execute on function public.create_public_event(text, text, date, time, text, text, text) to anon, authenticated;

-- Guests can read only names, attendance choices and wishes for a live public invitation.
create or replace function public.get_public_guestbook(p_event_slug text)
returns table (guest_name text, attendance text, wish text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.guest_name, r.attendance, r.wish, r.created_at
  from public.rsvps r
  join public.events e on e.id = r.event_id
  where e.slug = p_event_slug and e.published and e.expires_at > now()
    and (r.attendance <> 'pending' or r.wish <> '')
  order by r.created_at desc
$$;
revoke all on function public.get_public_guestbook(text) from public;
grant execute on function public.get_public_guestbook(text) to anon, authenticated;

-- After creating your owner account in Authentication > Users, replace the
-- UUID below with that user's ID. Do not allow public sign-ups for admin access.
-- insert into public.admin_members (user_id) values ('OWNER_AUTH_USER_UUID');
