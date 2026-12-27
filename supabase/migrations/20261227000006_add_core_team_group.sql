-- Add 'core' group_type for the Core Team section and reorganize student hierarchy:
-- 1. leadership (Director & Dean)
-- 2. advisors (Student Advisor)
-- 3. students (Coordinators: Vinay, Rohan, Shivam, Vivek)
-- 4. web (Web Team)
-- 5. core (Core Team: remaining members)

alter table public.team_members
  drop constraint if exists team_members_group_type_check;

alter table public.team_members
  add constraint team_members_group_type_check
  check (group_type in ('leadership', 'advisors', 'students', 'web', 'core'));

update public.team_members
set
  group_type = 'core',
  role = case when lower(trim(role)) = 'coordinator' then 'Core Team' else role end
where group_type = 'students'
  and not (
    lower(name) like 'vinay%'
    or lower(name) like 'rohan%'
    or lower(name) like 'shivam%'
    or lower(name) like 'vivek%'
  );

update public.team_members
set role = 'Coordinator'
where group_type = 'students';

-- Recompute global sort_order aligned with leadership -> advisors -> students -> web -> core
with ranked as (
  select
    id,
    row_number() over (
      order by
        case group_type
          when 'leadership' then 1
          when 'advisors' then 2
          when 'students' then 3
          when 'web' then 4
          when 'core' then 5
          else 6
        end,
        sort_order asc,
        id asc
    ) as next_order
  from public.team_members
)
update public.team_members t
set sort_order = r.next_order
from ranked r
where t.id = r.id;
