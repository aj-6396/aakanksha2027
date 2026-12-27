import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { EVENT_CATEGORIES } from '../src/data/events.ts';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const publishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim() || '';
const secretKey =
  process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

const clientOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
};

export const supabasePublic: SupabaseClient | null =
  supabaseUrl && (publishableKey || secretKey)
    ? createClient(supabaseUrl, publishableKey || secretKey, clientOptions)
    : null;

export const supabaseAdmin: SupabaseClient | null =
  supabaseUrl && secretKey ? createClient(supabaseUrl, secretKey, clientOptions) : null;

export const CATEGORY_SLUG_MAP = new Map(EVENT_CATEGORIES.map((c) => [c.name, c.slug]));
export const VALID_CATEGORIES = new Set<string>(EVENT_CATEGORIES.map((c) => c.name));

export function asStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((item) => String(item));
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export interface EventRow {
  slug: string;
  code: string;
  serial_no: number;
  title: string;
  category: string;
  category_slug: string;
  participation_type: 'Solo' | 'Group';
  min_team_size: number;
  max_team_size: number;
  max_accompanists: number;
  allotted_minutes: number | null;
  schedule_date: string;
  schedule_time: string;
  phase: string;
  venue: string;
  image: string;
  short_description: string;
  extra_field_label: string;
  extra_field_options: unknown;
  accompaniment_label: string;
  accompaniment_options: unknown;
  rules: unknown;
  registration_open: boolean;
  updated_at: string;
}

export function serializeEvent(row: EventRow, registeredCount = 0) {
  const accompOpts = asStringArray(row.accompaniment_options);
  return {
    slug: row.slug,
    code: row.code,
    serialNo: row.serial_no,
    title: row.title,
    category: row.category,
    categorySlug: row.category_slug,
    participationType: row.participation_type,
    minTeamSize: row.min_team_size,
    maxTeamSize: row.max_team_size,
    maxAccompanists: row.max_accompanists,
    allottedMinutes: row.allotted_minutes,
    scheduleDate: row.schedule_date,
    scheduleTime: row.schedule_time,
    phase: row.phase,
    venue: row.venue,
    image: row.image,
    shortDescription: row.short_description,
    extraFieldLabel: row.extra_field_label,
    extraFieldOptions: asStringArray(row.extra_field_options),
    accompanimentLabel: row.accompaniment_label || undefined,
    accompanimentOptions: accompOpts.length > 0 ? accompOpts : undefined,
    rules: asStringArray(row.rules),
    registrationOpen: Boolean(row.registration_open),
    registeredCount,
  };
}

export interface RegistrationRow {
  id: number;
  registration_code: string;
  event_slug: string;
  event_title: string;
  category: string;
  full_name: string;
  email: string;
  phone: string;
  enrollment_no: string;
  department: string;
  course_year: string;
  participation_mode: string;
  team_name: string;
  team_members: unknown;
  entry_details: string;
  accompaniment: string;
  instagram_id?: string;
  photo_storage_path?: string;
  drive_file_id?: string;
  drive_file_url?: string;
  attendance: string;
  score: string;
  created_at: string;
}

export function serializeRegistration(r: RegistrationRow) {
  return {
    id: r.id,
    registrationCode: r.registration_code,
    eventSlug: r.event_slug,
    eventTitle: r.event_title,
    category: r.category,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    enrollmentNo: r.enrollment_no,
    department: r.department,
    courseYear: r.course_year,
    participationMode: r.participation_mode,
    teamName: r.team_name,
    teamMembers: asStringArray(r.team_members),
    entryDetails: r.entry_details,
    accompaniment: r.accompaniment,
    instagramId: r.instagram_id || '',
    hasPhoto: Boolean(r.photo_storage_path || r.drive_file_id),
    driveFileUrl: r.drive_file_url || '',
    attendance: r.attendance || 'Pending',
    score: r.score || '',
    createdAt: r.created_at,
  };
}

export interface AnnouncementRow {
  id: number;
  title: string;
  summary: string;
  tag: string;
  link: string;
  pinned: boolean;
  published: boolean;
  created_at: string;
}

export function serializeAnnouncement(row: AnnouncementRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    tag: row.tag,
    link: row.link,
    pinned: Boolean(row.pinned),
    published: Boolean(row.published),
    createdAt: row.created_at,
  };
}

export interface TeamRow {
  id: number;
  group_type: 'leadership' | 'advisors' | 'students' | 'web' | 'core';
  name: string;
  role: string;
  dept: string;
  image: string;
  email: string;
  phone: string;
  show_phone?: boolean;
  instagram: string;
  linkedin: string;
  sort_order: number;
}

export function serializeTeamMember(row: TeamRow, includePrivatePhone = false) {
  const canShowPhone = includePrivatePhone || Boolean(row.show_phone);
  return {
    id: row.id,
    groupType: row.group_type,
    name: row.name,
    role: row.role,
    dept: row.dept,
    image: row.image,
    email: row.email,
    phone: canShowPhone ? row.phone : '',
    ...(includePrivatePhone ? { showPhone: Boolean(row.show_phone) } : {}),
    instagram: row.instagram,
    linkedin: row.linkedin,
    sortOrder: row.sort_order,
  };
}

/** Serializer for rows read from team_members_public, where Postgres has already masked hidden phones. */
export function serializePublicTeamMember(row: TeamRow) {
  return {
    id: row.id,
    groupType: row.group_type,
    name: row.name,
    role: row.role,
    dept: row.dept,
    image: row.image,
    email: row.email,
    phone: row.phone || '',
    instagram: row.instagram,
    linkedin: row.linkedin,
    sortOrder: row.sort_order,
  };
}

export interface OrganizerPermissions {
  canViewRegistrations: boolean;
  canExportCsv: boolean;
  canEditAttendanceScore: boolean;
  canToggleEvents: boolean;
  canManageAnnouncements: boolean;
  canManageInbox: boolean;
  allowedCategories: string[];
}

export const DEFAULT_ADMIN_PERMISSIONS: OrganizerPermissions = {
  canViewRegistrations: true,
  canExportCsv: true,
  canEditAttendanceScore: true,
  canToggleEvents: true,
  canManageAnnouncements: true,
  canManageInbox: true,
  allowedCategories: [],
};

export const FULL_SUPERADMIN_PERMISSIONS: OrganizerPermissions = {
  ...DEFAULT_ADMIN_PERMISSIONS,
  allowedCategories: [],
};

export function normalizeOrganizerPermissions(
  raw: unknown,
  role: 'admin' | 'superadmin' = 'admin'
): OrganizerPermissions {
  if (role === 'superadmin') {
    return { ...FULL_SUPERADMIN_PERMISSIONS, allowedCategories: [] };
  }
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allowedCategories = Array.isArray(src.allowedCategories)
    ? Array.from(
        new Set(
          src.allowedCategories
            .map((c) => (typeof c === 'string' ? c.trim() : ''))
            .filter((c) => VALID_CATEGORIES.has(c))
        )
      )
    : [];

  return {
    canViewRegistrations:
      typeof src.canViewRegistrations === 'boolean'
        ? src.canViewRegistrations
        : DEFAULT_ADMIN_PERMISSIONS.canViewRegistrations,
    canExportCsv:
      typeof src.canExportCsv === 'boolean'
        ? src.canExportCsv
        : DEFAULT_ADMIN_PERMISSIONS.canExportCsv,
    canEditAttendanceScore:
      typeof src.canEditAttendanceScore === 'boolean'
        ? src.canEditAttendanceScore
        : DEFAULT_ADMIN_PERMISSIONS.canEditAttendanceScore,
    canToggleEvents:
      typeof src.canToggleEvents === 'boolean'
        ? src.canToggleEvents
        : DEFAULT_ADMIN_PERMISSIONS.canToggleEvents,
    canManageAnnouncements:
      typeof src.canManageAnnouncements === 'boolean'
        ? src.canManageAnnouncements
        : DEFAULT_ADMIN_PERMISSIONS.canManageAnnouncements,
    canManageInbox:
      typeof src.canManageInbox === 'boolean'
        ? src.canManageInbox
        : DEFAULT_ADMIN_PERMISSIONS.canManageInbox,
    allowedCategories,
  };
}

export interface OrganizerRow {
  user_id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'superadmin';
  disabled: boolean;
  token_version: number;
  permissions?: OrganizerPermissions | null;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
}

export function serializeOrganizer(row: OrganizerRow) {
  return {
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    disabled: Boolean(row.disabled),
    permissions: normalizeOrganizerPermissions(row.permissions, row.role),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface AuditLogRow {
  id: number;
  actor_user_id: string | null;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  ip_address: string;
  created_at: string;
}

export interface SponsorRow {
  id: number;
  name: string;
  tier: 'Title' | 'Co-Sponsor' | 'Partner';
  image: string;
  website: string;
  active: boolean;
  sort_order: number;
}

export function serializeSponsor(row: SponsorRow) {
  return {
    id: row.id,
    name: row.name,
    tier: row.tier,
    image: row.image,
    website: row.website,
    active: Boolean(row.active),
    sortOrder: row.sort_order,
  };
}

export interface SiteSettingsRow {
  id: number;
  dates_badge: string;
  hero_tagline: string;
  schedule_subtitle: string;
  registration_banner: string;
  show_registration_banner: boolean;
  brochure_url: string;
  contact_email: string;
  contact_phones: string;
  updated_at?: string;
}

export const DEFAULT_SITE_SETTINGS_ROW: SiteSettingsRow = {
  id: 1,
  dates_badge: 'Dates To Be Announced',
  hero_tagline: 'Reverberating talents since 1995 — Spread the Colors of Diversity!',
  schedule_subtitle:
    'Audition rounds at New Lecture Theatre Complex · Carnival & Finals at Swatantrata Bhawan · Dates To Be Announced.',
  registration_banner:
    'Event registration forms are currently closed and will open individually soon. Please review the official rules meanwhile.',
  show_registration_banner: true,
  brochure_url: '',
  contact_email: 'isc.aakanksha@bhu.ac.in',
  contact_phones:
    'Rohan Raj (+91 7488433925), Vinay Kumar Maurya (+91 8303557953), Aman Narwar (+91 6378050013), Shubham Kumar Gond (+91 7275480679)',
};

export function serializeSiteSettings(row: SiteSettingsRow) {
  return {
    datesBadge: row.dates_badge,
    heroTagline: row.hero_tagline,
    scheduleSubtitle: row.schedule_subtitle,
    registrationBanner: row.registration_banner,
    showRegistrationBanner: Boolean(row.show_registration_banner),
    brochureUrl: row.brochure_url,
    contactEmail: row.contact_email,
    contactPhones: row.contact_phones,
  };
}

export async function queryRegistrations(
  client: SupabaseClient,
  filters: { eventSlug?: string; category?: string; search?: string }
): Promise<RegistrationRow[]> {
  let query = client
    .from('registrations')
    .select(
      'id, registration_code, event_slug, event_title, category, full_name, email, phone, enrollment_no, department, course_year, participation_mode, team_name, team_members, entry_details, accompaniment, instagram_id, photo_storage_path, drive_file_id, drive_file_url, attendance, score, created_at'
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (filters.eventSlug && filters.eventSlug !== 'all') {
    query = query.eq('event_slug', filters.eventSlug);
  }
  if (filters.category && filters.category !== 'all') {
    query = query.eq('category', filters.category);
  }
  if (filters.search) {
    const safe = filters.search.replace(/[,()]/g, ' ').trim();
    if (safe) {
      const p = `%${safe}%`;
      query = query.or(
        `full_name.ilike.${p},email.ilike.${p},enrollment_no.ilike.${p},registration_code.ilike.${p},team_name.ilike.${p},department.ilike.${p},instagram_id.ilike.${p}`
      );
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as RegistrationRow[];
}
