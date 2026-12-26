import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import {
  DEFAULT_ANNOUNCEMENTS,
  EVENT_CATEGORIES,
  FESTIVAL_EVENTS,
  FestivalEvent,
  SPONSORS,
  TEAM_MEMBERS,
} from '../src/data/events.ts';
import { safeJsonArray } from './utils.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'aakanksha.db');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_code TEXT NOT NULL UNIQUE,
    event_slug TEXT NOT NULL,
    event_title TEXT NOT NULL,
    category TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    enrollment_no TEXT NOT NULL,
    department TEXT NOT NULL,
    course_year TEXT NOT NULL,
    participation_mode TEXT NOT NULL,
    team_name TEXT NOT NULL DEFAULT '',
    team_members TEXT NOT NULL DEFAULT '[]',
    entry_details TEXT NOT NULL DEFAULT '',
    accompaniment TEXT NOT NULL DEFAULT '',
    attendance TEXT NOT NULL DEFAULT 'Pending',
    score TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(event_slug, email)
  );

  CREATE INDEX IF NOT EXISTS idx_registrations_event ON registrations(event_slug);
  CREATE INDEX IF NOT EXISTS idx_registrations_category ON registrations(category);
  CREATE INDEX IF NOT EXISTS idx_registrations_created ON registrations(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_registrations_code ON registrations(registration_code);

  CREATE TABLE IF NOT EXISTS events (
    slug TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    serial_no INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    category_slug TEXT NOT NULL,
    participation_type TEXT NOT NULL,
    min_team_size INTEGER NOT NULL DEFAULT 1,
    max_team_size INTEGER NOT NULL DEFAULT 1,
    max_accompanists INTEGER NOT NULL DEFAULT 0,
    allotted_minutes INTEGER,
    schedule_date TEXT NOT NULL,
    schedule_time TEXT NOT NULL,
    phase TEXT NOT NULL,
    venue TEXT NOT NULL,
    image TEXT NOT NULL,
    short_description TEXT NOT NULL,
    extra_field_label TEXT NOT NULL,
    extra_field_options TEXT NOT NULL DEFAULT '[]',
    accompaniment_label TEXT NOT NULL DEFAULT '',
    accompaniment_options TEXT NOT NULL DEFAULT '[]',
    rules TEXT NOT NULL DEFAULT '[]',
    registration_open INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    tag TEXT NOT NULL DEFAULT 'General',
    link TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_type TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    dept TEXT NOT NULL,
    image TEXT NOT NULL DEFAULT '/img/logo.png',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    instagram TEXT NOT NULL DEFAULT '',
    linkedin TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sponsors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'Partner',
    image TEXT NOT NULL,
    website TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Unread',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    claimed_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe column migrations for upgrading an existing local DB
const regCols = new Set(
  (db.prepare(`PRAGMA table_info(registrations)`).all() as { name: string }[]).map((c) => c.name)
);
if (!regCols.has('accompaniment')) {
  db.exec(`ALTER TABLE registrations ADD COLUMN accompaniment TEXT NOT NULL DEFAULT ''`);
}
if (!regCols.has('attendance')) {
  db.exec(`ALTER TABLE registrations ADD COLUMN attendance TEXT NOT NULL DEFAULT 'Pending'`);
}
if (!regCols.has('score')) {
  db.exec(`ALTER TABLE registrations ADD COLUMN score TEXT NOT NULL DEFAULT ''`);
}

const contactCols = new Set(
  (db.prepare(`PRAGMA table_info(contact_messages)`).all() as { name: string }[]).map((c) => c.name)
);
if (!contactCols.has('status')) {
  db.exec(`ALTER TABLE contact_messages ADD COLUMN status TEXT NOT NULL DEFAULT 'Unread'`);
}

function seedDatabaseIfEmpty() {
  const eventCount = (db.prepare(`SELECT COUNT(*) as c FROM events`).get() as { c: number }).c;
  if (eventCount === 0) {
    const insertEvent = db.prepare(`
      INSERT INTO events (
        slug, code, serial_no, title, category, category_slug,
        participation_type, min_team_size, max_team_size, max_accompanists,
        allotted_minutes, schedule_date, schedule_time, phase, venue, image,
        short_description, extra_field_label, extra_field_options,
        accompaniment_label, accompaniment_options, rules, registration_open
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const tx = db.transaction((items: FestivalEvent[]) => {
      for (const ev of items) {
        insertEvent.run(
          ev.slug,
          ev.code,
          ev.serialNo,
          ev.title,
          ev.category,
          ev.categorySlug,
          ev.participationType,
          ev.minTeamSize,
          ev.maxTeamSize,
          ev.maxAccompanists,
          ev.allottedMinutes,
          ev.scheduleDate,
          ev.scheduleTime,
          ev.phase,
          ev.venue,
          ev.image,
          ev.shortDescription,
          ev.extraFieldLabel,
          JSON.stringify(ev.extraFieldOptions),
          ev.accompanimentLabel || '',
          JSON.stringify(ev.accompanimentOptions || []),
          JSON.stringify(ev.rules),
          ev.registrationOpen === false ? 0 : 1
        );
      }
    });
    tx(FESTIVAL_EVENTS);
  }

  const announcementCount = (db.prepare(`SELECT COUNT(*) as c FROM announcements`).get() as { c: number }).c;
  if (announcementCount === 0) {
    const insertAnn = db.prepare(`
      INSERT INTO announcements (title, summary, tag, link, pinned, published)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const ann of DEFAULT_ANNOUNCEMENTS) {
      insertAnn.run(ann.title, ann.summary, ann.tag, ann.link, ann.pinned ? 1 : 0, ann.published ? 1 : 0);
    }
  }

  const teamCount = (db.prepare(`SELECT COUNT(*) as c FROM team_members`).get() as { c: number }).c;
  if (teamCount === 0) {
    const insertTeam = db.prepare(`
      INSERT INTO team_members (group_type, name, role, dept, image, email, phone, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let order = 1;
    for (const m of TEAM_MEMBERS.leadership) {
      insertTeam.run('leadership', m.name, m.role, m.dept, m.image, m.email || '', '', order++);
    }
    for (const m of TEAM_MEMBERS.advisors) {
      insertTeam.run('advisors', m.name, m.role, m.dept, m.image, m.email || '', '', order++);
    }
    for (const m of TEAM_MEMBERS.students) {
      insertTeam.run('students', m.name, m.role, m.dept, m.image, m.email || '', m.phone || '', order++);
    }
  }

  const sponsorCount = (db.prepare(`SELECT COUNT(*) as c FROM sponsors`).get() as { c: number }).c;
  if (sponsorCount === 0) {
    const insertSponsor = db.prepare(`
      INSERT INTO sponsors (name, tier, image, website, active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    SPONSORS.forEach((s, idx) => {
      insertSponsor.run(s.name, s.tier, s.image, s.website || '', s.active === false ? 0 : 1, idx + 1);
    });
  }
}

seedDatabaseIfEmpty();

// Update stale /pass announcement links in existing DB
db.prepare(`UPDATE announcements SET link = '/events' WHERE link = '/pass'`).run();
db.prepare(
  `UPDATE announcements SET summary = 'Students of Institute of Science, BHU can now register online using their official @bhu.ac.in email and receive an instant confirmation code.' WHERE summary LIKE '%QR code%'`
).run();

export const CATEGORY_SLUG_MAP = new Map(EVENT_CATEGORIES.map((c) => [c.name, c.slug]));
export const VALID_CATEGORIES = new Set<string>(EVENT_CATEGORIES.map((c) => c.name));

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
  extra_field_options: string;
  accompaniment_label: string;
  accompaniment_options: string;
  rules: string;
  registration_open: number;
  updated_at: string;
}

export function serializeEvent(row: EventRow, registeredCount = 0) {
  const accompOpts = safeJsonArray(row.accompaniment_options);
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
    extraFieldOptions: safeJsonArray(row.extra_field_options),
    accompanimentLabel: row.accompaniment_label || undefined,
    accompanimentOptions: accompOpts.length > 0 ? accompOpts : undefined,
    rules: safeJsonArray(row.rules),
    registrationOpen: row.registration_open === 1,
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
  team_members: string;
  entry_details: string;
  accompaniment: string;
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
    teamMembers: safeJsonArray(r.team_members),
    entryDetails: r.entry_details,
    accompaniment: r.accompaniment,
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
  pinned: number;
  published: number;
  created_at: string;
}

export function serializeAnnouncement(row: AnnouncementRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    tag: row.tag,
    link: row.link,
    pinned: row.pinned === 1,
    published: row.published === 1,
    createdAt: row.created_at,
  };
}

export interface TeamRow {
  id: number;
  group_type: 'leadership' | 'advisors' | 'web' | 'students';
  name: string;
  role: string;
  dept: string;
  image: string;
  email: string;
  phone: string;
  instagram: string;
  linkedin: string;
  sort_order: number;
}

export function serializeTeamMember(row: TeamRow) {
  return {
    id: row.id,
    groupType: row.group_type,
    name: row.name,
    role: row.role,
    dept: row.dept,
    image: row.image,
    email: row.email,
    phone: row.phone,
    instagram: row.instagram,
    linkedin: row.linkedin,
    sortOrder: row.sort_order,
  };
}

export interface SponsorRow {
  id: number;
  name: string;
  tier: 'Title' | 'Co-Sponsor' | 'Partner';
  image: string;
  website: string;
  active: number;
  sort_order: number;
}

export function serializeSponsor(row: SponsorRow) {
  return {
    id: row.id,
    name: row.name,
    tier: row.tier,
    image: row.image,
    website: row.website,
    active: row.active === 1,
    sortOrder: row.sort_order,
  };
}

export function getAllPublicEvents() {
  const rows = db.prepare(`SELECT * FROM events ORDER BY serial_no ASC, title ASC`).all() as EventRow[];
  return rows.map((row) => serializeEvent(row, 0));
}

export function getAllEventsWithCounts() {
  const counts = db
    .prepare(`SELECT event_slug, COUNT(*) as count FROM registrations GROUP BY event_slug`)
    .all() as { event_slug: string; count: number }[];
  const countMap = new Map(counts.map((c) => [c.event_slug, c.count]));
  const rows = db.prepare(`SELECT * FROM events ORDER BY serial_no ASC, title ASC`).all() as EventRow[];
  return rows.map((row) => serializeEvent(row, countMap.get(row.slug) ?? 0));
}

export function getEventBySlug(slug: string): EventRow | undefined {
  return db.prepare(`SELECT * FROM events WHERE slug = ?`).get(slug) as EventRow | undefined;
}

export function queryRegistrations(filters: {
  eventSlug?: string;
  category?: string;
  search?: string;
}): RegistrationRow[] {
  const conditions: string[] = [];
  const params: string[] = [];

  if (filters.eventSlug && filters.eventSlug !== 'all') {
    conditions.push('event_slug = ?');
    params.push(filters.eventSlug);
  }
  if (filters.category && filters.category !== 'all') {
    conditions.push('category = ?');
    params.push(filters.category);
  }
  if (filters.search) {
    const pattern = `%${filters.search}%`;
    conditions.push(
      '(full_name LIKE ? OR email LIKE ? OR enrollment_no LIKE ? OR registration_code LIKE ? OR team_name LIKE ? OR department LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, registration_code, event_slug, event_title, category,
           full_name, email, phone, enrollment_no, department, course_year,
           participation_mode, team_name, team_members, entry_details, accompaniment,
           attendance, score, created_at
    FROM registrations
    ${whereClause}
    ORDER BY created_at DESC, id DESC
  `;
  return db.prepare(sql).all(...params) as RegistrationRow[];
}
