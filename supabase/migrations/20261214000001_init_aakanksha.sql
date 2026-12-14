-- AAKANKSHA 2027 — Institute of Science, BHU
-- Initial Postgres schema + Row Level Security (RLS) policies

create table if not exists public.events (
  slug text primary key,
  code text not null,
  serial_no integer not null default 0,
  title text not null,
  category text not null,
  category_slug text not null,
  participation_type text not null check (participation_type in ('Solo', 'Group')),
  min_team_size integer not null default 1 check (min_team_size >= 1),
  max_team_size integer not null default 1 check (max_team_size >= min_team_size),
  max_accompanists integer not null default 0 check (max_accompanists >= 0),
  allotted_minutes integer,
  schedule_date text not null,
  schedule_time text not null,
  phase text not null,
  venue text not null,
  image text not null,
  short_description text not null,
  extra_field_label text not null,
  extra_field_options jsonb not null default '[]'::jsonb,
  accompaniment_label text not null default '',
  accompaniment_options jsonb not null default '[]'::jsonb,
  rules jsonb not null default '[]'::jsonb,
  registration_open boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_serial_title on public.events (serial_no asc, title asc);
create index if not exists idx_events_category on public.events (category);

create table if not exists public.registrations (
  id bigint generated always as identity primary key,
  registration_code text not null unique,
  event_slug text not null references public.events(slug) on update cascade on delete restrict,
  event_title text not null,
  category text not null,
  full_name text not null,
  email text not null,
  phone text not null,
  enrollment_no text not null,
  department text not null,
  course_year text not null,
  participation_mode text not null check (participation_mode in ('Solo', 'Group')),
  team_name text not null default '',
  team_members jsonb not null default '[]'::jsonb,
  entry_details text not null default '',
  accompaniment text not null default '',
  attendance text not null default 'Pending' check (attendance in ('Pending', 'Present', 'Absent')),
  score text not null default '',
  created_at timestamptz not null default now(),
  constraint registrations_event_email_unique unique (event_slug, email)
);

create index if not exists idx_registrations_event on public.registrations (event_slug);
create index if not exists idx_registrations_category on public.registrations (category);
create index if not exists idx_registrations_created on public.registrations (created_at desc, id desc);
create index if not exists idx_registrations_code on public.registrations (registration_code);

create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null,
  summary text not null default '',
  tag text not null default 'General' check (tag in ('Urgent', 'Schedule', 'Results', 'General')),
  link text not null default '',
  pinned boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_announcements_published on public.announcements (pinned desc, created_at desc, id desc) where published = true;

create table if not exists public.team_members (
  id bigint generated always as identity primary key,
  group_type text not null check (group_type in ('leadership', 'advisors', 'students')),
  name text not null,
  role text not null,
  dept text not null,
  image text not null default '/img/logo.png',
  email text not null default '',
  phone text not null default '',
  instagram text not null default '',
  linkedin text not null default '',
  sort_order integer not null default 0
);

create index if not exists idx_team_members_order on public.team_members (sort_order asc, id asc);

create table if not exists public.sponsors (
  id bigint generated always as identity primary key,
  name text not null,
  tier text not null default 'Partner' check (tier in ('Title', 'Co-Sponsor', 'Partner')),
  image text not null,
  website text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0
);

create index if not exists idx_sponsors_active_order on public.sponsors (sort_order asc, id asc) where active = true;

create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'Unread' check (status in ('Unread', 'Resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created on public.contact_messages (created_at desc, id desc);

create table if not exists public.admin_config (
  id smallint primary key check (id = 1),
  password_hash text not null,
  claimed_at timestamptz not null default now()
);

-- Enable Row Level Security on every exposed public table
alter table public.events enable row level security;
alter table public.registrations enable row level security;
alter table public.announcements enable row level security;
alter table public.team_members enable row level security;
alter table public.sponsors enable row level security;
alter table public.contact_messages enable row level security;
alter table public.admin_config enable row level security;

-- Public read policies for non-sensitive catalog/content tables
do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_public_select'
  ) then
    create policy events_public_select on public.events
      for select to anon, authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'announcements' and policyname = 'announcements_public_select'
  ) then
    create policy announcements_public_select on public.announcements
      for select to anon, authenticated
      using (published = true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'team_members' and policyname = 'team_members_public_select'
  ) then
    create policy team_members_public_select on public.team_members
      for select to anon, authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'sponsors' and policyname = 'sponsors_public_select'
  ) then
    create policy sponsors_public_select on public.sponsors
      for select to anon, authenticated
      using (active = true);
  end if;
end $$;

-- Lock down private tables (registrations, contact_messages, admin_config) from anon/authenticated
revoke all on table public.registrations, public.contact_messages, public.admin_config from anon, authenticated;
grant select on table public.events, public.announcements, public.team_members, public.sponsors to anon, authenticated;
