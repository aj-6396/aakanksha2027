-- Expand admin_config to store both Admin (id=1) and Superadmin (id=2) passcodes
alter table public.admin_config
  drop constraint if exists admin_config_id_check;

alter table public.admin_config
  add column if not exists role text not null default 'admin';

alter table public.admin_config
  drop constraint if exists admin_config_id_role_check;

alter table public.admin_config
  add constraint admin_config_id_role_check
  check ((id = 1 and role = 'admin') or (id = 2 and role = 'superadmin'));

-- Default new events to closed until individually opened by Admin/Superadmin
alter table public.events
  alter column registration_open set default false;

-- Frontend-manageable site configuration controlled from the Superadmin panel
create table if not exists public.site_settings (
  id smallint primary key check (id = 1),
  dates_badge text not null default 'Dates To Be Announced',
  hero_tagline text not null default 'Reverberating talents since 1995 — Spread the Colors of Diversity!',
  schedule_subtitle text not null default 'Audition rounds at New Lecture Theatre Complex · Carnival & Finals at Swatantrata Bhawan · Dates To Be Announced.',
  registration_banner text not null default 'Event registration forms are currently closed and will open individually soon. Please review the official rules meanwhile.',
  show_registration_banner boolean not null default true,
  brochure_url text not null default '/assets/aistudio/AAKANSHA_2026-Brochure_dba811fe.pdf',
  contact_email text not null default 'isc.aakanksha@bhu.ac.in',
  contact_phones text not null default '+91 9807007464 / +91 9955882269',
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'site_settings' and policyname = 'site_settings_public_select'
  ) then
    create policy site_settings_public_select on public.site_settings
      for select to anon, authenticated
      using (true);
  end if;
end $$;

grant select on table public.site_settings to anon, authenticated;

insert into public.site_settings (id) values (1) on conflict (id) do nothing;
