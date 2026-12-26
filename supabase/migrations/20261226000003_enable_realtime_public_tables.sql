-- Enable Supabase Realtime replication for public read tables so direct Supabase edits reflect live
do $$
declare
  tbl text;
begin
  foreach tbl in array array['events', 'team_members', 'announcements', 'sponsors', 'site_settings']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;
