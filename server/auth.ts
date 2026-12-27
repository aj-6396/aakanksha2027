import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  OrganizerPermissions,
  OrganizerRow,
  normalizeOrganizerPermissions,
  supabaseAdmin,
} from './supabase.ts';

export type AuthRole = 'admin' | 'superadmin';
export type OrganizerPermissionFlag = Exclude<keyof OrganizerPermissions, 'allowedCategories'>;

export interface AuthenticatedOrganizer {
  userId: string;
  email: string;
  fullName: string;
  role: AuthRole;
  tokenVersion: number;
  permissions: OrganizerPermissions;
}

export interface TokenPayload {
  uid: string;
  email: string;
  role: AuthRole;
  tv: number;
  iat: number;
  exp: number;
}

export function isProductionEnv(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    process.env.VERCEL === 'true'
  );
}

export function getSessionSecret(): string | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (isProductionEnv() || process.env.REQUIRE_SESSION_SECRET === 'true') {
    return null;
  }
  return 'dev-only-session-secret-not-for-production-use-00000000';
}

export function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function signOrganizerToken(organizer: {
  userId: string;
  email: string;
  role: AuthRole;
  tokenVersion: number;
}): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required (min 32 characters) in production.');
  }
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    uid: organizer.userId,
    email: organizer.email,
    role: organizer.role,
    tv: organizer.tokenVersion,
    iat: now,
    exp: now + 12 * 60 * 60,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const hmacSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${hmacSig}`;
}

export interface PhotoUploadProofPayload {
  code: string;
  path: string;
  email: string;
  enroll: string;
  exp: number;
}

/** Signs a short-lived HMAC proof binding a signed Storage upload to a registration submission. */
export function signPhotoUploadProof(params: {
  registrationCode: string;
  storagePath: string;
  email: string;
  enrollmentNo: string;
}): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required (min 32 characters) in production.');
  }
  const payload: PhotoUploadProofPayload = {
    code: params.registrationCode,
    path: params.storagePath,
    email: params.email.toLowerCase(),
    enroll: params.enrollmentNo.toUpperCase(),
    exp: Math.floor(Date.now() / 1000) + 15 * 60,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`photo:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPhotoUploadProof(token: string): PhotoUploadProofPayload | null {
  const secret = getSessionSecret();
  if (!secret || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(`photo:${encoded}`).digest('base64url');
  if (!timingSafeCompareStrings(sig, expected)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as PhotoUploadProofPayload;
    if (!parsed.exp || parsed.exp * 1000 < Date.now()) return null;
    if (!parsed.code || !parsed.path || !parsed.email || !parsed.enroll) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface GalleryUploadProofPayload {
  path: string;
  ip: string;
  exp: number;
}

/** Signs a 15-minute HMAC proof confirming Turnstile & rate limits passed for a Gallery upload. */
export function signGalleryUploadProof(params: { storagePath: string; ip: string }): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET is required (min 32 characters) in production.');
  }
  const payload: GalleryUploadProofPayload = {
    path: params.storagePath,
    ip: params.ip,
    exp: Math.floor(Date.now() / 1000) + 15 * 60,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`gallery:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyGalleryUploadProof(token: string): GalleryUploadProofPayload | null {
  const secret = getSessionSecret();
  if (!secret || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(`gallery:${encoded}`).digest('base64url');
  if (!timingSafeCompareStrings(sig, expected)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as GalleryUploadProofPayload;
    if (!parsed.exp || parsed.exp * 1000 < Date.now()) return null;
    if (typeof parsed.path !== 'string' || !parsed.ip) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifyOrganizerToken(token: string): TokenPayload | null {
  const secret = getSessionSecret();
  if (!secret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!timingSafeCompareStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'superadmin') ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function checkDbRateLimit(
  client: SupabaseClient,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; count: number; unavailable?: boolean }> {
  try {
    const { data, error } = await client.rpc('check_rate_limit', {
      p_key: key,
      p_max: maxRequests,
      p_window_seconds: windowSeconds,
    });
    if (error || !data || !Array.isArray(data) || data.length === 0) {
      return { allowed: false, count: maxRequests, unavailable: true };
    }
    const row = data[0] as { allowed: boolean; current_count: number };
    return { allowed: Boolean(row.allowed), count: Number(row.current_count || 0) };
  } catch {
    return { allowed: false, count: maxRequests, unavailable: true };
  }
}

export function extractClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || 'unknown').slice(0, 64);
}

async function authenticateOrganizerRequest(
  req: Request,
  res: Response,
  requiredRole: AuthRole
): Promise<AuthenticatedOrganizer | null> {
  if (!getSessionSecret()) {
    res.status(503).json({
      error: 'Server configuration error: SESSION_SECRET must be configured in production.',
    });
    return null;
  }
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Server configuration error: Supabase credentials are missing.',
    });
    return null;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Organizer authentication required.' });
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyOrganizerToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return null;
  }

  const { data: orgData, error } = await supabaseAdmin
    .from('organizers')
    .select('*')
    .eq('user_id', payload.uid)
    .maybeSingle();

  const org = orgData as OrganizerRow | null;
  if (error || !org) {
    res.status(401).json({ error: 'Organizer account not found. Please sign in again.' });
    return null;
  }
  if (org.disabled) {
    res.status(401).json({ error: 'This organizer account has been disabled.' });
    return null;
  }
  if (org.token_version !== payload.tv) {
    res.status(401).json({ error: 'Session invalidated. Please sign in again.' });
    return null;
  }
  if (requiredRole === 'superadmin' && org.role !== 'superadmin') {
    res.status(403).json({ error: 'Superadmin privileges required for this action.' });
    return null;
  }

  const authenticated: AuthenticatedOrganizer = {
    userId: org.user_id,
    email: org.email,
    fullName: org.full_name,
    role: org.role,
    tokenVersion: org.token_version,
    permissions: normalizeOrganizerPermissions(org.permissions, org.role),
  };
  res.locals.organizer = authenticated;
  res.locals.adminRole = org.role;
  return authenticated;
}

export function hasOrganizerPermission(
  actor: AuthenticatedOrganizer,
  permission: OrganizerPermissionFlag
): boolean {
  if (actor.role === 'superadmin') return true;
  return Boolean(actor.permissions[permission]);
}

export function isOrganizerCategoryAllowed(actor: AuthenticatedOrganizer, category: string): boolean {
  if (actor.role === 'superadmin') return true;
  if (actor.permissions.allowedCategories.length === 0) return true;
  return actor.permissions.allowedCategories.includes(category);
}

export function requireOrganizerPermission(
  res: Response,
  actor: AuthenticatedOrganizer,
  permission: OrganizerPermissionFlag,
  message = 'You do not have access to this organizer operation.'
): boolean {
  if (!hasOrganizerPermission(actor, permission)) {
    res.status(403).json({ error: message });
    return false;
  }
  return true;
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const org = await authenticateOrganizerRequest(req, res, 'admin');
  if (!org) return;
  return next();
}

export async function requireSuperadmin(req: Request, res: Response, next: NextFunction) {
  const org = await authenticateOrganizerRequest(req, res, 'superadmin');
  if (!org) return;
  return next();
}
