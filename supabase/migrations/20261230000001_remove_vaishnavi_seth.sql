-- Remove Vaishnavi Seth from the organizing team table if present
delete from public.team_members
where lower(trim(name)) = 'vaishnavi seth';
