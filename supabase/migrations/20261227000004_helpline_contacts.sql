-- Set official 2027 helpline contacts (all 4 shown on Contact Helpdesk; top 2 shown in Footer)
alter table public.site_settings
  alter column contact_phones set default 'Rohan Raj (+91 7488433925), Vinay Kumar Maurya (+91 8303557953), Aman Narwar (+91 6378050013), Shubham Kumar Gond (+91 7275480679)';

insert into public.site_settings (id, contact_phones)
values (
  1,
  'Rohan Raj (+91 7488433925), Vinay Kumar Maurya (+91 8303557953), Aman Narwar (+91 6378050013), Shubham Kumar Gond (+91 7275480679)'
)
on conflict (id) do update
  set contact_phones = 'Rohan Raj (+91 7488433925), Vinay Kumar Maurya (+91 8303557953), Aman Narwar (+91 6378050013), Shubham Kumar Gond (+91 7275480679)',
      updated_at = now();
