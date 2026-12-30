import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  sortEventsByDate,
  type FestivalAnnouncement,
  type FestivalEvent,
  type SponsorRecord,
  type TeamMemberRecord,
} from '../data/events';
import type { SiteSettings } from '../hooks/useSiteSettings';

let cachedClient: SupabaseClient | null = null;
let cachedTurnstileSiteKey: string | null = null;
let publicConfigPromise: Promise<{ url: string; publishableKey: string; turnstileSiteKey: string } | null> | null =
  null;

function buildClient(url: string, key: string): SupabaseClient | null {
  if (!url || !key) return null;
  if (!cachedClient) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

async function fetchPublicConfigOnce() {
  if (!publicConfigPromise) {
    publicConfigPromise = (async () => {
      try {
        const res = await fetch('/api/public-config', { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return null;
        const data = (await res.json()) as {
          url?: string;
          publishableKey?: string;
          turnstileSiteKey?: string;
        };
        return {
          url: (data.url || '').trim(),
          publishableKey: (data.publishableKey || '').trim(),
          turnstileSiteKey: (data.turnstileSiteKey || '').trim(),
        };
      } catch {
        return null;
      }
    })();
  }
  return publicConfigPromise;
}

export async function fetchTurnstileSiteKey(): Promise<string> {
  if (cachedTurnstileSiteKey !== null) return cachedTurnstileSiteKey;
  const compileSiteKey =
    typeof __AAKANKSHA_TURNSTILE_SITE_KEY__ === 'string'
      ? __AAKANKSHA_TURNSTILE_SITE_KEY__.trim()
      : '';
  if (compileSiteKey) {
    cachedTurnstileSiteKey = compileSiteKey;
    return cachedTurnstileSiteKey;
  }
  const config = await fetchPublicConfigOnce();
  if (config?.turnstileSiteKey) {
    cachedTurnstileSiteKey = config.turnstileSiteKey;
    return cachedTurnstileSiteKey;
  }
  cachedTurnstileSiteKey = import.meta.env.DEV ? '1x00000000000000000000AA' : '';
  return cachedTurnstileSiteKey;
}

export async function getPublicSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;

  const compileUrl =
    typeof __AAKANKSHA_SUPABASE_URL__ === 'string' ? __AAKANKSHA_SUPABASE_URL__.trim() : '';
  const compileKey =
    typeof __AAKANKSHA_SUPABASE_KEY__ === 'string' ? __AAKANKSHA_SUPABASE_KEY__.trim() : '';

  if (compileUrl && compileKey) {
    return buildClient(compileUrl, compileKey);
  }

  const config = await fetchPublicConfigOnce();
  if (!config) return null;
  return buildClient(config.url, config.publishableKey);
}

async function fetchApiJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchLiveTeam(): Promise<{
  leadership: TeamMemberRecord[];
  advisors: TeamMemberRecord[];
  students: TeamMemberRecord[];
  web: TeamMemberRecord[];
  core: TeamMemberRecord[];
} | null> {
  const api = await fetchApiJson<{
    leadership?: TeamMemberRecord[];
    advisors?: TeamMemberRecord[];
    students?: TeamMemberRecord[];
    web?: TeamMemberRecord[];
    core?: TeamMemberRecord[];
  }>('/api/team');
  if (api && Array.isArray(api.leadership) && Array.isArray(api.students)) {
    return {
      leadership: api.leadership,
      advisors: api.advisors || [],
      students: api.students,
      web: api.web || [],
      core: api.core || [],
    };
  }

  const client = await getPublicSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('team_members_public')
    .select('id, group_type, name, role, dept, image, email, phone, instagram, linkedin, sort_order')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error || !data) return null;

  const mapped: TeamMemberRecord[] = data.map((row: Record<string, unknown>) => ({
    id: Number(row.id),
    groupType: row.group_type as TeamMemberRecord['groupType'],
    name: String(row.name || ''),
    role: String(row.role || ''),
    dept: String(row.dept || ''),
    image: String(row.image || ''),
    email: row.email ? String(row.email) : undefined,
    phone: row.phone ? String(row.phone) : undefined,
    instagram: row.instagram ? String(row.instagram) : undefined,
    linkedin: row.linkedin ? String(row.linkedin) : undefined,
    sortOrder: Number(row.sort_order || 0),
  }));

  return {
    leadership: mapped.filter((m) => m.groupType === 'leadership'),
    advisors: mapped.filter((m) => m.groupType === 'advisors'),
    students: mapped.filter((m) => m.groupType === 'students'),
    web: mapped.filter((m) => m.groupType === 'web'),
    core: mapped.filter((m) => m.groupType === 'core'),
  };
}

export async function fetchLiveEvents(): Promise<(FestivalEvent & { registeredCount: number })[] | null> {
  const api = await fetchApiJson<{ events?: (FestivalEvent & { registeredCount: number })[] }>(
    '/api/events'
  );
  if (api && Array.isArray(api.events)) {
    return sortEventsByDate(api.events);
  }

  const client = await getPublicSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('events')
    .select(
      'slug, code, serial_no, title, category, category_slug, participation_type, min_team_size, max_team_size, max_accompanists, allotted_minutes, schedule_date, schedule_time, phase, venue, image, short_description, extra_field_label, extra_field_options, accompaniment_label, accompaniment_options, rules, registration_open'
    )
    .order('serial_no', { ascending: true })
    .order('title', { ascending: true });

  if (error || !data) return null;

  return sortEventsByDate(
    data.map((row: Record<string, unknown>) => ({
      slug: String(row.slug || ''),
      code: String(row.code || ''),
      serialNo: Number(row.serial_no || 0),
      title: String(row.title || ''),
      category: row.category as FestivalEvent['category'],
      categorySlug: String(row.category_slug || ''),
      participationType: row.participation_type === 'Group' ? ('Group' as const) : ('Solo' as const),
      minTeamSize: Number(row.min_team_size || 1),
      maxTeamSize: Number(row.max_team_size || 1),
      maxAccompanists: Number(row.max_accompanists || 0),
      allottedMinutes: row.allotted_minutes === null ? null : Number(row.allotted_minutes),
      scheduleDate: String(row.schedule_date || 'To Be Announced'),
      scheduleTime: String(row.schedule_time || ''),
      phase: String(row.phase || '') as FestivalEvent['phase'],
      venue: String(row.venue || ''),
      image: String(row.image || ''),
      shortDescription: String(row.short_description || ''),
      extraFieldLabel: String(row.extra_field_label || ''),
      extraFieldOptions: Array.isArray(row.extra_field_options)
        ? row.extra_field_options.map(String)
        : [],
      accompanimentLabel: row.accompaniment_label ? String(row.accompaniment_label) : undefined,
      accompanimentOptions: Array.isArray(row.accompaniment_options)
        ? row.accompaniment_options.map(String)
        : undefined,
      rules: Array.isArray(row.rules) ? row.rules.map(String) : [],
      registrationOpen: Boolean(row.registration_open),
      registeredCount: 0,
    }))
  );
}

export async function fetchLiveAnnouncements(): Promise<FestivalAnnouncement[] | null> {
  const api = await fetchApiJson<{ announcements?: FestivalAnnouncement[] }>('/api/announcements');
  if (api && Array.isArray(api.announcements)) return api.announcements;

  const client = await getPublicSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('announcements')
    .select('id, title, summary, tag, link, pinned, published, created_at')
    .eq('published', true)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (error || !data) return null;
  return data.map((row: Record<string, unknown>) => ({
    id: Number(row.id),
    title: String(row.title || ''),
    summary: String(row.summary || ''),
    tag: String(row.tag || 'General') as FestivalAnnouncement['tag'],
    link: String(row.link || ''),
    pinned: Boolean(row.pinned),
    published: Boolean(row.published),
    createdAt: String(row.created_at || ''),
  }));
}

export async function fetchLiveSponsors(): Promise<SponsorRecord[] | null> {
  const api = await fetchApiJson<{ sponsors?: SponsorRecord[] }>('/api/sponsors');
  if (api && Array.isArray(api.sponsors)) return api.sponsors;

  const client = await getPublicSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('sponsors')
    .select('id, name, tier, image, website, active, sort_order')
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  if (error || !data) return null;
  return data.map((row: Record<string, unknown>) => ({
    id: Number(row.id),
    name: String(row.name || ''),
    tier: String(row.tier || 'Partner') as SponsorRecord['tier'],
    image: String(row.image || ''),
    website: String(row.website || ''),
    active: Boolean(row.active),
    sortOrder: Number(row.sort_order || 0),
  }));
}

export async function fetchLiveSiteSettings(): Promise<Partial<SiteSettings> | null> {
  const api = await fetchApiJson<{ settings?: Partial<SiteSettings> }>('/api/settings');
  if (api?.settings) return api.settings;

  const client = await getPublicSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('site_settings')
    .select(
      'dates_badge, hero_tagline, schedule_subtitle, registration_banner, show_registration_banner, brochure_url, contact_email, contact_phones'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    datesBadge: String(row.dates_badge || 'Dates To Be Announced'),
    heroTagline: String(row.hero_tagline || ''),
    scheduleSubtitle: String(row.schedule_subtitle || ''),
    registrationBanner: String(row.registration_banner || ''),
    showRegistrationBanner: Boolean(row.show_registration_banner),
    brochureUrl: String(row.brochure_url || ''),
    contactEmail: String(row.contact_email || ''),
    contactPhones: String(row.contact_phones || ''),
  };
}

export function notifyLiveDataChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('aakanksha-live-refresh'));
  }
}

export function subscribeLiveTables(tables: string[], onUpdate: () => void): () => void {
  let cancelled = false;
  let activeChannel: { unsubscribe: () => void } | null = null;
  let debounceTimer: number | null = null;
  const tableSet = new Set(tables);

  const scheduleUpdate = () => {
    if (cancelled) return;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (!cancelled) onUpdate();
    }, 150);
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') scheduleUpdate();
  };

  window.addEventListener('focus', scheduleUpdate);
  window.addEventListener('aakanksha-live-refresh', scheduleUpdate);
  document.addEventListener('visibilitychange', handleVisibility);

  getPublicSupabaseClient().then((client) => {
    if (!client || cancelled) return;
    let channel = client.channel(`live-${tables.join('-')}-${Date.now()}`);
    for (const table of tables) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => scheduleUpdate()
      );
    }
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'realtime_signals' },
      (payload) => {
        const nextRow = payload.new as { table_name?: string } | null;
        if (!nextRow?.table_name || tableSet.has(nextRow.table_name)) {
          scheduleUpdate();
        }
      }
    );
    channel.subscribe();
    activeChannel = channel;
  });

  return () => {
    cancelled = true;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    window.removeEventListener('focus', scheduleUpdate);
    window.removeEventListener('aakanksha-live-refresh', scheduleUpdate);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (activeChannel) {
      activeChannel.unsubscribe();
    }
  };
}
