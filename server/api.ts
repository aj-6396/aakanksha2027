import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import {
  AnnouncementRow,
  AuditLogRow,
  CATEGORY_SLUG_MAP,
  DEFAULT_SITE_SETTINGS_ROW,
  EventRow,
  OrganizerRow,
  RegistrationRow,
  SiteSettingsRow,
  SponsorRow,
  TeamRow,
  VALID_CATEGORIES,
  asStringArray,
  normalizeOrganizerPermissions,
  queryRegistrations,
  serializeAnnouncement,
  serializeEvent,
  serializeOrganizer,
  serializePublicTeamMember,
  serializeRegistration,
  serializeSiteSettings,
  serializeSponsor,
  serializeTeamMember,
  supabaseAdmin,
  supabasePublic,
} from './supabase.ts';
import {
  AuthRole,
  AuthenticatedOrganizer,
  checkDbRateLimit,
  extractClientIp,
  getSessionSecret,
  hasOrganizerPermission,
  isOrganizerCategoryAllowed,
  isProductionEnv,
  requireAdmin,
  requireOrganizerPermission,
  requireSuperadmin,
  signGalleryUploadProof,
  signOrganizerToken,
  signPhotoUploadProof,
  verifyGalleryUploadProof,
  verifyPhotoUploadProof,
} from './auth.ts';
import { getTurnstileConfigError, getTurnstileSiteKey, verifyTurnstileToken } from './turnstile.ts';
import { writeAuditLog } from './audit.ts';
import {
  buildGalleryPhotoFilename,
  buildParticipantPhotoFilename,
  detectImageType,
  downloadPhotoFromGoogleDrive,
  getGalleryFolderId,
  getGoogleDriveDirectDownloadUrl,
  isGoogleDriveConfigured,
  uploadPhotoToGoogleDrive,
} from './drive.ts';
import {
  type PushSubscriptionRow,
  dispatchAnnouncementPush,
  dispatchSavedEventPush,
  getVapidPublicKey,
  isPushConfigured,
  normalizeSlugList,
  sendPushToSubscriptions,
} from './push.ts';
import { sortEventsByDate } from '../src/data/events.ts';
import {
  BHU_EMAIL_RE,
  BHU_ENROLLMENT_RE,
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
} from './utils.ts';

dotenv.config();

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
  { key: 'instagramId', header: 'Instagram ID', extract: (r) => r.instagram_id || '' },
  { key: 'driveFileUrl', header: 'Google Drive Photo', extract: (r) => r.drive_file_url || '' },
  { key: 'attendance', header: 'Attendance', extract: (r) => r.attendance || 'Pending' },
  { key: 'score', header: 'Score', extract: (r) => r.score || '' },
  { key: 'createdAt', header: 'Registered At (UTC)', extract: (r) => r.created_at },
];
const EXPORT_COLUMN_MAP = new Map(EXPORT_COLUMNS.map((c) => [c.key, c]));

function missingSecretResponse(res: Response) {
  return res.status(503).json({
    error:
      'Supabase server secret key is not configured. Add SUPABASE_SECRET_KEY in .env to enable registrations and organizer operations.',
  });
}

function getRequiredAuthConfigErrors(): string[] {
  const missing: string[] = [];
  if (!process.env.SUPABASE_URL?.trim()) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_PUBLISHABLE_KEY?.trim() && !process.env.SUPABASE_ANON_KEY?.trim()) {
    missing.push('SUPABASE_PUBLISHABLE_KEY');
  }
  if (!supabaseAdmin) missing.push('SUPABASE_SECRET_KEY');
  if (!getSessionSecret()) missing.push('SESSION_SECRET');
  if (getTurnstileConfigError()) {
    missing.push('TURNSTILE_SECRET_KEY', 'VITE_TURNSTILE_SITE_KEY');
  }
  return missing;
}

async function enforceDbRateLimits(
  req: Request,
  res: Response,
  rules: { key: string; max: number; windowSeconds: number }[]
): Promise<boolean> {
  if (!supabaseAdmin) {
    missingSecretResponse(res);
    return false;
  }
  for (const rule of rules) {
    const check = await checkDbRateLimit(supabaseAdmin, rule.key, rule.max, rule.windowSeconds);
    if (check.unavailable) {
      res.status(503).json({ error: 'Rate-limit service unavailable. Please retry in a moment.' });
      return false;
    }
    if (!check.allowed) {
      res.status(429).json({
        error: 'Too many attempts. Please wait a few minutes before trying again.',
      });
      return false;
    }
  }
  void req;
  return true;
}

function getActor(res: Response): AuthenticatedOrganizer {
  return res.locals.organizer as AuthenticatedOrganizer;
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  const defaultJsonParser = express.json({ limit: '128kb' });
  const uploadJsonParser = express.json({ limit: '4mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/registrations' || req.path === '/api/gallery/upload') {
      return uploadJsonParser(req, res, next);
    }
    return defaultJsonParser(req, res, next);
  });
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
  });

  app.get('/api/public-config', (_req, res) => {
    return res.json({
      url: process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || '',
      publishableKey:
        process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
        process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
        process.env.SUPABASE_ANON_KEY?.trim() ||
        '',
      turnstileSiteKey: getTurnstileSiteKey(),
    });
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
    const events = sortEventsByDate(
      ((data || []) as EventRow[]).map((row) => serializeEvent(row, 0))
    );
    return res.json({ events });
  });

  app.post('/api/registrations/photo-upload-url', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    if (!getSessionSecret()) {
      return res.status(503).json({ error: 'Server session secret is not configured.' });
    }

    const body = req.body as Record<string, unknown>;
    const eventSlug = cleanText(body.eventSlug, 64);
    const fullName = cleanText(body.fullName, 100);
    const email = cleanText(body.email, 120).toLowerCase();
    const enrollmentNo = cleanText(body.enrollmentNo, 40).toUpperCase();
    const mimeType = cleanText(body.mimeType, 40).toLowerCase();
    const fileSize = Number(body.fileSize);
    const ip = extractClientIp(req);

    if (eventSlug !== 'face-of-the-fest') {
      return res.status(400).json({ error: 'Direct photo upload is only for Face of the Fest.' });
    }
    if (fullName.length < 2 || !BHU_EMAIL_RE.test(email) || !BHU_ENROLLMENT_RE.test(enrollmentNo)) {
      return res.status(400).json({
        error: 'Enter your full name, @bhu.ac.in email, and 6-digit BHU Enrollment Number before uploading.',
      });
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      return res.status(400).json({ error: 'Only JPG, PNG, or WebP photo files are allowed.' });
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 52_428_800) {
      return res.status(400).json({ error: 'Photo size must be between 1 byte and 50 MB.' });
    }

    const allowed = await enforceDbRateLimits(req, res, [
      { key: `regphoto:target:${email}:${eventSlug}`, max: 12, windowSeconds: 900 },
      { key: `regphoto:ip:${ip}`, max: 120, windowSeconds: 900 },
    ]);
    if (!allowed) return;

    const { data: eventData } = await supabaseAdmin
      .from('events')
      .select('slug, code, title, registration_open')
      .eq('slug', eventSlug)
      .maybeSingle();
    const eventRow = eventData as {
      slug: string;
      code: string;
      title: string;
      registration_open: boolean;
    } | null;
    if (!eventRow) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    if (!eventRow.registration_open) {
      return res
        .status(403)
        .json({ error: `Registrations for ${eventRow.title} are currently closed.` });
    }

    const { data: existing } = await supabaseAdmin
      .from('registrations')
      .select('id, registration_code')
      .eq('event_slug', eventSlug)
      .eq('email', email)
      .maybeSingle();
    if (existing) {
      return res.status(409).json({
        error: `This email is already registered for ${eventRow.title} (Ref: ${existing.registration_code}).`,
      });
    }

    const storageBucket = supabaseAdmin.storage?.from('face-of-the-fest');
    if (!storageBucket?.createSignedUploadUrl) {
      return res.json({ directUploadAvailable: false });
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const registrationCode = `AAK27-${eventRow.code}-${randomCodeSuffix()}`;
    const filename = buildParticipantPhotoFilename(fullName, enrollmentNo, registrationCode, ext);
    const storagePath = `registrations/${filename}`;

    const { data: signed, error: signErr } = await storageBucket.createSignedUploadUrl(storagePath);
    if (signErr || !signed?.token) {
      return res.status(503).json({
        error:
          'Photo storage bucket is not ready yet. Ensure Supabase migration 20261227000005_face_of_fest_media.sql has been applied.',
      });
    }

    const proofToken = signPhotoUploadProof({
      registrationCode,
      storagePath,
      email,
      enrollmentNo,
    });

    return res.json({
      directUploadAvailable: true,
      registrationCode,
      storagePath,
      signedToken: signed.token,
      signedUrl: signed.signedUrl,
      proofToken,
    });
  });

  app.post('/api/registrations', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const turnstileErr = getTurnstileConfigError();
    if (turnstileErr) return res.status(503).json({ error: turnstileErr });

    const body = req.body as Record<string, unknown>;
    const eventSlug = cleanText(body.eventSlug, 64);
    const fullName = cleanText(body.fullName, 100);
    const email = cleanText(body.email, 120).toLowerCase();
    const rawPhone = cleanText(body.phone, 20);
    const enrollmentNo = cleanText(body.enrollmentNo, 40).toUpperCase();
    const department = cleanText(body.department, 80);
    const courseYear = cleanText(body.courseYear, 50);
    const teamName = cleanText(body.teamName, 80);
    const entryDetails = cleanText(body.entryDetails, 300);
    const fallbackAccompaniment = cleanText(body.accompaniment, 200);
    const rawInstagramInput = cleanText(body.instagramId, 50);
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    const human = await verifyTurnstileToken(turnstileToken, ip);
    if (!human.success) {
      return res.status(400).json({ error: human.error || 'Verification check failed.' });
    }

    const allowed = await enforceDbRateLimits(req, res, [
      { key: `reg:target:${email || 'none'}:${eventSlug || 'none'}`, max: 8, windowSeconds: 900 },
      { key: `reg:ip:${ip}`, max: 120, windowSeconds: 900 },
    ]);
    if (!allowed) return;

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
    if (!BHU_ENROLLMENT_RE.test(enrollmentNo)) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid 6-digit BHU Enrollment Number (numbers only).' });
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

    let accompaniment = fallbackAccompaniment;
    if (body.accompanists !== undefined) {
      if (!Array.isArray(body.accompanists)) {
        return res.status(400).json({ error: 'Accompanists must be submitted as a list.' });
      }
      const parsedAccompanists: { name: string; enrollmentNo: string; role: string }[] = [];
      for (const rawItem of body.accompanists.slice(0, 20)) {
        const item =
          typeof rawItem === 'string'
            ? { name: rawItem, enrollmentNo: '', role: '' }
            : (rawItem as Record<string, unknown> | null);
        if (!item) continue;
        const aName = cleanText(item.name, 80);
        const aRoll = cleanText(item.enrollmentNo, 40).toUpperCase();
        const aRole = cleanText(item.role, 60);
        if (!aName && !aRoll && !aRole) continue;
        if (aName.length < 2) {
          return res.status(400).json({
            error: 'Each accompanist must include a full name (at least 2 characters).',
          });
        }
        if (!aRoll || !BHU_ENROLLMENT_RE.test(aRoll)) {
          return res.status(400).json({
            error: `A valid 6-digit BHU Enrollment Number (numbers only) is compulsory for accompanist "${aName}".`,
          });
        }
        parsedAccompanists.push({ name: aName, enrollmentNo: aRoll, role: aRole });
      }

      if (parsedAccompanists.length > 0 && event.maxAccompanists <= 0) {
        return res.status(400).json({ error: `${event.title} does not allow accompanists.` });
      }
      if (parsedAccompanists.length > event.maxAccompanists) {
        return res.status(400).json({
          error: `${event.title} allows a maximum of ${event.maxAccompanists} accompanist${
            event.maxAccompanists === 1 ? '' : 's'
          }.`,
        });
      }

      accompaniment = parsedAccompanists
        .map((a) => {
          const details = [a.enrollmentNo, a.role].filter(Boolean).join(' · ');
          return details ? `${a.name} (${details})` : a.name;
        })
        .join('; ')
        .slice(0, 1000);
    } else if (accompaniment && event.maxAccompanists <= 0) {
      return res.status(400).json({ error: `${event.title} does not allow accompanists.` });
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

    let registrationCode = `AAK27-${event.code}-${randomCodeSuffix()}`;
    const isFaceOfFest = event.slug === 'face-of-the-fest';

    let instagramId = rawInstagramInput ? `@${rawInstagramInput.replace(/^@+/, '')}` : '';
    let photoStoragePath = '';
    let driveFileId = '';
    let driveFileUrl = '';

    if (isFaceOfFest) {
      const handle = rawInstagramInput.replace(/^@+/, '');
      if (!/^[a-zA-Z0-9._]{1,30}$/.test(handle)) {
        return res.status(400).json({
          error: 'Please enter a valid Instagram ID / username (letters, numbers, dots, or underscores).',
        });
      }
      instagramId = `@${handle}`;

      const storageBucket = supabaseAdmin.storage?.from('face-of-the-fest');
      const incomingPath = cleanText(body.photoStoragePath, 240);
      const incomingProof = typeof body.photoProofToken === 'string' ? body.photoProofToken : '';

      let photoBuffer: Buffer;
      let detected: ReturnType<typeof detectImageType>;
      let photoFilename: string;
      let uploadedDirectly = false;

      if (incomingPath && incomingProof) {
        const proof = verifyPhotoUploadProof(incomingProof);
        if (
          !proof ||
          proof.path !== incomingPath ||
          proof.email !== email ||
          proof.enroll !== enrollmentNo
        ) {
          return res.status(400).json({
            error: 'Photo upload verification expired or mismatched. Please re-select your photo and try again.',
          });
        }
        registrationCode = proof.code;

        if (!storageBucket?.download) {
          return res.status(503).json({ error: 'Photo storage service unavailable.' });
        }
        const { data: blob, error: dlErr } = await storageBucket.download(incomingPath);
        if (dlErr || !blob) {
          return res.status(400).json({
            error: 'Uploaded photo was not found in storage. Please re-select your photo and submit again.',
          });
        }
        photoBuffer = Buffer.from(await blob.arrayBuffer());
        if (photoBuffer.length < 12 || photoBuffer.length > 52_428_800) {
          await storageBucket.remove?.([incomingPath]).catch(() => undefined);
          return res.status(400).json({ error: 'Uploaded photo must be between 12 bytes and 50 MB.' });
        }
        detected = detectImageType(photoBuffer);
        if (!detected) {
          await storageBucket.remove?.([incomingPath]).catch(() => undefined);
          return res.status(400).json({ error: 'Only JPG, PNG, or WebP photo files are accepted.' });
        }
        photoStoragePath = incomingPath;
        uploadedDirectly = true;
        photoFilename = buildParticipantPhotoFilename(
          fullName,
          enrollmentNo,
          registrationCode,
          detected.ext
        );
      } else {
        const photoInput = body.photo as { dataUrl?: unknown; base64?: unknown } | undefined;
        const rawBase64 =
          typeof photoInput?.dataUrl === 'string'
            ? photoInput.dataUrl
            : typeof photoInput?.base64 === 'string'
            ? photoInput.base64
            : '';
        const strippedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
        if (!strippedBase64) {
          return res.status(400).json({
            error: 'Please upload your photo (JPG, PNG, or WebP) for Face of the Fest.',
          });
        }

        photoBuffer = Buffer.from(strippedBase64, 'base64');
        if (photoBuffer.length < 12 || photoBuffer.length > 3_200_000) {
          return res.status(400).json({
            error: 'Direct inline photo payload exceeds 3 MB; please use the standard form upload.',
          });
        }

        detected = detectImageType(photoBuffer);
        if (!detected) {
          return res.status(400).json({
            error: 'Only JPG, PNG, or WebP photo files are accepted.',
          });
        }

        photoFilename = buildParticipantPhotoFilename(
          fullName,
          enrollmentNo,
          registrationCode,
          detected.ext
        );
        const targetPath = `registrations/${photoFilename}`;

        if (storageBucket) {
          const { error: uploadErr } = await storageBucket.upload(targetPath, photoBuffer, {
            contentType: detected.mimeType,
            upsert: false,
          });
          if (!uploadErr) {
            photoStoragePath = targetPath;
          }
        }
      }

      if (isGoogleDriveConfigured()) {
        try {
          let signedDownloadUrl: string | undefined;
          if (photoStoragePath && storageBucket?.createSignedUrl) {
            const { data: dlSigned } = await storageBucket.createSignedUrl(photoStoragePath, 300);
            signedDownloadUrl = dlSigned?.signedUrl;
          }
          const driveRes = await uploadPhotoToGoogleDrive({
            buffer: photoBuffer,
            mimeType: detected.mimeType,
            filename: photoFilename,
            signedDownloadUrl,
            participant: {
              fullName,
              enrollmentNo,
              email,
              instagramId,
              registrationCode,
            },
          });
          if (driveRes) {
            driveFileId = driveRes.fileId;
            driveFileUrl = driveRes.webViewLink;
            // Remove temporary Supabase Storage hop immediately once Google Drive confirms save
            if (photoStoragePath && storageBucket?.remove) {
              await storageBucket.remove([photoStoragePath]).catch(() => undefined);
              photoStoragePath = '';
            }
          }
        } catch (err) {
          if (photoStoragePath && !uploadedDirectly && storageBucket?.remove) {
            await storageBucket.remove([photoStoragePath]).catch(() => undefined);
          }
          const msg = err instanceof Error ? err.message : 'Google Drive upload failed.';
          return res.status(502).json({
            error: `Unable to save photo to Google Drive (${msg}). Please try again.`,
          });
        }
      }

      if (!photoStoragePath && !driveFileId) {
        return res.status(503).json({
          error:
            'Photo upload storage is not ready yet. Run the latest Supabase migration or configure Google Drive upload settings.',
        });
      }
    }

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
        instagram_id: instagramId,
        photo_storage_path: photoStoragePath,
        drive_file_id: driveFileId,
        drive_file_url: driveFileUrl,
      })
      .select('*')
      .single();

    if (insertErr) {
      if (photoStoragePath && supabaseAdmin.storage?.from('face-of-the-fest')?.remove) {
        await supabaseAdmin.storage
          .from('face-of-the-fest')
          .remove([photoStoragePath])
          .catch(() => undefined);
      }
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
        instagramId: saved.instagram_id || '',
        hasPhoto: Boolean(saved.photo_storage_path || saved.drive_file_id),
        driveFileUrl: saved.drive_file_url || '',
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
      return res.json({ leadership: [], advisors: [], students: [], web: [], core: [] });
    }
    const { data, error } = await supabasePublic
      .from('team_members_public')
      .select('id, group_type, name, role, dept, image, email, phone, instagram, linkedin, sort_order')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      return res.status(500).json({ error: 'Unable to load organizing committee.' });
    }
    const serialized = ((data || []) as TeamRow[]).map((row) => serializePublicTeamMember(row));
    return res.json({
      leadership: serialized.filter((m) => m.groupType === 'leadership'),
      advisors: serialized.filter((m) => m.groupType === 'advisors'),
      students: serialized.filter((m) => m.groupType === 'students'),
      web: serialized.filter((m) => m.groupType === 'web'),
      core: serialized.filter((m) => m.groupType === 'core'),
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

  app.get('/api/push/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      configured: isPushConfigured(),
      publicKey: getVapidPublicKey(),
    });
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const ip = extractClientIp(req);
    const allowed = await enforceDbRateLimits(req, res, [
      { key: `push:ip:${ip}`, max: 40, windowSeconds: 3600 },
      { key: 'push:global', max: 600, windowSeconds: 900 },
    ]);
    if (!allowed) return;

    const body = req.body as Record<string, unknown>;
    const sub = (body.subscription && typeof body.subscription === 'object'
      ? body.subscription
      : {}) as Record<string, unknown>;
    const keys = (sub.keys && typeof sub.keys === 'object' ? sub.keys : {}) as Record<string, unknown>;
    const endpoint = typeof sub.endpoint === 'string' ? sub.endpoint.trim().slice(0, 1000) : '';
    const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim().slice(0, 300) : '';
    const auth = typeof keys.auth === 'string' ? keys.auth.trim().slice(0, 160) : '';

    let validUrl = false;
    try {
      const parsed = new URL(endpoint);
      validUrl =
        parsed.protocol === 'https:' ||
        (!isProductionEnv() &&
          parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));
    } catch {
      validUrl = false;
    }

    if (!validUrl || p256dh.length < 16 || auth.length < 8) {
      return res.status(400).json({ error: 'Invalid browser push subscription details.' });
    }

    const savedEventSlugs = normalizeSlugList(body.savedEventSlugs);
    const notifyAnnouncements = body.notifyAnnouncements !== false;
    const notifySavedEvents = body.notifySavedEvents !== false;
    const userAgent = cleanText(req.headers['user-agent'], 220);

    const { error } = await supabaseAdmin.from('push_subscriptions').upsert(
      {
        endpoint,
        p256dh,
        auth,
        saved_event_slugs: savedEventSlugs,
        notify_announcements: notifyAnnouncements,
        notify_saved_events: notifySavedEvents,
        user_agent: userAgent,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      return res.status(500).json({ error: 'Unable to save push subscription.' });
    }

    return res.json({
      ok: true,
      savedCount: savedEventSlugs.length,
      notifyAnnouncements,
      notifySavedEvents,
    });
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const ip = extractClientIp(req);
    const allowed = await enforceDbRateLimits(req, res, [
      { key: `push:ip:${ip}`, max: 40, windowSeconds: 3600 },
    ]);
    if (!allowed) return;

    const body = req.body as Record<string, unknown>;
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim().slice(0, 1000) : '';
    if (!endpoint) {
      return res.status(400).json({ error: 'Subscription endpoint is required.' });
    }

    const { error } = await supabaseAdmin
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', endpoint);

    if (error) {
      return res.status(500).json({ error: 'Unable to remove push subscription.' });
    }

    return res.json({ ok: true });
  });

  app.post('/api/gallery/upload-init', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const turnstileErr = getTurnstileConfigError();
    if (turnstileErr) return res.status(503).json({ error: turnstileErr });
    if (!getSessionSecret()) {
      return res.status(503).json({ error: 'Server session secret is not configured.' });
    }
    if (!isGoogleDriveConfigured()) {
      return res.status(503).json({
        error: 'Gallery Google Drive upload is not configured on the server yet.',
      });
    }

    const body = req.body as Record<string, unknown>;
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    const human = await verifyTurnstileToken(turnstileToken, ip);
    if (!human.success) {
      return res.status(400).json({ error: human.error || 'Human verification failed.' });
    }

    const allowed = await enforceDbRateLimits(req, res, [
      { key: `gallery:ip:${ip}`, max: 30, windowSeconds: 3600 },
      { key: 'gallery:global', max: 300, windowSeconds: 900 },
    ]);
    if (!allowed) return;

    const rawFiles = Array.isArray(body.files)
      ? body.files
      : [{ mimeType: body.mimeType, fileSize: body.fileSize }];

    if (rawFiles.length === 0) {
      return res.status(400).json({ error: 'Please select at least one image to upload.' });
    }

    const requestedFiles: Array<{ mimeType: string; fileSize: number }> = [];
    for (const item of rawFiles) {
      const entry = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const mimeType = cleanText(entry.mimeType, 40).toLowerCase();
      const fileSize = Number(entry.fileSize);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        return res.status(400).json({ error: 'Only JPG, PNG, or WebP images are allowed.' });
      }
      if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5_242_880) {
        return res.status(400).json({ error: 'Compressed gallery image must be under 5 MB.' });
      }
      requestedFiles.push({ mimeType, fileSize });
    }

    const storageBucket = supabaseAdmin.storage?.from('face-of-the-fest');
    const uploads: Array<{
      directUploadAvailable: boolean;
      storagePath?: string;
      signedToken?: string;
      proofToken: string;
    }> = [];

    for (let idx = 0; idx < requestedFiles.length; idx++) {
      const { mimeType } = requestedFiles[idx];
      if (storageBucket?.createSignedUploadUrl) {
        const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
        const storagePath = `gallery-temp/GAL-${Date.now()}-${idx}-${randomCodeSuffix()}.${ext}`;
        const { data: signed, error: signErr } = await storageBucket.createSignedUploadUrl(storagePath);
        if (!signErr && signed?.token) {
          uploads.push({
            directUploadAvailable: true,
            storagePath,
            signedToken: signed.token,
            proofToken: signGalleryUploadProof({ storagePath, ip }),
          });
          continue;
        }
      }
      uploads.push({
        directUploadAvailable: false,
        proofToken: signGalleryUploadProof({ storagePath: '', ip }),
      });
    }

    return res.json({
      ...uploads[0],
      uploads,
    });
  });

  app.post('/api/gallery/upload', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const turnstileErr = getTurnstileConfigError();
    if (turnstileErr) return res.status(503).json({ error: turnstileErr });
    if (!isGoogleDriveConfigured()) {
      return res.status(503).json({
        error: 'Gallery Google Drive upload is not configured on the server yet.',
      });
    }

    const body = req.body as Record<string, unknown>;
    const uploaderName = cleanText(body.uploaderName, 60);
    const caption = cleanText(body.caption, 200);
    const incomingPath = cleanText(body.photoStoragePath, 240);
    const incomingProof = typeof body.photoProofToken === 'string' ? body.photoProofToken : '';
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    if (uploaderName.length < 2) {
      return res.status(400).json({ error: 'Your name is required (at least 2 characters).' });
    }

    if (incomingProof) {
      const proof = verifyGalleryUploadProof(incomingProof);
      if (!proof || proof.ip !== ip || proof.path !== incomingPath) {
        return res.status(400).json({
          error: 'Upload verification expired or invalid. Please complete the human check again.',
        });
      }
      const saveAllowed = await enforceDbRateLimits(req, res, [
        { key: `gallery:save:ip:${ip}`, max: 200, windowSeconds: 3600 },
        { key: 'gallery:save:global', max: 2000, windowSeconds: 900 },
      ]);
      if (!saveAllowed) return;
    } else {
      const human = await verifyTurnstileToken(turnstileToken, ip);
      if (!human.success) {
        return res.status(400).json({ error: human.error || 'Human verification failed.' });
      }
      const allowed = await enforceDbRateLimits(req, res, [
        { key: `gallery:ip:${ip}`, max: 30, windowSeconds: 3600 },
        { key: 'gallery:global', max: 300, windowSeconds: 900 },
      ]);
      if (!allowed) return;
    }

    const storageBucket = supabaseAdmin.storage?.from('face-of-the-fest');
    let photoBuffer: Buffer;

    try {
      if (incomingPath) {
        if (!incomingPath.startsWith('gallery-temp/') || !storageBucket?.download) {
          return res.status(400).json({ error: 'Invalid temporary gallery upload reference.' });
        }
        const { data: blob, error: dlErr } = await storageBucket.download(incomingPath);
        if (dlErr || !blob) {
          return res.status(400).json({
            error: 'Uploaded image was not found in temporary storage. Please try again.',
          });
        }
        photoBuffer = Buffer.from(await blob.arrayBuffer());
        if (photoBuffer.length < 12 || photoBuffer.length > 5_242_880) {
          return res.status(400).json({ error: 'Compressed gallery image must be between 12 bytes and 5 MB.' });
        }
      } else {
        const photoInput = body.photo as { dataUrl?: unknown; base64?: unknown } | undefined;
        const rawBase64 =
          typeof photoInput?.dataUrl === 'string'
            ? photoInput.dataUrl
            : typeof photoInput?.base64 === 'string'
            ? photoInput.base64
            : '';
        const stripped = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
        if (!stripped) {
          return res.status(400).json({ error: 'Please choose an image (JPG, PNG, or WebP) to upload.' });
        }
        photoBuffer = Buffer.from(stripped, 'base64');
        if (photoBuffer.length < 12 || photoBuffer.length > 3_200_000) {
          return res.status(400).json({
            error: 'Direct inline image exceeds 3 MB; please upload via the website button.',
          });
        }
      }

      const detected = detectImageType(photoBuffer);
      if (!detected) {
        return res.status(400).json({ error: 'Only valid JPG, PNG, or WebP image files are accepted.' });
      }

      let signedDownloadUrl: string | undefined;
      if (incomingPath && storageBucket?.createSignedUrl) {
        const { data: dlSigned } = await storageBucket.createSignedUrl(incomingPath, 300);
        signedDownloadUrl = dlSigned?.signedUrl;
      }

      const fileName = buildGalleryPhotoFilename(uploaderName, detected.ext);
      const driveRes = await uploadPhotoToGoogleDrive({
        buffer: photoBuffer,
        mimeType: detected.mimeType,
        filename: fileName,
        folderId: getGalleryFolderId(),
        signedDownloadUrl,
        description: `AAKANKSHA 2027 Public Gallery Upload | By: ${uploaderName}${caption ? ` | Caption: ${caption}` : ''}`,
      });

      if (!driveRes) {
        return res.status(503).json({ error: 'Google Drive upload did not complete.' });
      }

      return res.status(201).json({
        ok: true,
        fileName,
        driveFileUrl: driveRes.webViewLink,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save photo to Google Drive.';
      return res.status(502).json({ error: `Gallery upload failed: ${msg}` });
    } finally {
      if (incomingPath && storageBucket?.remove) {
        await storageBucket.remove([incomingPath]).catch(() => undefined);
      }
    }
  });

  app.post('/api/contact', async (req: Request, res: Response) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const turnstileErr = getTurnstileConfigError();
    if (turnstileErr) return res.status(503).json({ error: turnstileErr });

    const body = req.body as Record<string, unknown>;
    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 120).toLowerCase();
    const subject = cleanText(body.subject, 140);
    const message = cleanText(body.message, 1500);
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    const human = await verifyTurnstileToken(turnstileToken, ip);
    if (!human.success) {
      return res.status(400).json({ error: human.error || 'Verification check failed.' });
    }

    const allowed = await enforceDbRateLimits(req, res, [
      { key: `contact:email:${email || 'none'}`, max: 5, windowSeconds: 900 },
      { key: `contact:ip:${ip}`, max: 60, windowSeconds: 900 },
    ]);
    if (!allowed) return;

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
    const missingConfig = getRequiredAuthConfigErrors();
    let hasSuperadmin = false;
    if (supabaseAdmin) {
      const { count } = await supabaseAdmin
        .from('organizers')
        .select('user_id', { count: 'exact', head: true })
        .eq('role', 'superadmin')
        .eq('disabled', false);
      hasSuperadmin = (count ?? 0) > 0;
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      configured: missingConfig.length === 0,
      missingConfig,
      hasSuperadmin,
      turnstileSiteKey: getTurnstileSiteKey(),
    });
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const missingConfig = getRequiredAuthConfigErrors();
    if (missingConfig.length > 0 || !supabaseAdmin || !supabasePublic) {
      return res.status(503).json({
        error: `Organizer sign-in is disabled until required settings are configured: ${missingConfig.join(', ')}.`,
      });
    }

    const body = req.body as Record<string, unknown>;
    const email = cleanText(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    if (!EMAIL_RE.test(email) || !password) {
      return res.status(400).json({ error: 'Please enter your organizer email and password.' });
    }

    const human = await verifyTurnstileToken(turnstileToken, ip);
    if (!human.success) {
      return res.status(400).json({ error: human.error || 'Verification check failed.' });
    }

    const allowed = await enforceDbRateLimits(req, res, [
      { key: `login:email:${email}`, max: 10, windowSeconds: 900 },
      { key: `login:ip:${ip}`, max: 60, windowSeconds: 900 },
    ]);
    if (!allowed) return;

    const { data: authData, error: authErr } = await supabasePublic.auth.signInWithPassword({
      email,
      password,
    });
    if (authErr || !authData.user) {
      return res.status(401).json({ error: 'Invalid organizer email or password.' });
    }

    const { data: orgData, error: orgErr } = await supabaseAdmin
      .from('organizers')
      .select('*')
      .eq('user_id', authData.user.id)
      .maybeSingle();

    const org = orgData as OrganizerRow | null;
    if (orgErr || !org) {
      return res.status(403).json({ error: 'This account does not have organizer permissions.' });
    }
    if (org.disabled) {
      return res.status(403).json({ error: 'This organizer account has been disabled.' });
    }

    const token = signOrganizerToken({
      userId: org.user_id,
      email: org.email,
      role: org.role,
      tokenVersion: org.token_version,
    });

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: {
        userId: org.user_id,
        email: org.email,
        fullName: org.full_name,
        role: org.role,
        tokenVersion: org.token_version,
        permissions: normalizeOrganizerPermissions(org.permissions, org.role),
      },
      action: 'organizer.login',
      targetType: 'organizer',
      targetId: org.user_id,
    });

    return res.json({
      token,
      user: serializeOrganizer(org),
    });
  });

  app.post('/api/admin/accept-invite', async (req: Request, res: Response) => {
    const missingConfig = getRequiredAuthConfigErrors();
    if (missingConfig.length > 0 || !supabaseAdmin) {
      return res.status(503).json({
        error: `Organizer setup is unavailable until required settings are configured: ${missingConfig.join(', ')}.`,
      });
    }

    const body = req.body as Record<string, unknown>;
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';
    const ip = extractClientIp(req);

    if (!accessToken || password.length < 10 || password.length > 128) {
      return res.status(400).json({
        error: 'Valid invite session and a password of at least 10 characters are required.',
      });
    }

    const human = await verifyTurnstileToken(turnstileToken, ip);
    if (!human.success) {
      return res.status(400).json({ error: human.error || 'Verification check failed.' });
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(accessToken);
    if (userErr || !userData.user) {
      return res.status(401).json({ error: 'Invite link is invalid or expired.' });
    }

    const { data: orgData } = await supabaseAdmin
      .from('organizers')
      .select('*')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    const org = orgData as OrganizerRow | null;
    if (!org || org.disabled) {
      return res.status(403).json({ error: 'Organizer invite is not active.' });
    }

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(org.user_id, {
      password,
      email_confirm: true,
    });
    if (updErr) {
      return res.status(500).json({ error: 'Unable to set password for this account.' });
    }

    await supabaseAdmin
      .from('organizers')
      .update({
        token_version: org.token_version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', org.user_id);

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: {
        userId: org.user_id,
        email: org.email,
        fullName: org.full_name,
        role: org.role,
        tokenVersion: org.token_version + 1,
        permissions: normalizeOrganizerPermissions(org.permissions, org.role),
      },
      action: 'organizer.accepted_invite',
      targetType: 'organizer',
      targetId: org.user_id,
    });

    return res.json({
      ok: true,
      email: org.email,
      message: 'Password set successfully. Please sign in with your email and new password.',
    });
  });

  app.get('/api/admin/me', requireAdmin, async (_req, res) => {
    const actor = getActor(res);
    return res.json({ user: actor });
  });

  app.post('/api/admin/account/change-password', requireAdmin, async (req, res) => {
    if (!supabaseAdmin || !supabasePublic) return missingSecretResponse(res);

    const actor = getActor(res);
    const body = req.body as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!currentPassword || newPassword.length < 10 || newPassword.length > 128) {
      return res.status(400).json({
        error: 'Provide your current password and a new password (10–128 characters).',
      });
    }

    const { error: checkErr } = await supabasePublic.auth.signInWithPassword({
      email: actor.email,
      password: currentPassword,
    });
    if (checkErr) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(actor.userId, {
      password: newPassword,
    });
    if (updErr) {
      return res.status(500).json({ error: 'Unable to update password.' });
    }

    const nextVersion = actor.tokenVersion + 1;
    await supabaseAdmin
      .from('organizers')
      .update({ token_version: nextVersion, updated_at: new Date().toISOString() })
      .eq('user_id', actor.userId);
    await supabaseAdmin.auth.admin.signOut(actor.userId);

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: { ...actor, tokenVersion: nextVersion },
      action: 'organizer.password_changed',
      targetType: 'organizer',
      targetId: actor.userId,
    });

    return res.json({
      ok: true,
      signedOut: true,
      message: 'Password updated and active sessions ended. Please sign in again.',
    });
  });

  // ===================== ADMIN OVERVIEW & REGISTRATIONS =====================

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    const canViewRegs = hasOrganizerPermission(actor, 'canViewRegistrations');

    try {
      const [regsRes, eventsRes, contactsRes, annRes] = await Promise.all([
        canViewRegs
          ? supabaseAdmin.from('registrations').select('category, department, attendance, score')
          : Promise.resolve({ data: [] }),
        supabaseAdmin.from('events').select('category, registration_open'),
        hasOrganizerPermission(actor, 'canManageInbox')
          ? supabaseAdmin.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'Unread')
          : Promise.resolve({ count: 0 }),
        hasOrganizerPermission(actor, 'canManageAnnouncements')
          ? supabaseAdmin.from('announcements').select('id', { count: 'exact', head: true }).eq('published', true)
          : Promise.resolve({ count: 0 }),
      ]);

      const regs = ((regsRes.data || []) as {
        category: string;
        department: string;
        attendance: string;
        score: string;
      }[]).filter((r) => isOrganizerCategoryAllowed(actor, r.category));
      const events = ((eventsRes.data || []) as { category: string; registration_open: boolean }[]).filter(
        (e) => isOrganizerCategoryAllowed(actor, e.category)
      );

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
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canViewRegistrations', 'You do not have permission to view participant registrations.')) {
      return;
    }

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
      const serializedRegs = allRegs
        .filter((r) => isOrganizerCategoryAllowed(actor, r.category))
        .map(serializeRegistration);
      const bySlug = new Map<string, ReturnType<typeof serializeRegistration>[]>();

      for (const row of serializedRegs) {
        const list = bySlug.get(row.eventSlug) || [];
        list.push(row);
        bySlug.set(row.eventSlug, list);
      }

      const events = sortEventsByDate(
        ((eventsRes.data || []) as EventRow[])
          .filter((evRow) => isOrganizerCategoryAllowed(actor, evRow.category))
          .map((evRow) => {
            const users = bySlug.get(evRow.slug) || [];
            return {
              ...serializeEvent(evRow, users.length),
              users,
            };
          })
      );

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
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canViewRegistrations', 'You do not have permission to view participant registrations.')) {
      return;
    }

    const eventSlug = cleanText(req.query.eventSlug, 64);
    const category = cleanText(req.query.category, 40);
    const search = cleanText(req.query.search, 80);

    if (category && category !== 'all' && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category selected.' });
    }
    if (category && category !== 'all' && !isOrganizerCategoryAllowed(actor, category)) {
      return res.status(403).json({ error: `Your account does not have access to ${category} registrations.` });
    }

    try {
      const rows = (await queryRegistrations(supabaseAdmin, { eventSlug, category, search })).filter(
        (r) => isOrganizerCategoryAllowed(actor, r.category)
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ registrations: rows.map(serializeRegistration) });
    } catch {
      return res.status(500).json({ error: 'Unable to fetch registrations.' });
    }
  });

  app.get('/api/admin/registrations/:id/photo', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (
      !requireOrganizerPermission(
        res,
        actor,
        'canViewRegistrations',
        'You do not have permission to download participant photos.'
      )
    ) {
      return;
    }

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid registration ID.' });
    }

    const { data, error } = await supabaseAdmin
      .from('registrations')
      .select(
        'id, registration_code, category, full_name, enrollment_no, photo_storage_path, drive_file_id, drive_file_url'
      )
      .eq('id', id)
      .maybeSingle();

    if (error || !data) {
      return res.status(404).json({ error: 'Registration not found.' });
    }

    const row = data as {
      id: number;
      registration_code: string;
      category: string;
      full_name: string;
      enrollment_no: string;
      photo_storage_path?: string;
      drive_file_id?: string;
      drive_file_url?: string;
    };

    if (!isOrganizerCategoryAllowed(actor, row.category)) {
      return res.status(403).json({
        error: `Your account does not have access to ${row.category} entries.`,
      });
    }

    if (!row.photo_storage_path && !row.drive_file_id) {
      return res.status(404).json({ error: 'No uploaded photo found for this registration.' });
    }

    const pathExt = row.photo_storage_path?.split('.').pop()?.toLowerCase() || 'jpg';
    const fallbackFilename = buildParticipantPhotoFilename(
      row.full_name,
      row.enrollment_no,
      row.registration_code,
      pathExt
    );

    if (req.query.mode === 'url') {
      if (row.photo_storage_path && supabaseAdmin.storage?.from('face-of-the-fest')?.createSignedUrl) {
        const { data: signed, error: signErr } = await supabaseAdmin.storage
          .from('face-of-the-fest')
          .createSignedUrl(row.photo_storage_path, 120, { download: fallbackFilename });
        if (!signErr && signed?.signedUrl) {
          await writeAuditLog(supabaseAdmin, {
            req,
            actor,
            action: 'registration.download_photo',
            targetType: 'registration',
            targetId: String(row.id),
            details: {
              registrationCode: row.registration_code,
              filename: fallbackFilename,
              source: 'storage_signed_url',
            },
          });
          return res.json({
            source: 'storage',
            url: signed.signedUrl,
            filename: fallbackFilename,
          });
        }
      }

      if (row.drive_file_id) {
        return res.json({
          source: 'drive',
          directUrl: getGoogleDriveDirectDownloadUrl(row.drive_file_id),
          viewUrl: row.drive_file_url || '',
          filename: fallbackFilename,
        });
      }

      return res.status(404).json({ error: 'Photo download link unavailable.' });
    }

    let fileBuffer: Buffer | null = null;
    if (row.photo_storage_path && supabaseAdmin.storage?.from('face-of-the-fest')) {
      const { data: blob, error: dlErr } = await supabaseAdmin.storage
        .from('face-of-the-fest')
        .download(row.photo_storage_path);
      if (!dlErr && blob) {
        const arr = await blob.arrayBuffer();
        fileBuffer = Buffer.from(arr);
      }
    }

    if (!fileBuffer && row.drive_file_id) {
      fileBuffer = await downloadPhotoFromGoogleDrive(row.drive_file_id).catch(() => null);
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      return res.status(404).json({
        error: 'Photo file is unavailable in proxy storage.',
        ...(row.drive_file_id ? { directUrl: getGoogleDriveDirectDownloadUrl(row.drive_file_id) } : {}),
      });
    }

    // Prevent hitting Vercel's 4.5 MB serverless function response payload limit
    if (
      fileBuffer.length > 4_100_000 &&
      (process.env.VERCEL === '1' || process.env.VERCEL === 'true')
    ) {
      if (row.photo_storage_path && supabaseAdmin.storage?.from('face-of-the-fest')?.createSignedUrl) {
        const { data: signed } = await supabaseAdmin.storage
          .from('face-of-the-fest')
          .createSignedUrl(row.photo_storage_path, 120, { download: fallbackFilename });
        if (signed?.signedUrl) {
          return res.redirect(302, signed.signedUrl);
        }
      }
      if (row.drive_file_id) {
        return res.status(413).json({
          error: 'Original photo exceeds 4 MB proxy limit; open direct Google Drive download.',
          directUrl: getGoogleDriveDirectDownloadUrl(row.drive_file_id),
        });
      }
    }

    const detected = detectImageType(fileBuffer) || { mimeType: 'image/jpeg', ext: 'jpg' };
    const downloadFilename = buildParticipantPhotoFilename(
      row.full_name,
      row.enrollment_no,
      row.registration_code,
      detected.ext
    );

    await writeAuditLog(supabaseAdmin, {
      req,
      actor,
      action: 'registration.download_photo',
      targetType: 'registration',
      targetId: String(row.id),
      details: { registrationCode: row.registration_code, filename: downloadFilename },
    });

    res.setHeader('Content-Type', detected.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(fileBuffer);
  });

  app.get('/api/admin/registrations.csv', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canExportCsv', 'You do not have permission to export registration CSV files.')) {
      return;
    }

    const eventSlug = cleanText(req.query.eventSlug, 64);
    const category = cleanText(req.query.category, 40);
    const search = cleanText(req.query.search, 80);
    const columnsParam = typeof req.query.columns === 'string' ? req.query.columns.trim() : '';

    if (category && category !== 'all' && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category selected for CSV export.' });
    }
    if (category && category !== 'all' && !isOrganizerCategoryAllowed(actor, category)) {
      return res.status(403).json({ error: `Your account does not have export access to ${category}.` });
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
      const [eventsRes, rawRows] = await Promise.all([
        supabaseAdmin.from('events').select('slug, code'),
        queryRegistrations(supabaseAdmin, { eventSlug, category, search }),
      ]);
      const rows = rawRows.filter((r) => isOrganizerCategoryAllowed(actor, r.category));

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

      await writeAuditLog(supabaseAdmin, {
        req,
        actor: getActor(res),
        action: 'registration.export_csv',
        targetType: 'registrations',
        targetId: scopePart,
        details: { eventSlug: eventSlug || 'all', category: category || 'all', rowCount: rows.length },
      });

      return res.send(csvContent);
    } catch {
      return res.status(500).json({ error: 'Unable to export CSV.' });
    }
  });

  app.patch('/api/admin/registrations/:id', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canEditAttendanceScore', 'You do not have permission to update attendance or scores.')) {
      return;
    }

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
    if (!isOrganizerCategoryAllowed(actor, existing.category)) {
      return res.status(403).json({
        error: `Your account is not permitted to modify ${existing.category} registrations.`,
      });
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'registration.update',
      targetType: 'registration',
      targetId: String(id),
      details: {
        registrationCode: existing.registration_code,
        attendance: nextAttendance,
        score: nextScore,
      },
    });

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
      .select('id, registration_code, event_slug');

    if (error) return res.status(500).json({ error: 'Could not delete registration.' });
    if (!data || data.length === 0) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }

    const deleted = data[0] as { id: number; registration_code?: string; event_slug?: string };
    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'registration.delete',
      targetType: 'registration',
      targetId: String(id),
      details: {
        registrationCode: deleted.registration_code || '',
        eventSlug: deleted.event_slug || '',
      },
    });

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
    const minTeamSizeRaw =
      body.minTeamSize !== undefined
        ? Number(body.minTeamSize)
        : participationType === 'Group'
        ? 2
        : 1;
    const maxTeamSizeRaw =
      body.maxTeamSize !== undefined ? Number(body.maxTeamSize) : minTeamSizeRaw;
    const maxAccompanistsRaw =
      body.maxAccompanists !== undefined ? Number(body.maxAccompanists) : 0;

    if (!Number.isInteger(minTeamSizeRaw) || minTeamSizeRaw < 1 || minTeamSizeRaw > 30) {
      return res.status(400).json({ error: 'Minimum team size must be an integer between 1 and 30.' });
    }
    if (!Number.isInteger(maxTeamSizeRaw) || maxTeamSizeRaw < minTeamSizeRaw || maxTeamSizeRaw > 30) {
      return res.status(400).json({
        error: 'Maximum team size must be an integer between minimum team size and 30.',
      });
    }
    if (!Number.isInteger(maxAccompanistsRaw) || maxAccompanistsRaw < 0 || maxAccompanistsRaw > 15) {
      return res.status(400).json({ error: 'Max accompanists must be an integer between 0 and 15.' });
    }

    const minTeamSize = participationType === 'Solo' ? 1 : Math.max(2, minTeamSizeRaw);
    const maxTeamSize = participationType === 'Solo' ? 1 : Math.max(minTeamSize, maxTeamSizeRaw);
    const maxAccompanists = maxAccompanistsRaw;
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'event.create',
      targetType: 'event',
      targetId: slug,
      details: { title, category, registrationOpen: body.registrationOpen === true },
    });

    return res.status(201).json({ event: serializeEvent(created as EventRow, 0) });
  });

  app.patch('/api/admin/events/:slug', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canToggleEvents', 'You do not have permission to modify event gates or details.')) {
      return;
    }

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
    if (!isOrganizerCategoryAllowed(actor, existing.category)) {
      return res.status(403).json({
        error: `Your account is not permitted to modify ${existing.category} events.`,
      });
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
    const image =
      body.image !== undefined ? cleanText(body.image, 200) || existing.image : existing.image;
    const registrationOpen =
      typeof body.registrationOpen === 'boolean'
        ? body.registrationOpen
        : existing.registration_open;
    const allottedMinutes =
      body.allottedMinutes === null || body.allottedMinutes === ''
        ? null
        : body.allottedMinutes !== undefined
        ? Math.max(1, Number(body.allottedMinutes) || 1)
        : existing.allotted_minutes;
    const parsedRules = Array.isArray(body.rules)
      ? body.rules.map((r) => cleanText(r, 300)).filter(Boolean)
      : null;

    let participationType: 'Solo' | 'Group' =
      existing.participation_type === 'Group' ? 'Group' : 'Solo';
    if (body.participationType !== undefined) {
      if (body.participationType !== 'Solo' && body.participationType !== 'Group') {
        return res.status(400).json({ error: 'Participation type must be Solo or Group.' });
      }
      participationType = body.participationType;
    }

    let minTeamSize = existing.min_team_size || 1;
    let maxTeamSize = existing.max_team_size || minTeamSize;
    if (participationType === 'Solo') {
      minTeamSize = 1;
      maxTeamSize = 1;
    } else {
      const requestedMin =
        body.minTeamSize !== undefined
          ? Number(body.minTeamSize)
          : existing.participation_type === 'Group'
          ? existing.min_team_size
          : 2;
      const requestedMax =
        body.maxTeamSize !== undefined
          ? Number(body.maxTeamSize)
          : Math.max(requestedMin, existing.max_team_size || requestedMin);

      if (!Number.isInteger(requestedMin) || requestedMin < 2 || requestedMin > 30) {
        return res
          .status(400)
          .json({ error: 'Group minimum participants must be an integer between 2 and 30.' });
      }
      if (!Number.isInteger(requestedMax) || requestedMax < requestedMin || requestedMax > 30) {
        return res.status(400).json({
          error: 'Group maximum participants must be an integer between minimum size and 30.',
        });
      }
      minTeamSize = requestedMin;
      maxTeamSize = requestedMax;
    }

    let maxAccompanists = existing.max_accompanists ?? 0;
    if (body.maxAccompanists !== undefined) {
      const requestedAccomp = Number(body.maxAccompanists);
      if (!Number.isInteger(requestedAccomp) || requestedAccomp < 0 || requestedAccomp > 15) {
        return res
          .status(400)
          .json({ error: 'Max accompanists must be an integer between 0 and 15.' });
      }
      maxAccompanists = requestedAccomp;
    }

    if (!title || !scheduleDate || !venue) {
      return res.status(400).json({ error: 'Title, schedule date, and venue cannot be empty.' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('events')
      .update({
        title,
        participation_type: participationType,
        min_team_size: minTeamSize,
        max_team_size: maxTeamSize,
        max_accompanists: maxAccompanists,
        image,
        schedule_date: scheduleDate,
        schedule_time: scheduleTime,
        phase,
        venue,
        short_description: shortDescription,
        registration_open: registrationOpen,
        allotted_minutes: allottedMinutes,
        rules: parsedRules && parsedRules.length > 0 ? parsedRules : existing.rules,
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'event.update',
      targetType: 'event',
      targetId: slug,
      details: {
        title,
        participationType,
        minTeamSize,
        maxTeamSize,
        maxAccompanists,
        registrationOpen,
      },
    });

    const openedNow = !existing.registration_open && registrationOpen;
    const scheduleChanged =
      existing.schedule_date !== scheduleDate ||
      existing.schedule_time !== scheduleTime ||
      existing.venue !== venue;

    if ((openedNow || scheduleChanged) && isPushConfigured()) {
      await dispatchSavedEventPush(supabaseAdmin, slug, {
        title: openedNow ? `Registrations Open: ${title}` : `Event Update: ${title}`,
        body: openedNow
          ? `Registration is now open for ${title}! Tap to register.`
          : `${scheduleDate} · ${venue}`,
        url: `/register/${slug}`,
        tag: `event-${slug}`,
      }).catch(() => undefined);
    }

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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'event.delete',
      targetType: 'event',
      targetId: slug,
    });

    return res.json({ ok: true });
  });

  // ===================== ADMIN ANNOUNCEMENTS CMS =====================

  app.get('/api/admin/announcements', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canManageAnnouncements', 'You do not have permission to access announcements.')) {
      return;
    }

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
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canManageAnnouncements', 'You do not have permission to publish announcements.')) {
      return;
    }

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

    const createdRow = created as AnnouncementRow;
    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'announcement.create',
      targetType: 'announcement',
      targetId: String(createdRow.id),
      details: { title, tag, published },
    });

    const pushResult = createdRow.published
      ? await dispatchAnnouncementPush(supabaseAdmin, createdRow).catch(() => undefined)
      : undefined;

    return res.status(201).json({ announcement: serializeAnnouncement(createdRow), pushResult });
  });

  app.patch('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canManageAnnouncements', 'You do not have permission to update announcements.')) {
      return;
    }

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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'announcement.update',
      targetType: 'announcement',
      targetId: String(id),
      details: { title, tag, pinned, published },
    });

    const updatedRow = updated as AnnouncementRow;
    const newlyPublished = !existing.published && updatedRow.published;
    const contentChanged =
      updatedRow.published &&
      (existing.title !== updatedRow.title ||
        existing.summary !== updatedRow.summary ||
        existing.tag !== updatedRow.tag);
    if (newlyPublished || contentChanged) {
      await dispatchAnnouncementPush(supabaseAdmin, updatedRow).catch(() => undefined);
    }

    return res.json({ announcement: serializeAnnouncement(updatedRow) });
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'announcement.delete',
      targetType: 'announcement',
      targetId: String(id),
    });

    return res.json({ ok: true });
  });

  app.get('/api/admin/push/stats', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (
      !requireOrganizerPermission(
        res,
        actor,
        'canManageAnnouncements',
        'You do not have permission to view notification stats.'
      )
    ) {
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('push_subscriptions')
      .select('notify_announcements, notify_saved_events');

    if (error) {
      return res.status(500).json({ error: 'Unable to load notification stats.' });
    }

    const rows = (data || []) as { notify_announcements?: boolean; notify_saved_events?: boolean }[];
    return res.json({
      configured: isPushConfigured(),
      totalSubscribers: rows.length,
      announcementSubscribers: rows.filter((r) => r.notify_announcements !== false).length,
      savedEventSubscribers: rows.filter((r) => r.notify_saved_events !== false).length,
    });
  });

  app.post('/api/admin/push/send', requireAdmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (
      !requireOrganizerPermission(
        res,
        actor,
        'canManageAnnouncements',
        'You do not have permission to send push notifications.'
      )
    ) {
      return;
    }
    if (!isPushConfigured()) {
      return res.status(503).json({
        error: 'Push notifications are not configured on the server yet (set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY).',
      });
    }

    const body = req.body as Record<string, unknown>;
    const title = cleanText(body.title, 120);
    const message = cleanText(body.body, 300);
    const audience = body.audience === 'event' ? 'event' : 'all';
    const eventSlug = cleanText(body.eventSlug, 64).toLowerCase();
    const url =
      cleanText(body.url, 200) || (audience === 'event' && eventSlug ? `/register/${eventSlug}` : '/');

    if (title.length < 3 || message.length < 3) {
      return res.status(400).json({ error: 'Notification title and message must be at least 3 characters.' });
    }
    if (audience === 'event' && !eventSlug) {
      return res.status(400).json({ error: 'Select a target event when sending an event-specific alert.' });
    }

    let result;
    if (audience === 'event') {
      result = await dispatchSavedEventPush(supabaseAdmin, eventSlug, {
        title,
        body: message,
        url,
        tag: `event-${eventSlug}`,
      });
    } else {
      const { data, error } = await supabaseAdmin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth, saved_event_slugs, notify_announcements, notify_saved_events')
        .eq('notify_announcements', true);
      if (error) {
        return res.status(500).json({ error: 'Unable to query push subscribers.' });
      }
      result = await sendPushToSubscriptions(
        supabaseAdmin,
        (data || []) as PushSubscriptionRow[],
        { title, body: message, url, tag: `broadcast-${Date.now()}` }
      );
    }

    await writeAuditLog(supabaseAdmin, {
      req,
      actor,
      action: 'push.send',
      targetType: audience === 'event' ? 'event' : 'broadcast',
      targetId: audience === 'event' ? eventSlug : 'all',
      details: { title, audience, sent: result.sent, failed: result.failed, removed: result.removed },
    });

    return res.json({ ok: true, ...result });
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
    return res.json({
      members: ((data || []) as TeamRow[]).map((row) => serializeTeamMember(row, true)),
    });
  });

  app.put('/api/admin/team/reorder', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const body = req.body as Record<string, unknown>;
    const rawIds = body?.orderedIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 500) {
      return res.status(400).json({ error: 'orderedIds must be a non-empty array of member IDs.' });
    }

    const orderedIds: number[] = [];
    const seenIds = new Set<number>();
    for (const item of rawIds) {
      const id = Number(item);
      if (!Number.isInteger(id) || id <= 0 || seenIds.has(id)) {
        return res.status(400).json({ error: 'orderedIds must contain unique positive integer IDs.' });
      }
      seenIds.add(id);
      orderedIds.push(id);
    }

    let groupType: string | undefined;
    if (body?.groupType !== undefined) {
      const candidate = String(body.groupType);
      if (!VALID_TEAM_GROUPS.has(candidate)) {
        return res.status(400).json({ error: 'Invalid team groupType.' });
      }
      groupType = candidate;
    }

    const { data, error } = await supabaseAdmin
      .from('team_members')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) return res.status(500).json({ error: 'Unable to load team members.' });

    const allRows = (data || []) as TeamRow[];
    const byId = new Map<number, TeamRow>();
    for (const row of allRows) {
      byId.set(row.id, row);
    }

    for (const id of orderedIds) {
      const row = byId.get(id);
      if (!row) {
        return res.status(400).json({ error: `Team member ID ${id} was not found.` });
      }
      if (groupType && row.group_type !== groupType) {
        return res.status(400).json({ error: 'All reordered members must belong to the selected section.' });
      }
    }

    let finalRows: TeamRow[];
    if (groupType) {
      const groupOrder = ['leadership', 'advisors', 'students', 'web', 'core'] as const;
      const buckets = new Map<string, TeamRow[]>();
      for (const g of groupOrder) buckets.set(g, []);
      for (const row of allRows) {
        const list = buckets.get(row.group_type) || [];
        list.push(row);
        buckets.set(row.group_type, list);
      }
      const currentBucket = buckets.get(groupType) || [];
      buckets.set(groupType, [
        ...orderedIds.map((id) => byId.get(id)!),
        ...currentBucket.filter((row) => !seenIds.has(row.id)),
      ]);
      finalRows = groupOrder.flatMap((g) => buckets.get(g) || []);
    } else {
      finalRows = [
        ...orderedIds.map((id) => byId.get(id)!),
        ...allRows.filter((row) => !seenIds.has(row.id)),
      ];
    }

    const updates = finalRows
      .map((row, idx) => ({ row, nextOrder: idx + 1 }))
      .filter(({ row, nextOrder }) => row.sort_order !== nextOrder);

    for (const { row, nextOrder } of updates) {
      const { error: updateError } = await supabaseAdmin
        .from('team_members')
        .update({ sort_order: nextOrder })
        .eq('id', row.id);
      if (updateError) {
        return res.status(500).json({ error: 'Unable to persist team member order.' });
      }
    }

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'team.reorder',
      targetType: 'team_member',
      targetId: groupType || 'all',
      details: { groupType: groupType || 'all', count: orderedIds.length, orderedIds },
    });

    return res.json({
      ok: true,
      members: finalRows.map((row, idx) => serializeTeamMember({ ...row, sort_order: idx + 1 }, true)),
    });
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
    const showPhone = body.showPhone === true;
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
        show_phone: showPhone,
        instagram,
        linkedin,
        sort_order: maxOrder + 1,
      })
      .select('*')
      .single();

    if (error || !created) return res.status(500).json({ error: 'Unable to add team member.' });

    const createdRow = created as TeamRow;
    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'team.create',
      targetType: 'team_member',
      targetId: String(createdRow.id),
      details: { name, role, groupType, showPhone },
    });

    return res.status(201).json({ member: serializeTeamMember(createdRow, true) });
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
    const showPhone =
      typeof body.showPhone === 'boolean' ? body.showPhone : Boolean(existing.show_phone);

    const { data: updated, error } = await supabaseAdmin
      .from('team_members')
      .update({ group_type: groupType, name, role, dept, image, email, phone, show_phone: showPhone })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) return res.status(500).json({ error: 'Unable to update team member.' });

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'team.update',
      targetType: 'team_member',
      targetId: String(id),
      details: { name, role, showPhone },
    });

    return res.json({ member: serializeTeamMember(updated as TeamRow, true) });
  });

  app.delete('/api/admin/team/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin.from('team_members').delete().eq('id', id).select('id');
    if (error) return res.status(500).json({ error: 'Unable to delete team member.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Team member not found.' });

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'team.delete',
      targetType: 'team_member',
      targetId: String(id),
    });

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

    const createdRow = created as SponsorRow;
    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'sponsor.create',
      targetType: 'sponsor',
      targetId: String(createdRow.id),
      details: { name, tier, active },
    });

    return res.status(201).json({ sponsor: serializeSponsor(createdRow) });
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'sponsor.update',
      targetType: 'sponsor',
      targetId: String(id),
      details: { name, tier, active },
    });

    return res.json({ sponsor: serializeSponsor(updated as SponsorRow) });
  });

  app.delete('/api/admin/sponsors/:id', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const id = Number(req.params.id);
    const { data, error } = await supabaseAdmin.from('sponsors').delete().eq('id', id).select('id');
    if (error) return res.status(500).json({ error: 'Unable to delete sponsor.' });
    if (!data || data.length === 0) return res.status(404).json({ error: 'Sponsor not found.' });

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'sponsor.delete',
      targetType: 'sponsor',
      targetId: String(id),
    });

    return res.json({ ok: true });
  });

  // ===================== ADMIN CONTACT INBOX =====================

  app.get('/api/admin/contacts', requireAdmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canManageInbox', 'You do not have permission to read contact inquiries.')) {
      return;
    }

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
    const actor = getActor(res);
    if (!requireOrganizerPermission(res, actor, 'canManageInbox', 'You do not have permission to update contact inquiries.')) {
      return;
    }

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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'contact.update',
      targetType: 'contact_message',
      targetId: String(id),
      details: { status },
    });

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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'contact.delete',
      targetType: 'contact_message',
      targetId: String(id),
    });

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

    let preQuery = supabaseAdmin
      .from('events')
      .select('slug, title, registration_open');
    if (category && category !== 'all') {
      preQuery = preQuery.eq('category', category);
    }
    const { data: beforeRows } = await preQuery;
    const newlyOpeningEvents = body.registrationOpen === true
      ? ((beforeRows || []) as { slug: string; title: string; registration_open: boolean }[]).filter(
          (ev) => !ev.registration_open
        )
      : [];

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

    const updatedCount = (data || []).length;
    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'event.bulk_toggle',
      targetType: 'events',
      targetId: category || 'all',
      details: { registrationOpen: body.registrationOpen, updatedCount },
    });

    if (newlyOpeningEvents.length > 0 && isPushConfigured()) {
      for (const ev of newlyOpeningEvents.slice(0, 25)) {
        await dispatchSavedEventPush(supabaseAdmin, ev.slug, {
          title: `Registrations Open: ${ev.title}`,
          body: `Registration is now open for ${ev.title}! Tap to register.`,
          url: `/register/${ev.slug}`,
          tag: `event-${ev.slug}`,
        }).catch(() => undefined);
      }
    }

    return res.json({
      ok: true,
      registrationOpen: body.registrationOpen,
      category: category || 'all',
      updatedCount,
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
        ? cleanText(body.contactPhones, 300)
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

    await writeAuditLog(supabaseAdmin, {
      req,
      actor: getActor(res),
      action: 'settings.update',
      targetType: 'site_settings',
      targetId: '1',
      details: {
        datesBadge,
        showRegistrationBanner,
        hasBrochureUrl: Boolean(brochureUrl),
        hasContactPhones: Boolean(contactPhones),
      },
    });

    return res.json({ settings: serializeSiteSettings(updated as SiteSettingsRow) });
  });

  // ===================== SUPERADMIN ORGANIZER & AUDIT MANAGEMENT =====================

  app.get('/api/superadmin/organizers', requireSuperadmin, async (_req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const { data, error } = await supabaseAdmin
      .from('organizers')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      return res.status(500).json({ error: 'Unable to load organizer accounts.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ organizers: ((data || []) as OrganizerRow[]).map(serializeOrganizer) });
  });

  app.post('/api/superadmin/organizers', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const actor = getActor(res);
    const body = req.body as Record<string, unknown>;
    const email = cleanText(body.email, 120).toLowerCase();
    const fullName = cleanText(body.fullName, 100);
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const role: AuthRole = body.role === 'superadmin' ? 'superadmin' : 'admin';
    const permissions = normalizeOrganizerPermissions(body.permissions, role);

    if (!EMAIL_RE.test(email) || fullName.length < 2) {
      return res.status(400).json({
        error: 'Provide a valid organizer email address and full name (min 2 characters).',
      });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({
        error: 'Password must be between 10 and 128 characters.',
      });
    }

    const { data: existingOrg } = await supabaseAdmin
      .from('organizers')
      .select('user_id')
      .eq('email', email)
      .maybeSingle();

    if (existingOrg) {
      return res.status(409).json({
        error: 'An organizer account with this email already exists.',
      });
    }

    const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (createErr || !createdAuth?.user) {
      return res.status(500).json({
        error: createErr?.message || 'Unable to create organizer account in Supabase Auth.',
      });
    }

    const now = new Date().toISOString();
    const { data: createdOrg, error: insertErr } = await supabaseAdmin
      .from('organizers')
      .upsert({
        user_id: createdAuth.user.id,
        email,
        full_name: fullName,
        role,
        disabled: false,
        token_version: 1,
        permissions,
        invited_by: actor.userId,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (insertErr || !createdOrg) {
      return res.status(500).json({ error: 'Auth user created, but failed to save organizer profile.' });
    }

    await writeAuditLog(supabaseAdmin, {
      req,
      actor,
      action: 'organizer.create',
      targetType: 'organizer',
      targetId: createdAuth.user.id,
      details: { email, fullName, role, permissions },
    });

    return res.status(201).json({
      organizer: serializeOrganizer(createdOrg as OrganizerRow),
      message: `Organizer ${fullName} (${email}) created with immediate access.`,
    });
  });

  app.post('/api/superadmin/organizers/invite', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const actor = getActor(res);
    const body = req.body as Record<string, unknown>;
    const email = cleanText(body.email, 120).toLowerCase();
    const fullName = cleanText(body.fullName, 100);
    const role: AuthRole = body.role === 'superadmin' ? 'superadmin' : 'admin';
    const permissions = normalizeOrganizerPermissions(body.permissions, role);

    if (!EMAIL_RE.test(email) || fullName.length < 2) {
      return res.status(400).json({
        error: 'Provide a valid organizer email address and full name (min 2 characters).',
      });
    }

    const { data: existingOrg } = await supabaseAdmin
      .from('organizers')
      .select('user_id, email')
      .eq('email', email)
      .maybeSingle();

    if (existingOrg) {
      return res.status(409).json({
        error: 'An organizer account with this email already exists.',
      });
    }

    const origin = (
      process.env.APP_ORIGIN?.trim() || `${req.protocol}://${req.get('host') || 'localhost:3000'}`
    ).replace(/\/+$/, '');

    const { data: inviteData, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      email,
      {
        redirectTo: `${origin}/admin`,
        data: { full_name: fullName, role },
      }
    );

    if (inviteErr || !inviteData?.user) {
      return res.status(500).json({
        error:
          inviteErr?.message ||
          'Unable to send Supabase organizer invite. Verify custom SMTP is configured in Supabase Auth.',
      });
    }

    const now = new Date().toISOString();
    const { data: createdOrg, error: insertErr } = await supabaseAdmin
      .from('organizers')
      .upsert({
        user_id: inviteData.user.id,
        email,
        full_name: fullName,
        role,
        disabled: false,
        token_version: 1,
        permissions,
        invited_by: actor.userId,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (insertErr || !createdOrg) {
      return res.status(500).json({ error: 'Invite sent, but failed to create organizer record.' });
    }

    await writeAuditLog(supabaseAdmin, {
      req,
      actor,
      action: 'organizer.invite',
      targetType: 'organizer',
      targetId: inviteData.user.id,
      details: { email, fullName, role, permissions },
    });

    return res.status(201).json({
      organizer: serializeOrganizer(createdOrg as OrganizerRow),
      message: `Invite sent to ${email} as ${role}.`,
    });
  });

  app.patch('/api/superadmin/organizers/:userId', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const actor = getActor(res);
    const userId = cleanText(req.params.userId, 64);
    const body = req.body as Record<string, unknown>;

    const { data: existingData } = await supabaseAdmin
      .from('organizers')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    const existing = existingData as OrganizerRow | null;
    if (!existing) {
      return res.status(404).json({ error: 'Organizer account not found.' });
    }

    const nextDisabled =
      typeof body.disabled === 'boolean' ? body.disabled : Boolean(existing.disabled);
    const nextRole: AuthRole =
      body.role === 'superadmin' || body.role === 'admin' ? body.role : existing.role;
    const nextPermissions =
      body.permissions !== undefined
        ? normalizeOrganizerPermissions(body.permissions, nextRole)
        : normalizeOrganizerPermissions(existing.permissions, nextRole);

    let hasPasswordReset = false;
    let newPassword = '';
    if (body.newPassword !== undefined && body.newPassword !== '') {
      if (typeof body.newPassword !== 'string') {
        return res.status(400).json({ error: 'Password must be a string.' });
      }
      newPassword = body.newPassword.trim();
      if (newPassword.length < 10 || newPassword.length > 128) {
        return res.status(400).json({ error: 'New password must be between 10 and 128 characters.' });
      }
      hasPasswordReset = true;
    }

    if (userId === actor.userId && nextDisabled) {
      return res.status(400).json({ error: 'You cannot disable your own active superadmin account.' });
    }
    if (userId === actor.userId && nextRole !== 'superadmin') {
      return res.status(400).json({ error: 'You cannot demote your own superadmin role.' });
    }

    if (hasPasswordReset) {
      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password: newPassword,
        email_confirm: true,
      });
      if (pwErr) {
        return res.status(500).json({ error: pwErr.message || 'Unable to update organizer password.' });
      }
    }

    const nextTokenVersion = existing.token_version + 1;
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('organizers')
      .update({
        disabled: nextDisabled,
        role: nextRole,
        permissions: nextPermissions,
        token_version: nextTokenVersion,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      return res.status(500).json({ error: 'Unable to update organizer account.' });
    }

    await supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: nextDisabled ? '876000h' : 'none',
    });
    if (nextDisabled || nextRole !== existing.role || hasPasswordReset || body.permissions !== undefined) {
      await supabaseAdmin.auth.admin.signOut(userId);
    }

    await writeAuditLog(supabaseAdmin, {
      req,
      actor,
      action: 'organizer.update',
      targetType: 'organizer',
      targetId: userId,
      details: {
        email: existing.email,
        disabled: nextDisabled,
        role: nextRole,
        permissions: nextPermissions,
        passwordReset: hasPasswordReset,
        previousDisabled: Boolean(existing.disabled),
        previousRole: existing.role,
      },
    });

    return res.json({ organizer: serializeOrganizer(updated as OrganizerRow) });
  });

  app.get('/api/superadmin/audit-logs', requireSuperadmin, async (req, res) => {
    if (!supabaseAdmin) return missingSecretResponse(res);

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, count, error } = await supabaseAdmin
      .from('audit_logs')
      .select(
        'id, actor_user_id, actor_email, actor_role, action, target_type, target_id, details, ip_address, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    if (error) {
      return res.status(500).json({ error: 'Unable to load audit logs.' });
    }

    const rows = (data || []) as AuditLogRow[];
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      logs: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        actorEmail: row.actor_email,
        actorRole: row.actor_role,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        details: row.details || {},
        ipAddress: row.ip_address,
        createdAt: row.created_at,
      })),
      total: count ?? rows.length,
      page,
      limit,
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

  return app;
}
