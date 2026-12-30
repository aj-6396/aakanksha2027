-- Update schedule dates and phases according to AAKANKSHA'27 Tentative Schedule poster
update public.site_settings
set
  dates_badge = '28 Jan – 21 Feb 2027 (Tentative)',
  schedule_subtitle = 'Tentative Schedule: 28 Jan – 18 Feb Competitions · 21 Feb Grand Finale at Swatantrata Bhawan.',
  updated_at = now()
where id = 1
  and (dates_badge = 'Dates To Be Announced' or dates_badge = '');

update public.announcements
set
  title = 'AAKANKSHA 2027 Tentative Schedule Released (28 Jan – 21 Feb)',
  summary = 'Competitions run tentatively from 28 Jan to 18 Feb 2027, culminating in the Grand Finale on 21 Feb 2027.',
  link = '/#schedule'
where title = 'AAKANKSHA 2027 · Dates To Be Announced Soon';

-- 28 Jan 2027 (Tentative)
update public.events set schedule_date = '28 Jan 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug in ('poster-making', 'collage');

update public.events set schedule_date = '28 Jan (Prelims) · 9 Feb (Finals) 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug = 'quiz';

-- 30 Jan 2027 (Tentative)
update public.events set schedule_date = '30 Jan 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug in (
  'poetry-hindi', 'poetry-english', 'poetry-sanskrit',
  'essay-writing-hindi', 'essay-writing-english', 'essay-writing-sanskrit',
  'short-story-hindi', 'short-story-english'
);

-- 1 Feb 2027 (Tentative)
update public.events set schedule_date = '1 Feb 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug in (
  'debate-hindi', 'debate-english', 'debate-sanskrit',
  'elocution-hindi', 'elocution-english', 'elocution-sanskrit',
  'on-the-spot-painting', 'sketching'
);

-- 3 Feb 2027 (Tentative)
update public.events set schedule_date = '3 Feb 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug in ('turncoat-hindi', 'turncoat-english');

update public.events set schedule_date = '3 Feb (Prelims) · 9 Feb (Finals) 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug = 'treasure-hunt';

-- 5 Feb 2027 (Tentative)
update public.events set schedule_date = '5 Feb 2027 (Tentative)', phase = 'Phase 1 (Prelims & Written)', updated_at = now()
where slug in ('mehndi', 'rangoli', 'cartooning', 'on-the-spot-photography');

-- 15 Feb 2027 (Tentative): Music
update public.events set schedule_date = '15 Feb 2027 (Tentative)', phase = 'Phase 2 (Stage & Auditions)', updated_at = now()
where slug in (
  'solo-vocal-light', 'solo-vocal-classical', 'solo-vocal-bollywood', 'solo-vocal-western',
  'instrumental-percussion', 'instrumental-non-percussion', 'group-vocal-indian', 'group-vocal-western'
);

-- 16 Feb 2027 (Tentative): Dance (Solo & Creative)
update public.events set schedule_date = '16 Feb 2027 (Tentative)', phase = 'Phase 2 (Stage & Auditions)', updated_at = now()
where slug in ('solo-dance-classical', 'solo-dance-film', 'solo-dance-western', 'creative-dance');

-- 17 Feb 2027 (Tentative): Dance (Group) & Choreography
update public.events set schedule_date = '17 Feb 2027 (Tentative)', phase = 'Phase 2 (Stage & Auditions)', updated_at = now()
where slug in ('group-dance-folk', 'group-dance-film', 'choreography');

-- 18 Feb 2027 (Tentative): Theatre
update public.events set schedule_date = '18 Feb 2027 (Tentative)', phase = 'Finale Week (Grand Finals)', updated_at = now()
where slug in ('mimicry', 'monoacting', 'standup-comedy', 'drama', 'mime', 'expression', 'skit');

-- 21 Feb 2027 (Tentative Finale)
update public.events set schedule_date = '21 Feb 2027 (Tentative Finale)', phase = 'Finale Week (Grand Finals)', updated_at = now()
where slug = 'face-of-the-fest';
