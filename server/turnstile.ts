import { isProductionEnv } from './auth.ts';

const TEST_SITE_KEY = '1x00000000000000000000AA';
const TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';

export function getTurnstileSiteKey(): string {
  const configured =
    process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim() || '';
  if (configured) return configured;
  return isProductionEnv() ? '' : TEST_SITE_KEY;
}

export function getTurnstileSecretKey(): string {
  const configured = process.env.TURNSTILE_SECRET_KEY?.trim() || '';
  if (configured) return configured;
  return isProductionEnv() ? '' : TEST_SECRET_KEY;
}

export function getTurnstileConfigError(): string | null {
  if (!getTurnstileSecretKey() || !getTurnstileSiteKey()) {
    return 'Human verification (Cloudflare Turnstile) is not configured on the server.';
  }
  return null;
}

export async function verifyTurnstileToken(
  token: string,
  remoteIp?: string
): Promise<{ success: boolean; error?: string }> {
  const secret = getTurnstileSecretKey();
  if (!secret) {
    return {
      success: false,
      error: 'Human verification (Cloudflare Turnstile) is not configured on the server.',
    };
  }
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { success: false, error: 'Please complete the verification check before continuing.' };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    if (remoteIp && remoteIp !== 'unknown') {
      form.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      return { success: false, error: 'Verification service unavailable. Please try again.' };
    }
    const payload = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!payload.success) {
      return { success: false, error: 'Verification check failed or expired. Please try again.' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Unable to verify human check right now.' };
  }
}
