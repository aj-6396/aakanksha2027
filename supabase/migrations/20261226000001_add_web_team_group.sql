-- Allow 'web' group_type in public.team_members for the Web Team section
alter table public.team_members
  drop constraint if exists team_members_group_type_check;

alter table public.team_members
  add constraint team_members_group_type_check
  check (group_type in ('leadership', 'advisors', 'web', 'students'));
