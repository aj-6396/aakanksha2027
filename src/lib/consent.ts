export interface ConsentPreferences {
  acceptedLegal: boolean;
  essential: true;
  cachingAndPreferences: boolean;
  policyVersion: string;
  acceptedAt: string;
}

export const CONSENT_STORAGE_KEY = 'aakanksha_consent_v1';
export const CONSENT_POLICY_VERSION = '2027-01';
export const CONSENT_EVENT_NAME = 'aakanksha-consent-updated';
export const CONSENT_OPEN_EVENT = 'aakanksha-open-consent-prompt';

function parseConsentJson(raw: string | null): ConsentPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ConsentPreferences>;
    if (
      parsed.acceptedLegal === true &&
      parsed.essential === true &&
      typeof parsed.cachingAndPreferences === 'boolean' &&
      parsed.policyVersion === CONSENT_POLICY_VERSION &&
      typeof parsed.acceptedAt === 'string'
    ) {
      return parsed as ConsentPreferences;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredConsent(): ConsentPreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const ls = parseConsentJson(window.localStorage.getItem(CONSENT_STORAGE_KEY));
    if (ls) return ls;

    const cookieMatch = document.cookie
      .split('; ')
      .find((entry) => entry.startsWith(`${CONSENT_STORAGE_KEY}=`));
    if (!cookieMatch) return null;
    const rawCookieVal = decodeURIComponent(cookieMatch.split('=').slice(1).join('='));
    return parseConsentJson(rawCookieVal);
  } catch {
    return null;
  }
}

export function saveConsentPreferences(cachingAndPreferences: boolean): ConsentPreferences {
  const record: ConsentPreferences = {
    acceptedLegal: true,
    essential: true,
    cachingAndPreferences,
    policyVersion: CONSENT_POLICY_VERSION,
    acceptedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    const encoded = JSON.stringify(record);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, encoded);
      if (!cachingAndPreferences) {
        window.localStorage.removeItem('aakanksha_ui_prefs');
      }
    } catch {
      // Ignore storage quota / privacy mode failures
    }
    const maxAgeSeconds = 180 * 24 * 60 * 60; // 180 days
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${CONSENT_STORAGE_KEY}=${encodeURIComponent(encoded)}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax${secureFlag}`;
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT_NAME, { detail: record }));
  }

  return record;
}

export function resetStoredConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.localStorage.removeItem('aakanksha_ui_prefs');
  } catch {
    // Ignore storage error
  }
  document.cookie = `${CONSENT_STORAGE_KEY}=; max-age=0; path=/; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT_NAME, { detail: null }));
}

export function openConsentPrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
}
