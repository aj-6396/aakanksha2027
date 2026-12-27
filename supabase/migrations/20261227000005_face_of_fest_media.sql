-- Store Instagram handle and submitted photo references (Supabase Storage + Google Drive)
alter table public.registrations
  add column if not exists instagram_id text not null default '',
  add column if not exists photo_storage_path text not null default '',
  add column if not exists drive_file_id text not null default '',
  add column if not exists drive_file_url text not null default '';

-- Private storage bucket for Face of the Fest entries (downloaded via authenticated admin endpoint only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'face-of-the-fest',
  'face-of-the-fest',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;
