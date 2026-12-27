import crypto from 'crypto';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const BHU_EMAIL_RE = /^[^\s@]+@bhu\.ac\.in$/i;
export const BHU_ENROLLMENT_RE = /^\d{6}$/;
export const PHONE_RE = /^\+?[0-9\s-]{10,15}$/;
export const VALID_ATTENDANCE = new Set(['Pending', 'Present', 'Absent']);
export const VALID_ANNOUNCEMENT_TAGS = new Set(['Urgent', 'Schedule', 'Results', 'General']);
export const VALID_TEAM_GROUPS = new Set(['leadership', 'advisors', 'students', 'web', 'core']);
export const VALID_SPONSOR_TIERS = new Set(['Title', 'Co-Sponsor', 'Partner']);

export function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function csvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ').trim();
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export function randomCodeSuffix(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}
