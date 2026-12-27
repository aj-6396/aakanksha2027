-- Realtime signal table: broadcasts sanitized table-change ticks over Supabase Realtime
-- without exposing private columns (such as team_members.phone or student registrations).
create table if not exists public.realtime_signals (
  table_name text primary key,
  bumped_at timestamptz not null default now()
);

alter table public.realtime_signals enable row level security;
revoke all on table public.realtime_signals from anon, authenticated;
grant select on table public.realtime_signals to anon, authenticated;

drop policy if exists realtime_signals_public_select on public.realtime_signals;
create policy realtime_signals_public_select
  on public.realtime_signals
  for select
  to anon, authenticated
  using (true);

create or replace function public.bump_realtime_signal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.realtime_signals (table_name, bumped_at)
  values (tg_table_name, clock_timestamp())
  on conflict (table_name) do update
    set bumped_at = excluded.bumped_at;
  return null;
end;
$$;

revoke all on function public.bump_realtime_signal() from public, anon, authenticated;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'events',
    'announcements',
    'team_members',
    'sponsors',
    'site_settings',
    'registrations',
    'contact_messages',
    'organizers'
  ]
  loop
    execute format('drop trigger if exists trg_realtime_signal_%I on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_realtime_signal_%I after insert or update or delete on public.%I for each statement execute function public.bump_realtime_signal()',
      tbl,
      tbl
    );
  end loop;

  begin
    alter publication supabase_realtime add table public.realtime_signals;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end $$;
