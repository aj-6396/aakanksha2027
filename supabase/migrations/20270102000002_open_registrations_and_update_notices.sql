-- Open registrations for all events and update published default notices & registration banner
update public.events
set
  registration_open = true,
  updated_at = now()
where registration_open = false;

update public.site_settings
set
  registration_banner = 'Registrations are now open for all 49 events! Register with your @bhu.ac.in email and save events to My Schedule.',
  updated_at = now()
where id = 1
  and (
    registration_banner ilike '%currently closed%'
    or registration_banner ilike '%open individually soon%'
    or registration_banner = ''
  );

update public.announcements
set
  title = 'AAKANKSHA 2027 Tentative Schedule Released (28 Jan – 21 Feb)',
  summary = 'Competitions run tentatively from 28 Jan to 18 Feb 2027 (Prelims & Literary/Fine Arts 28 Jan–9 Feb; Stage Rounds 15–18 Feb), culminating in the Grand Finale on 21 Feb 2027 (Tentative).',
  tag = 'Schedule',
  link = '/#schedule'
where title in (
  'AAKANKSHA 2027 · Dates To Be Announced Soon',
  'AAKANKSHA 2027 Tentative Schedule Released (28 Jan – 21 Feb)'
);

update public.announcements
set
  title = 'Registrations Now Open for All 49 Events',
  summary = 'Online registration is now open across every competition for Institute of Science, BHU students. Register with your @bhu.ac.in email and save events to My Schedule for live updates.',
  tag = 'General',
  link = '/events'
where title = 'Event Registrations Opening Individually Soon';

update public.announcements
set
  title = 'Grand Finale & Cultural Nights at Swatantrata Bhawan · 21 Feb 2027 (Tentative)',
  summary = 'Final celebrations and grand cultural showcase across Music, Dance, Theatre, Literary, and Fine Arts are scheduled tentatively for 21 Feb 2027 at Swatantrata Bhawan, BHU.',
  tag = 'Schedule',
  link = '/#schedule'
where title in (
  'Grand Finale & Cultural Nights at Swatantrata Bhawan',
  'Grand Finale & Cultural Nights at Swatantrata Bhawan (21 Feb)'
);
