-- Phase 1 Security Migration (Additive, non-destructive)
-- 1. Individual organizer accounts backed by Supabase Auth (admin / superadmin)
create table if not exists public.organizers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null check (role in ('admin', 'superadmin')),
  disabled boolean not null default false,
  token_version integer not null default 1,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organizers enable row level security;
revoke all on table public.organizers from anon, authenticated;

-- Bump token_version automatically whenever a user's Supabase Auth password changes
create or replace function public.bump_organizer_token_version_on_pw_change()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.organizers
    set token_version = token_version + 1,
        updated_at = now()
    where user_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_organizers_bump_token_version on auth.users;
create trigger trg_organizers_bump_token_version
  after update of encrypted_password on auth.users
  for each row
  execute function public.bump_organizer_token_version_on_pw_change();

-- 2. Superadmin-only audit log
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  ip_address text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc, id desc);
alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from anon, authenticated;

-- 3. Hashed one-time email verification codes for @bhu.ac.in registrations
create table if not exists public.email_verifications (
  id bigint generated always as identity primary key,
  email text not null,
  event_slug text not null,
  code_hash text not null,
  salt text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  resend_count integer not null default 0,
  verified_at timestamptz,
  consumed_at timestamptz,
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_email_verifications_lookup
  on public.email_verifications (email, event_slug, created_at desc);

alter table public.email_verifications enable row level security;
revoke all on table public.email_verifications from anon, authenticated;

-- 4. Database-backed rate limiting (shared-store safe for serverless & campus IPs)
create table if not exists public.rate_limits (
  rate_key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;

create or replace function public.check_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns table (allowed boolean, current_count integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_reset timestamptz;
begin
  insert into public.rate_limits (rate_key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (rate_key) do update
    set count = case
          when public.rate_limits.reset_at <= now() then 1
          else public.rate_limits.count + 1
        end,
        reset_at = case
          when public.rate_limits.reset_at <= now() then now() + make_interval(secs => p_window_seconds)
          else public.rate_limits.reset_at
        end
  returning public.rate_limits.count, public.rate_limits.reset_at
  into v_count, v_reset;

  return query select (v_count <= p_max), v_count, v_reset;
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;

-- 5. Team phone privacy: hide phone by default using show_phone + public view
alter table public.team_members
  add column if not exists show_phone boolean not null default false;

create or replace view public.team_members_public as
select
  id,
  group_type,
  name,
  role,
  dept,
  image,
  email,
  case when show_phone then phone else '' end as phone,
  instagram,
  linkedin,
  show_phone,
  sort_order
from public.team_members;

-- Revoke direct anonymous/authenticated SELECT on base team_members table so phone column cannot leak via select('*')
drop policy if exists team_members_public_select on public.team_members;
revoke select on table public.team_members from anon, authenticated;
grant select on public.team_members_public to anon, authenticated;

-- 6. Clear legacy 2026 contact numbers and 2026 brochure default from site_settings (preserving custom 2027 values)
alter table public.site_settings
  alter column brochure_url set default '',
  alter column contact_phones set default '';

update public.site_settings
set
  contact_phones = case
    when contact_phones like '%9807007464%' or contact_phones like '%9955882269%' then ''
    else contact_phones
  end,
  brochure_url = case
    when brochure_url like '%AAKANSHA_2026%' then ''
    else brochure_url
  end,
  updated_at = now()
where id = 1;
