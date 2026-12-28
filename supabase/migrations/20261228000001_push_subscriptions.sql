-- Store browser Web Push subscriptions and per-user notification preferences
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  saved_event_slugs jsonb not null default '[]'::jsonb,
  notify_announcements boolean not null default true,
  notify_saved_events boolean not null default true,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_saved_slugs
  on public.push_subscriptions using gin (saved_event_slugs);

alter table public.push_subscriptions enable row level security;

revoke all on table public.push_subscriptions from public, anon, authenticated;
