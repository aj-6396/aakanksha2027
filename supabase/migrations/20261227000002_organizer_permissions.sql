-- Add per-admin granular access limits (feature toggles + allowed event categories)
alter table public.organizers
  add column if not exists permissions jsonb not null default '{
    "canViewRegistrations": true,
    "canExportCsv": true,
    "canEditAttendanceScore": true,
    "canToggleEvents": true,
    "canManageAnnouncements": true,
    "canManageInbox": true,
    "allowedCategories": []
  }'::jsonb;
