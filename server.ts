import express, { Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  AnnouncementRow,
  CATEGORY_SLUG_MAP,
  DEFAULT_SITE_SETTINGS_ROW,
  EventRow,
  RegistrationRow,
  SiteSettingsRow,
  SponsorRow,
  TeamRow,
  VALID_CATEGORIES,
  asStringArray,
  queryRegistrations,
  serializeAnnouncement,
  serializeEvent,
  serializeRegistration,
  serializeSiteSettings,
  serializeSponsor,
  serializeTeamMember,
  supabaseAdmin,
  supabasePublic,
} from './server/supabase.ts';
import {
  AuthRole,
  hashPasscode,
  rateLimit,
  requireAdmin,
  requireSuperadmin,
  signAdminToken,
  timingSafeCompareStrings,
  verifyPasscodeHash,
} from './server/auth.ts';
import {
  BHU_EMAIL_RE,
  EMAIL_RE,
  PHONE_RE,
  VALID_ANNOUNCEMENT_TAGS,
  VALID_ATTENDANCE,
  VALID_SPONSOR_TIERS,
  VALID_TEAM_GROUPS,
  cleanText,
  csvCell,
  randomCodeSuffix,
  slugify,
} from './server/utils.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ExportColumnDef {
  key: string;
  header: string;
  extract: (r: RegistrationRow, eventCode: string, membersText: string) => string;
}

const EXPORT_COLUMNS: ExportColumnDef[] = [
  { key: 'registrationCode', header: 'Registration Code', extract: (r) => r.registration_code },
  { key: 'eventCode', header: 'Event Code', extract: (_r, code) => code },
  { key: 'eventTitle', header: 'Event Title', extract: (r) => r.event_title },
  { key: 'category', header: 'Category', extract: (r) => r.category },
  { key: 'fullName', header: 'Participant Name', extract: (r) => r.full_name },
  { key: 'email', header: 'Email', extract: (r) => r.email },
  { key: 'phone', header: 'Phone', extract: (r) => r.phone },
  { key: 'enrollmentNo', header: 'BHU Enrollment No', extract: (r) => r.enrollment_no },
  { key: 'department', header: 'Department', extract: (r) => r.department },
  { key: 'courseYear', header: 'Course & Year', extract: (r) => r.course_year },
  { key: 'participationMode', header: 'Format', extract: (r) => r.participation_mode },
  { key: 'teamName', header: 'Team Name', extract: (r) => r.team_name },
  { key: 'teamMembers', header: 'Team Members', extract: (_r, _code, members) => members },
  { key: 'entryDetails', header: 'Style / Tradition / Track', extract: (r) => r.entry_details },
  { key: 'accompaniment', header: 'Accompaniment', extract: (r) => r.accompaniment },
  { key: 'attendance', header: 'Attendance', extract: (r) => r.attendance || 'Pending' },
  { key: 'score', header: 'Score', extract: (r) => r.score || '' },
  { key: 'createdAt', header: 'Registered At (UTC)', extract: (r) => r.created_at },
];
const EXPORT_COLUMN_MAP = new Map(EXPORT_COLUMNS.map((c) => [c.key, c]));

function missingSecretResponse(res: Response) {
  return res.status(503).json({
    error:
      'Supabase server secret key is not configured. Add SUPABASE_SECRET_KEY in .env to enable registrations and admin operations.',
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ===================== PUBLIC APIs =====================

  app.get('/api/events', async (_req, res) => {
    if (!supabasePublic) {
      return res.status(503).json({ error: 'Supabase URL/key not configured.' });
    }
    const { data, error } = await supabasePublic
      .from('events')
      .select('*')
      .order('serial_no', { ascending: true })
      .order('title', { ascending: true });

    if (error) {
      return res.status(500).json({ error: 'Unable to load events from Supabase.' });
    }
    const events = ((data || []) as EventRow[]).map((row) => serializeEvent(row, 0));
    return res.json({ events });
  });

  app.post('/api/registrations', rateLimit(25, 60_000), async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const eventSlug = cleanText(body.eventSlug, 64);

    const { data: eventData, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('*')
      .eq('slug', eventSlug)
      .maybeSingle();

    if (eventErr) {
      return res.status(500).json({ error: 'Unable to verify event details.' });
    }
    const eventRow = eventData as EventRow | null;
    if (!eventRow) {
      return res.status(400).json({ error: 'Selected event was not found.' });
    }
    if (!eventRow.registration_open) {
      return res
        .status(403)
        .json({ error: `Registrations for ${eventRow.title} are currently closed.` });
    }

    const event = serializeEvent(eventRow);
    const fullName = cleanText(body.fullName, 100);
    const email = cleanText(body.email, 120).toLowerCase();
    const rawPhone = cleanText(body.phone, 20);
    const enrollmentNo = cleanText(body.enrollmentNo, 40).toUpperCase();
    const department = cleanText(body.department, 80);
    const courseYear = cleanText(body.courseYear, 50);
    const teamName = cleanText(body.teamName, 80);
    const entryDetails = cleanText(body.entryDetails, 300);
    const accompaniment = cleanText(body.accompaniment, 200);

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!BHU_EMAIL_RE.test(email)) {
      return res.status(400).json({
        error: 'Only official @bhu.ac.in email addresses are allowed for registration.',
      });
    }
    const digitsOnly = rawPhone.replace(/\D/g, '');
    if (!PHONE_RE.test(rawPhone) || digitsOnly.length < 10 || digitsOnly.length > 13) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }
    if (enrollmentNo.length < 3 || !/^[A-Z0-9\-/]+$/.test(enrollmentNo)) {
      return res.status(400).json({ error: 'Please enter a valid BHU Enrollment / Roll Number.' });
    }
    if (department.length < 2) {
      return res.status(400).json({ error: 'Please select your department.' });
    }
    if (courseYear.length < 2) {
      return res.status(400).json({ error: 'Please select your course and year.' });
    }

    const participationMode: 'Solo' | 'Group' = event.participationType === 'Group' ? 'Group' : 'Solo';

    let cleanedMembers: string[] = [];
    if (Array.isArray(body.teamMembers)) {
      cleanedMembers = body.teamMembers
        .map((m) => cleanText(m, 80))
        .filter((m) => m.length >= 2)
        .slice(0, event.maxTeamSize);
    }

    if (participationMode === 'Group') {
      if (teamName.length < 2) {
        return res.status(400).json({ error: 'Please provide a team name.' });
      }
      const totalParticipants = 1 + cleanedMembers.length;
      if (totalParticipants < event.minTeamSize) {
        return res.status(400).json({
          error: `${event.title} requires at least ${event.minTeamSize} participants (you + ${
            event.minTeamSize - 1
          } teammate${event.minTeamSize - 1 === 1 ? '' : 's'}).`,
        });
      }
      if (totalParticipants > event.maxTeamSize) {
        return res.status(400).json({
          error: `${event.title} allows a maximum of ${event.maxTeamSize} participants per team.`,
        });
      }
    }

    const { data: existing } = await supabaseAdmin
      .from('registrations')
      .select('id, registration_code')
      .eq('event_slug', event.slug)
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      return res.status(409).json({
        error: `This email is already registered for ${event.title} (Ref: ${existing.registration_code}).`,
      });
    }

    const registrationCode = `AAK27-${event.code}-${randomCodeSuffix()}`;

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('registrations')
      .insert({
        registration_code: registrationCode,
        event_slug: event.slug,
        event_title: event.title,
        category: event.category,
        full_name: fullName,
        email,
        phone: rawPhone,
        enrollment_no: enrollmentNo,
        department,
        course_year: courseYear,
        participation_mode: participationMode,
        team_name: participationMode === 'Group' ? teamName : '',
        team_members: participationMode === 'Group' ? cleanedMembers : [],
        entry_details: entryDetails,
        accompaniment,
      })
      .select('*')
      .single();

    if (insertErr) {
      if (insertErr.code === '23505') {
        return res.status(409).json({ error: `This email is already registered for ${event.title}.` });
      }
      return res.status(500).json({ error: 'Unable to save registration right now.' });
    }

    const saved = inserted as RegistrationRow;
    return res.status(201).json({
      registration: {
        registrationCode: saved.registration_code,
        eventCode: event.code,
        eventSlug: event.slug,
        eventTitle: event.title,
        category: event.category,
        scheduleDate: event.scheduleDate,
        scheduleTime: event.scheduleTime,
        venue: event.venue,
        fullName: saved.full_name,
        email: saved.email,
        enrollmentNo: saved.enrollment_no,
        department: saved.department,
        courseYear: saved.course_year,
        participationMode,
        teamName: saved.team_name,
        teamMembers: asStringArray(saved.team_members),
        entryDetails: saved.entry_details,
        accompaniment: saved.accompaniment,
        createdAt: saved.created_at,
      },
    });
  });

  app.get('/api/announcements', async (_req, res) => {
    if (!supabasePublic) {
      return res.json({ announcements: [] });
    }
    const { data, error } = await supabasePublic
      .from('announcements')
      .select('*')
      .eq('published', true)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (error) {
      return res.status(500).json({ error: 'Unable to load announcements.' });
    }
    return res.json({
      announcements: ((data || []) as AnnouncementRow[]).map(serializeAnnouncement),
    });
  });

  app.get('/api/team', async (_req, res) => {
    if (!supabasePublic) {
      return res.json({ leadership: [], advisors: [], web: [], students: [] });
    }
    const { data, error } = await supabasePublic
      .from('team_members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      return res.status(500).json({ error: 'Unable to load organizing committee.' });
    }
    const serialized = ((data || []) as TeamRow[]).map(serializeTeamMember);
    return res.json({
      leadership: serialized.filter((m) => m.groupType === 'leadership'),
      advisors: serialized.filter((m) => m.groupType === 'advisors'),
      web: serialized.filter((m) => m.groupType === 'web'),
      students: serialized.filter((m) => m.groupType === 'students'),
    });
  });

  app.get('/api/sponsors', async (_req, res) => {
    if (!supabasePublic) {
      return res.json({ sponsors: [] });
    }
    const { data, error } = await supabasePublic
      .from('sponsors')
      .select('*')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      return res.status(500).json({ error: 'Unable to load sponsors.' });
    }
    return res.json({
      sponsors: ((data || []) as SponsorRow[]).map(serializeSponsor),
    });
  });

  app.get('/api/settings', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!supabasePublic) {
      return res.json({ settings: serializeSiteSettings(DEFAULT_SITE_SETTINGS_ROW) });
    }
    const { data, error } = await supabasePublic
      .from('site_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) {
      return res.json({ settings: serializeSiteSettings(DEFAULT_SITE_SETTINGS_ROW) });
    }
    return res.json({ settings: serializeSiteSettings(data as SiteSettingsRow) });
  });

  app.post('/api/contact', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 120).toLowerCase();
    const subject = cleanText(body.subject, 140);
    const message = cleanText(body.message, 1500);

    if (name.length < 2 || !EMAIL_RE.test(email) || subject.length < 2 || message.length < 5) {
      return res.status(400).json({ error: 'Please complete all contact form fields accurately.' });
    }

    const { error } = await supabaseAdmin
      .from('contact_messages')
      .insert({ name, email, subject, message });

    if (error) {
      return res.status(500).json({ error: 'Unable to save inquiry right now.' });
    }
    return res.status(201).json({
      ok: true,
      message: 'Inquiry recorded. Our student coordinators will respond soon.',
    });
  });

  // ===================== ADMIN & SUPERADMIN AUTH =====================

  app.get('/api/admin/status', async (_req, res) => {
    const envAdmin = process.env.ADMIN_PASSCODE?.trim();
    const envSuper = process.env.SUPERADMIN_PASSCODE?.trim();

    let dbAdmin = false;
    let dbSuper = false;
    if (supabaseAdmin) {
      const { data } = await supabaseAdmin.from('admin_config').select('id');
      const ids = new Set(((data || []) as { id: number }[]).map((r) => r.id));
      dbAdmin = ids.has(1);
      dbSuper = ids.has(2);
    }

    const adminStatus = envAdmin
      ? { configured: true, mode: 'env' as const }
      : dbAdmin
      ? { configured: true, mode: 'claimed' as const }
      : { configured: false, mode: 'unclaimed' as const };

    const superadminStatus = envSuper
      ? { configured: true, mode: 'env' as const }
      : dbSuper
      ? { configured: true, mode: 'claimed' as const }
      : { configured: false, mode: 'unclaimed' as const };

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      configured: adminStatus.configured,
      mode: adminStatus.mode,
      admin: adminStatus,
      superadmin: superadminStatus,
    });
  });

  app.post('/api/admin/bootstrap', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const role: AuthRole = body.role === 'superadmin' ? 'superadmin' : 'admin';
    const rowId = role === 'superadmin' ? 2 : 1;
    const envPasscode =
      role === 'superadmin'
        ? process.env.SUPERADMIN_PASSCODE?.trim()
        : process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      return res.status(403).json({
        error: `${role === 'superadmin' ? 'Superadmin' : 'Admin'} passcode is managed via server environment configuration.`,
      });
    }
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data: existing } = await supabaseAdmin
      .from('admin_config')
      .select('id')
      .eq('id', rowId)
      .maybeSingle();
    if (existing) {
      return res.status(409).json({
        error: `${role === 'superadmin' ? 'Superadmin' : 'Admin'} passcode has already been claimed. Please sign in.`,
      });
    }

    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      return res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
    }

    const { error } = await supabaseAdmin
      .from('admin_config')
      .insert({ id: rowId, role, password_hash: hashPasscode(passcode) });

    if (error) {
      return res.status(409).json({ error: 'Passcode has already been claimed.' });
    }
    return res.status(201).json({ token: signAdminToken(role), role });
  });

  app.post('/api/admin/login', rateLimit(12, 60_000), async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const role: AuthRole = body.role === 'superadmin' ? 'superadmin' : 'admin';
    const rowId = role === 'superadmin' ? 2 : 1;
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode) {
      return res.status(400).json({ error: 'Please enter the passcode.' });
    }

    const envPasscode =
      role === 'superadmin'
        ? process.env.SUPERADMIN_PASSCODE?.trim()
        : process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      if (!timingSafeCompareStrings(passcode, envPasscode)) {
        return res.status(401).json({ error: `Invalid ${role} passcode.` });
      }
      return res.json({ token: signAdminToken(role), role });
    }

    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data: row } = await supabaseAdmin
      .from('admin_config')
      .select('password_hash')
      .eq('id', rowId)
      .maybeSingle();

    if (!row?.password_hash) {
      return res.status(403).json({
        error: `${role === 'superadmin' ? 'Superadmin' : 'Admin'} passcode has not been set up yet.`,
      });
    }
    if (!verifyPasscodeHash(passcode, row.password_hash)) {
      return res.status(401).json({ error: `Invalid ${role} passcode.` });
    }
    return res.json({ token: signAdminToken(role), role });
  });

  // ===================== ADMIN OVERVIEW & REGISTRATIONS =====================

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    try {
      const [regsRes, eventsRes, contactsRes, annRes] = await Promise.all([
        supabaseAdmin.from('registrations').select('category, department, attendance, score'),
        supabaseAdmin.from('events').select('registration_open'),
        supabaseAdmin.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'Unread'),
        supabaseAdmin.from('announcements').select('id', { count: 'exact', head: true }).eq('published', true),
      ]);

      const regs = (regsRes.data || []) as {
        category: string;
        department: string;
        attendance: string;
        score: string;
      }[];
      const events = (eventsRes.data || []) as { registration_open: boolean }[];

      let presentCount = 0;
      let absentCount = 0;
      let pendingCount = 0;
      let scoredCount = 0;
      const catCounts = new Map<string, number>();
      const deptCounts = new Map<string, number>();

      for (const r of regs) {
        if (r.attendance === 'Present') presentCount += 1;
        else if (r.attendance === 'Absent') absentCount += 1;
        else pendingCount += 1;

        if (r.score && r.score.trim() !== '') scoredCount += 1;
        catCounts.set(r.category, (catCounts.get(r.category) ?? 0) + 1);
        deptCounts.set(r.department, (deptCounts.get(r.department) ?? 0) + 1);
      }

      const categoryBreakdown = Array.from(catCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count);

      const departmentBreakdown = Array.from(deptCounts.entries())
        .map(([department, count]) => ({ department, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        totalRegistrations: regs.length,
        presentCount,
        absentCount,
        pendingCount,
        scoredCount,
        totalEvents: events.length,
        openEvents: events.filter((e) => e.registration_open).length,
        unreadContacts: contactsRes.count ?? 0,
        publishedAnnouncements: annRes.count ?? 0,
        categoryBreakdown,
        departmentBreakdown,
      });
    } catch {
      return res.status(500).json({ error: 'Unable to load admin overview.' });
    }
  });

  app.get('/api/admin/events-with-registrations', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    try {
      const [eventsRes, allRegs] = await Promise.all([
        supabaseAdmin
          .from('events')
          .select('*')
          .order('serial_no', { ascending: true })
          .order('title', { ascending: true }),
        queryRegistrations(supabaseAdmin, {}),
      ]);

      if (eventsRes.error) throw eventsRes.error;
      const serializedRegs = allRegs.map(serializeRegistration);
      const bySlug = new Map<string, ReturnType<typeof serializeRegistration>[]>();

      for (const row of serializedRegs) {
        const list = bySlug.get(row.eventSlug) || [];
        list.push(row);
        bySlug.set(row.eventSlug, list);
      }

      const events = ((eventsRes.data || []) as EventRow[]).map((evRow) => {
        const users = bySlug.get(evRow.slug) || [];
        return {
          ...serializeEvent(evRow, users.length),
          users,
        };
      });

      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        totalRegistrations: serializedRegs.length,
        events,
      });
    } catch {
      return res.status(500).json({ error: 'Unable to load event registrations.' });
    }
  });

  app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const eventSlug = cleanText(req.query.eventSlug, 64);
    const category = cleanText(req.query.category, 40);
    const search = cleanText(req.query.search, 80);

    if (category && category !== 'all' && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category selected.' });
    }

    try {
      const rows = await queryRegistrations(supabaseAdmin, { eventSlug, category, search });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ registrations: rows.map(serializeRegistration) });
    } catch {
      return res.status(500).json({ error: 'Unable to fetch registrations.' });
    }
  });

  app.get('/api/admin/registrations.csv', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const eventSlug = cleanText(req.query.eventSlug, 64);
    const category = cleanText(req.query.category, 40);
    const search = cleanText(req.query.search, 80);
    const columnsParam = typeof req.query.columns === 'string' ? req.query.columns.trim() : '';

    if (category && category !== 'all' && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category selected for CSV export.' });
    }

    let selectedColumns = EXPORT_COLUMNS;
    if (columnsParam) {
      const requestedKeys = columnsParam
        .split(',')
        .map((k) => k.trim())
        .filter((k, idx, arr) => k.length > 0 && arr.indexOf(k) === idx);
      const validCols = requestedKeys
        .map((k) => EXPORT_COLUMN_MAP.get(k))
        .filter((c): c is ExportColumnDef => Boolean(c));
      if (validCols.length === 0) {
        return res.status(400).json({ error: 'Please select at least one valid column to export.' });
      }
      selectedColumns = validCols;
    }

    try {
      const [eventsRes, rows] = await Promise.all([
        supabaseAdmin.from('events').select('slug, code'),
        queryRegistrations(supabaseAdmin, { eventSlug, category, search }),
      ]);

      const eventCodeMap = new Map(
        ((eventsRes.data || []) as { slug: string; code: string }[]).map((e) => [e.slug, e.code])
      );
      const lines = [selectedColumns.map((col) => csvCell(col.header)).join(',')];

      for (const r of rows) {
        const membersText = asStringArray(r.team_members).join('; ');
        const eventCode = eventCodeMap.get(r.event_slug) ?? r.event_slug;
        lines.push(
          selectedColumns.map((col) => csvCell(col.extract(r, eventCode, membersText))).join(',')
        );
      }

      const csvContent = '\uFEFF' + lines.join('\r\n');
      const scopePart =
        eventSlug && eventSlug !== 'all'
          ? eventSlug.replace(/[^a-z0-9-]/gi, '')
          : category && category !== 'all'
          ? category.toLowerCase().replace(/[^a-z0-9-]/gi, '')
          : 'all-events';
      const datePart = new Date().toISOString().slice(0, 10);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="aakanksha-2027-${scopePart}-${datePart}.csv"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(csvContent);
    } catch {
      return res.status(500).json({ error: 'Unable to export CSV.' });
    }
  });

  app.patch('/api/admin/registrations/:id', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid registration ID.' });
    }

    const { data: existingData } = await supabaseAdmin
      .from('registrations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const existing = existingData as RegistrationRow | null;
    if (!existing) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }

    const body = req.body as Record<string, unknown>;
    const nextAttendance =
      typeof body.attendance === 'string' ? body.attendance.trim() : existing.attendance || 'Pending';
    if (!VALID_ATTENDANCE.has(nextAttendance)) {
      return res.status(400).json({ error: 'Attendance must be Pending, Present, or Absent.' });
    }

    let nextScore = existing.score || '';
    if (body.score !== undefined) {
      const rawScore = typeof body.score === 'number' ? String(body.score) : cleanText(body.score, 20);
      if (rawScore !== '' && !/^[0-9]+(\.[0-9]{1,2})?$/.test(rawScore)) {
        return res.status(400).json({ error: 'Score must be a valid number (e.g. 85 or 9.5).' });
      }
      if (rawScore !== '') {
        const num = Number(rawScore);
        if (Number.isNaN(num) || num < 0 || num > 100) {
          return res.status(400).json({ error: 'Score must be between 0 and 100.' });
        }
      }
      nextScore = rawScore;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('registrations')
      .update({ attendance: nextAttendance, score: nextScore })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) {
      return res.status(500).json({ error: 'Could not update registration.' });
    }
    return res.json({ registration: serializeRegistration(updated as RegistrationRow) });
  });

  app.delete('/api/admin/registrations/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid registration ID.' });
    }

    const { data, error } = await supabaseAdmin
      .from('registrations')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) return res.status(500).json({ error: 'Could not delete registration.' });
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }
    return res.json({ ok: true });
  });

  // ===================== ADMIN EVENTS CMS =====================

  app.post('/api/admin/events', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const title = cleanText(body.title, 120);
    const category = cleanText(body.category, 40);
    const participationType = body.participationType === 'Group' ? 'Group' : 'Solo';
    const scheduleDate = cleanText(body.scheduleDate, 80) || 'To Be Announced';
    const scheduleTime =
      cleanText(body.scheduleTime, 120) || 'New Lecture Theatre Complex, I.Sc., BHU';
    const phase = cleanText(body.phase, 80) || 'Phase 1 (Prelims & Written)';
    const venue = cleanText(body.venue, 140) || 'Institute of Science, BHU';
    const shortDescription = cleanText(body.shortDescription, 300);
    const image = cleanText(body.image, 200) || '/img/events/miscallenous.jpeg';
    const extraFieldLabel = cleanText(body.extraFieldLabel, 80) || 'Performance / Entry Track';
    const minTeamSize = Math.max(
      1,
      Number(body.minTeamSize) || (participationType === 'Group' ? 2 : 1)
    );
    const maxTeamSize = Math.max(minTeamSize, Number(body.maxTeamSize) || minTeamSize);
    const maxAccompanists = Math.max(0, Number(body.maxAccompanists) || 0);
    const allottedMinutes = body.allottedMinutes ? Math.max(1, Number(body.allottedMinutes)) : null;

    if (title.length < 3 || !VALID_CATEGORIES.has(category) || shortDescription.length < 10) {
      return res.status(400).json({
        error: 'Provide a valid title, category, and short description (at least 10 characters).',
      });
    }

    const baseSlug = slugify(title) || `event-${Date.now()}`;
    const { data: existing } = await supabaseAdmin
      .from('events')
      .select('slug')
      .eq('slug', baseSlug)
      .maybeSingle();

    const slug = existing ? `${baseSlug}-${randomCodeSuffix().toLowerCase()}` : baseSlug;
    const code = cleanText(body.code, 16).toUpperCase() || `NEW${randomCodeSuffix().slice(0, 3)}`;

    const { data: maxRow } = await supabaseAdmin
      .from('events')
      .select('serial_no')
      .order('serial_no', { ascending: false })
      .limit(1)
      .maybeSingle();

    const maxSerial = (maxRow as { serial_no: number } | null)?.serial_no ?? 0;
    const categorySlug = CATEGORY_SLUG_MAP.get(category as never) || 'miscellaneous';

    const extraFieldOptions = Array.isArray(body.extraFieldOptions)
      ? body.extraFieldOptions.map((o) => cleanText(o, 120)).filter(Boolean)
      : ['Standard Competition Track', 'Other'];
    const rules = Array.isArray(body.rules)
      ? body.rules.map((r) => cleanText(r, 300)).filter(Boolean)
      : [
          'Carry a valid BHU Student ID card or passbook to the venue.',
          'Report 30 minutes before schedule.',
        ];

    const { data: created, error } = await supabaseAdmin
      .from('events')
      .insert({
        slug,
        code,
        serial_no: maxSerial + 1,
        title,
        category,
        category_slug: categorySlug,
        participation_type: participationType,
        min_team_size: minTeamSize,
        max_team_size: maxTeamSize,
        max_accompanists: maxAccompanists,
        allotted_minutes: allottedMinutes,
        schedule_date: scheduleDate,
        schedule_time: scheduleTime,
        phase,
        venue,
        image,
        short_description: shortDescription,
        extra_field_label: extraFieldLabel,
        extra_field_options: extraFieldOptions.length ? extraFieldOptions : ['Standard Competition Track'],
        accompaniment_label: '',
        accompaniment_options: [],
        rules: rules.length ? rules : ['Valid BHU Student ID required.'],
        registration_open: body.registrationOpen === true,
      })
      .select('*')
      .single();

    if (error || !created) {
      return res.status(500).json({ error: 'Unable to create event.' });
    }
    return res.status(201).json({ event: serializeEvent(created as EventRow, 0) });
  });

  app.patch('/api/admin/events/:slug', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const slug = cleanText(req.params.slug, 64);
    const { data: existingData } = await supabaseAdmin
      .from('events')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    const existing = existingData as EventRow | null;
    if (!existing) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const body = req.body as Record<string, unknown>;
    const title = body.title !== undefined ? cleanText(body.title, 120) : existing.title;
    const scheduleDate =
      body.scheduleDate !== undefined ? cleanText(body.scheduleDate, 80) : existing.schedule_date;
    const scheduleTime =
      body.scheduleTime !== undefined ? cleanText(body.scheduleTime, 120) : existing.schedule_time;
    const phase = body.phase !== undefined ? cleanText(body.phase, 80) : existing.phase;
    const venue = body.venue !== undefined ? cleanText(body.venue, 140) : existing.venue;
    const shortDescription =
      body.shortDescription !== undefined
        ? cleanText(body.shortDescription, 300)
        : existing.short_description;
    const registrationOpen =
      typeof body.registrationOpen === 'boolean'
        ? body.registrationOpen
        : existing.registration_open;
    const allottedMinutes =
      body.allottedMinutes === null
        ? null
        : body.allottedMinutes !== undefined
        ? Math.max(1, Number(body.allottedMinutes) || 1)
        : existing.allotted_minutes;
    const rules = Array.isArray(body.rules)
      ? body.rules.map((r) => cleanText(r, 300)).filter(Boolean)
      : existing.rules;

    if (!title || !scheduleDate || !venue) {
      return res.status(400).json({ error: 'Title, schedule date, and venue cannot be empty.' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('events')
      .update({
        title,
        schedule_date: scheduleDate,
        schedule_time: scheduleTime,
        phase,
        venue,
        short_description: shortDescription,
        registration_open: registrationOpen,
        allotted_minutes: allottedMinutes,
        rules,
        updated_at: new Date().toISOString(),
      })
      .eq('slug', slug)
      .select('*')
      .single();

    if (error || !updated) {
      return res.status(500).json({ error: 'Unable to update event.' });
    }

    const { count } = await supabaseAdmin
      .from('registrations')
      .select('id', { count: 'exact', head: true })
      .eq('event_slug', slug);

    return res.json({ event: serializeEvent(updated as EventRow, count ?? 0) });
  });

  app.delete('/api/admin/events/:slug', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const slug = cleanText(req.params.slug, 64);
    const { count } = await supabaseAdmin
      .from('registrations')
      .select('id', { count: 'exact', head: true })
      .eq('event_slug', slug);

    if ((count ?? 0) > 0) {
      return res.status(409).json({
        error: `Cannot delete this event while it has ${count} registration(s). Close registrations instead.`,
      });
    }

    const { data, error } = await supabaseAdmin.from('events').delete().eq('slug', slug).select('slug');
    if (error) return res.status(500).json({ error: 'Unable to delete event.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Event not found.' });
    return res.json({ ok: true });
  });

  // ===================== ADMIN ANNOUNCEMENTS CMS =====================

  app.get('/api/admin/announcements', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data, error } = await supabaseAdmin
      .from('announcements')
      .select('*')
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (error) return res.status(500).json({ error: 'Unable to load announcements.' });
    return res.json({
      announcements: ((data || []) as AnnouncementRow[]).map(serializeAnnouncement),
    });
  });

  app.post('/api/admin/announcements', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const title = cleanText(body.title, 160);
    const summary = cleanText(body.summary, 400);
    const tag = VALID_ANNOUNCEMENT_TAGS.has(String(body.tag)) ? String(body.tag) : 'General';
    const link = cleanText(body.link, 200);
    const pinned = Boolean(body.pinned);
    const published = body.published !== false;

    if (title.length < 4) {
      return res.status(400).json({ error: 'Announcement title must be at least 4 characters.' });
    }

    const { data: created, error } = await supabaseAdmin
      .from('announcements')
      .insert({ title, summary, tag, link, pinned, published })
      .select('*')
      .single();

    if (error || !created) return res.status(500).json({ error: 'Unable to publish announcement.' });
    return res.status(201).json({ announcement: serializeAnnouncement(created as AnnouncementRow) });
  });

  app.patch('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data: existingData } = await supabaseAdmin
      .from('announcements')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const existing = existingData as AnnouncementRow | null;
    if (!existing) return res.status(404).json({ error: 'Announcement not found.' });

    const body = req.body as Record<string, unknown>;
    const title = body.title !== undefined ? cleanText(body.title, 160) : existing.title;
    const summary = body.summary !== undefined ? cleanText(body.summary, 400) : existing.summary;
    const tag =
      body.tag !== undefined && VALID_ANNOUNCEMENT_TAGS.has(String(body.tag))
        ? String(body.tag)
        : existing.tag;
    const link = body.link !== undefined ? cleanText(body.link, 200) : existing.link;
    const pinned = typeof body.pinned === 'boolean' ? body.pinned : existing.pinned;
    const published = typeof body.published === 'boolean' ? body.published : existing.published;

    if (title.length < 4) {
      return res.status(400).json({ error: 'Announcement title must be at least 4 characters.' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('announcements')
      .update({ title, summary, tag, link, pinned, published })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) return res.status(500).json({ error: 'Unable to update announcement.' });
    return res.json({ announcement: serializeAnnouncement(updated as AnnouncementRow) });
  });

  app.delete('/api/admin/announcements/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin
      .from('announcements')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) return res.status(500).json({ error: 'Unable to delete announcement.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Announcement not found.' });
    return res.json({ ok: true });
  });

  // ===================== ADMIN TEAM & SPONSORS CMS =====================

  app.get('/api/admin/team', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data, error } = await supabaseAdmin
      .from('team_members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) return res.status(500).json({ error: 'Unable to load team members.' });
    return res.json({ members: ((data || []) as TeamRow[]).map(serializeTeamMember) });
  });

  app.post('/api/admin/team', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const groupType = VALID_TEAM_GROUPS.has(String(body.groupType))
      ? String(body.groupType)
      : 'students';
    const name = cleanText(body.name, 100);
    const role = cleanText(body.role, 80);
    const dept = cleanText(body.dept, 100);
    const image = cleanText(body.image, 200) || '/img/logo.png';
    const email = cleanText(body.email, 120);
    const phone = cleanText(body.phone, 30);
    const instagram = cleanText(body.instagram, 160);
    const linkedin = cleanText(body.linkedin, 160);

    if (name.length < 2 || role.length < 2 || dept.length < 2) {
      return res.status(400).json({ error: 'Name, role, and department are required.' });
    }

    const { data: maxRow } = await supabaseAdmin
      .from('team_members')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const maxOrder = (maxRow as { sort_order: number } | null)?.sort_order ?? 0;

    const { data: created, error } = await supabaseAdmin
      .from('team_members')
      .insert({
        group_type: groupType,
        name,
        role,
        dept,
        image,
        email,
        phone,
        instagram,
        linkedin,
        sort_order: maxOrder + 1,
      })
      .select('*')
      .single();

    if (error || !created) return res.status(500).json({ error: 'Unable to add team member.' });
    return res.status(201).json({ member: serializeTeamMember(created as TeamRow) });
  });

  app.patch('/api/admin/team/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data: existingData } = await supabaseAdmin
      .from('team_members')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const existing = existingData as TeamRow | null;
    if (!existing) return res.status(404).json({ error: 'Team member not found.' });

    const body = req.body as Record<string, unknown>;
    const groupType =
      body.groupType !== undefined && VALID_TEAM_GROUPS.has(String(body.groupType))
        ? String(body.groupType)
        : existing.group_type;
    const name = body.name !== undefined ? cleanText(body.name, 100) : existing.name;
    const role = body.role !== undefined ? cleanText(body.role, 80) : existing.role;
    const dept = body.dept !== undefined ? cleanText(body.dept, 100) : existing.dept;
    const image = body.image !== undefined ? cleanText(body.image, 200) : existing.image;
    const email = body.email !== undefined ? cleanText(body.email, 120) : existing.email;
    const phone = body.phone !== undefined ? cleanText(body.phone, 30) : existing.phone;

    const { data: updated, error } = await supabaseAdmin
      .from('team_members')
      .update({ group_type: groupType, name, role, dept, image, email, phone })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) return res.status(500).json({ error: 'Unable to update team member.' });
    return res.json({ member: serializeTeamMember(updated as TeamRow) });
  });

  app.delete('/api/admin/team/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin.from('team_members').delete().eq('id', id).select('id');
    if (error) return res.status(500).json({ error: 'Unable to delete team member.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Team member not found.' });
    return res.json({ ok: true });
  });

  app.get('/api/admin/sponsors', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data, error } = await supabaseAdmin
      .from('sponsors')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) return res.status(500).json({ error: 'Unable to load sponsors.' });
    return res.json({ sponsors: ((data || []) as SponsorRow[]).map(serializeSponsor) });
  });

  app.post('/api/admin/sponsors', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const name = cleanText(body.name, 100);
    const tier = VALID_SPONSOR_TIERS.has(String(body.tier)) ? String(body.tier) : 'Partner';
    const image = cleanText(body.image, 200) || '/img/sponsors/1.png';
    const website = cleanText(body.website, 200);
    const active = body.active !== false;

    if (name.length < 2) {
      return res.status(400).json({ error: 'Sponsor name is required.' });
    }

    const { data: maxRow } = await supabaseAdmin
      .from('sponsors')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const maxOrder = (maxRow as { sort_order: number } | null)?.sort_order ?? 0;

    const { data: created, error } = await supabaseAdmin
      .from('sponsors')
      .insert({ name, tier, image, website, active, sort_order: maxOrder + 1 })
      .select('*')
      .single();

    if (error || !created) return res.status(500).json({ error: 'Unable to add sponsor.' });
    return res.status(201).json({ sponsor: serializeSponsor(created as SponsorRow) });
  });

  app.patch('/api/admin/sponsors/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data: existingData } = await supabaseAdmin
      .from('sponsors')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const existing = existingData as SponsorRow | null;
    if (!existing) return res.status(404).json({ error: 'Sponsor not found.' });

    const body = req.body as Record<string, unknown>;
    const name = body.name !== undefined ? cleanText(body.name, 100) : existing.name;
    const tier =
      body.tier !== undefined && VALID_SPONSOR_TIERS.has(String(body.tier))
        ? String(body.tier)
        : existing.tier;
    const image = body.image !== undefined ? cleanText(body.image, 200) : existing.image;
    const website = body.website !== undefined ? cleanText(body.website, 200) : existing.website;
    const active = typeof body.active === 'boolean' ? body.active : existing.active;

    const { data: updated, error } = await supabaseAdmin
      .from('sponsors')
      .update({ name, tier, image, website, active })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) return res.status(500).json({ error: 'Unable to update sponsor.' });
    return res.json({ sponsor: serializeSponsor(updated as SponsorRow) });
  });

  app.delete('/api/admin/sponsors/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin.from('sponsors').delete().eq('id', id).select('id');
    if (error) return res.status(500).json({ error: 'Unable to delete sponsor.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Sponsor not found.' });
    return res.json({ ok: true });
  });

  // ===================== ADMIN CONTACT INBOX =====================

  app.get('/api/admin/contacts', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data, error } = await supabaseAdmin
      .from('contact_messages')
      .select('id, name, email, subject, message, status, created_at')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (error) return res.status(500).json({ error: 'Unable to load contact messages.' });
    const rows = (data || []) as {
      id: number;
      name: string;
      email: string;
      subject: string;
      message: string;
      status: string;
      created_at: string;
    }[];
    return res.json({
      messages: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        subject: r.subject,
        message: r.message,
        status: r.status || 'Unread',
        createdAt: r.created_at,
      })),
    });
  });

  app.patch('/api/admin/contacts/:id', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const body = req.body as Record<string, unknown>;
    const status = body.status === 'Resolved' ? 'Resolved' : 'Unread';
    const { data, error } = await supabaseAdmin
      .from('contact_messages')
      .update({ status })
      .eq('id', id)
      .select('id');

    if (error) return res.status(500).json({ error: 'Unable to update message status.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Message not found.' });
    return res.json({ ok: true, status });
  });

  app.delete('/api/admin/contacts/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin
      .from('contact_messages')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) return res.status(500).json({ error: 'Unable to delete message.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Message not found.' });
    return res.json({ ok: true });
  });

  // ===================== SUPERADMIN EXCLUSIVE CONTROLS =====================

  app.post('/api/superadmin/events/bulk-toggle', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    if (typeof body.registrationOpen !== 'boolean') {
      return res.status(400).json({ error: 'registrationOpen boolean flag is required.' });
    }
    const category = cleanText(body.category, 40);
    if (category && category !== 'all' && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid cultural wing category.' });
    }

    let query = supabaseAdmin
      .from('events')
      .update({
        registration_open: body.registrationOpen,
        updated_at: new Date().toISOString(),
      });

    if (category && category !== 'all') {
      query = query.eq('category', category);
    } else {
      query = query.neq('slug', '');
    }

    const { data, error } = await query.select('slug');
    if (error) {
      return res.status(500).json({ error: 'Unable to bulk toggle event registrations.' });
    }
    return res.json({
      ok: true,
      registrationOpen: body.registrationOpen,
      category: category || 'all',
      updatedCount: (data || []).length,
    });
  });

  app.patch('/api/superadmin/settings', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data: existingData } = await supabaseAdmin
      .from('site_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    const existing = (existingData as SiteSettingsRow | null) ?? DEFAULT_SITE_SETTINGS_ROW;

    const body = req.body as Record<string, unknown>;
    const datesBadge =
      body.datesBadge !== undefined ? cleanText(body.datesBadge, 80) : existing.dates_badge;
    const heroTagline =
      body.heroTagline !== undefined ? cleanText(body.heroTagline, 180) : existing.hero_tagline;
    const scheduleSubtitle =
      body.scheduleSubtitle !== undefined
        ? cleanText(body.scheduleSubtitle, 240)
        : existing.schedule_subtitle;
    const registrationBanner =
      body.registrationBanner !== undefined
        ? cleanText(body.registrationBanner, 320)
        : existing.registration_banner;
    const showRegistrationBanner =
      typeof body.showRegistrationBanner === 'boolean'
        ? body.showRegistrationBanner
        : existing.show_registration_banner;
    const brochureUrl =
      body.brochureUrl !== undefined ? cleanText(body.brochureUrl, 240) : existing.brochure_url;
    const contactEmail =
      body.contactEmail !== undefined ? cleanText(body.contactEmail, 120) : existing.contact_email;
    const contactPhones =
      body.contactPhones !== undefined
        ? cleanText(body.contactPhones, 140)
        : existing.contact_phones;

    if (!datesBadge || !heroTagline || !contactEmail) {
      return res.status(400).json({ error: 'Dates badge, hero tagline, and contact email cannot be empty.' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('site_settings')
      .upsert({
        id: 1,
        dates_badge: datesBadge,
        hero_tagline: heroTagline,
        schedule_subtitle: scheduleSubtitle,
        registration_banner: registrationBanner,
        show_registration_banner: showRegistrationBanner,
        brochure_url: brochureUrl,
        contact_email: contactEmail,
        contact_phones: contactPhones,
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error || !updated) {
      return res.status(500).json({ error: 'Unable to update site settings.' });
    }
    return res.json({ settings: serializeSiteSettings(updated as SiteSettingsRow) });
  });

  app.post('/api/superadmin/security/passcode', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const targetRole: AuthRole = body.targetRole === 'superadmin' ? 'superadmin' : 'admin';
    const newPasscode = typeof body.newPasscode === 'string' ? body.newPasscode.trim() : '';

    if (newPasscode.length < 8 || newPasscode.length > 128) {
      return res.status(400).json({ error: 'New passcode must be between 8 and 128 characters.' });
    }

    const envOverride =
      targetRole === 'superadmin'
        ? process.env.SUPERADMIN_PASSCODE?.trim()
        : process.env.ADMIN_PASSCODE?.trim();
    if (envOverride) {
      return res.status(403).json({
        error: `${targetRole} passcode is currently locked by server environment configuration.`,
      });
    }

    const rowId = targetRole === 'superadmin' ? 2 : 1;
    const { error } = await supabaseAdmin.from('admin_config').upsert({
      id: rowId,
      role: targetRole,
      password_hash: hashPasscode(newPasscode),
      claimed_at: new Date().toISOString(),
    });

    if (error) {
      return res.status(500).json({ error: 'Unable to update passcode.' });
    }
    return res.json({
      ok: true,
      targetRole,
      message: `${targetRole === 'superadmin' ? 'Superadmin' : 'Admin'} passcode updated successfully.`,
    });
  });

  app.get('/api/superadmin/system', requireSuperadmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    try {
      const [eventsRes, regsRes, annRes, teamRes, spRes, msgRes] = await Promise.all([
        supabaseAdmin.from('events').select('category, registration_open'),
        supabaseAdmin.from('registrations').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('announcements').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('team_members').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('sponsors').select('id', { count: 'exact', head: true }),
        supabaseAdmin.from('contact_messages').select('id', { count: 'exact', head: true }),
      ]);

      const evRows = (eventsRes.data || []) as { category: string; registration_open: boolean }[];
      const wingMap = new Map<string, { category: string; total: number; open: number }>();
      for (const e of evRows) {
        const cur = wingMap.get(e.category) || { category: e.category, total: 0, open: 0 };
        cur.total += 1;
        if (e.registration_open) cur.open += 1;
        wingMap.set(e.category, cur);
      }

      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        counts: {
          events: evRows.length,
          openEvents: evRows.filter((e) => e.registration_open).length,
          closedEvents: evRows.filter((e) => !e.registration_open).length,
          registrations: regsRes.count ?? 0,
          announcements: annRes.count ?? 0,
          teamMembers: teamRes.count ?? 0,
          sponsors: spRes.count ?? 0,
          contacts: msgRes.count ?? 0,
        },
        wingBreakdown: Array.from(wingMap.values()),
      });
    } catch {
      return res.status(500).json({ error: 'Unable to load system diagnostics.' });
    }
  });

  // ===================== VITE / STATIC SERVING =====================

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AAKANKSHA 2027 (Supabase backend) running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
