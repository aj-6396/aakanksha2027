import { useCallback, useEffect, useMemo, useState } from 'react';

const SAVED_SLUGS_KEY = 'aakanksha_my_schedule_slugs';
const PUSH_PREFS_KEY = 'aakanksha_push_prefs';
const PUSH_PROMPT_STATE_KEY = 'aakanksha_push_prompt_state';
export const SCHEDULE_CHANGED_EVENT = 'aakanksha:schedule-changed';
export const OPEN_PUSH_PROMPT_EVENT = 'aakanksha:open-push-prompt';
export const PUSH_PROMPT_COOLDOWN_MS = 2.5 * 24 * 60 * 60 * 1000;

export interface PushPromptContext {
  source: 'visit' | 'registration';
  eventTitle?: string;
  eventSlug?: string;
}

export interface PushPreferences {
  notifyAnnouncements: boolean;
  notifySavedEvents: boolean;
}

const DEFAULT_PREFS: PushPreferences = {
  notifyAnnouncements: true,
  notifySavedEvents: true,
};

export function getSavedEventSlugs(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_SLUGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean))
    );
  } catch {
    return [];
  }
}

export function getPushPreferences(): PushPreferences {
  try {
    const raw = window.localStorage.getItem(PUSH_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PushPreferences>;
    return {
      notifyAnnouncements: parsed.notifyAnnouncements !== false,
      notifySavedEvents: parsed.notifySavedEvents !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function saveSlugsLocally(slugs: string[]): string[] {
  const normalized = Array.from(
    new Set(slugs.map((s) => s.trim().toLowerCase()).filter(Boolean))
  );
  try {
    window.localStorage.setItem(SAVED_SLUGS_KEY, JSON.stringify(normalized));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(SCHEDULE_CHANGED_EVENT));
  return normalized;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function isLikelyIosBrowserTab(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches || nav.standalone === true;
  return isIos && !isStandalone;
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function syncSubscriptionWithServer(
  slugs = getSavedEventSlugs(),
  prefs = getPushPreferences()
): Promise<boolean> {
  const existing = await getActivePushSubscription();
  if (!existing) return false;
  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: existing.toJSON(),
        savedEventSlugs: slugs,
        notifyAnnouncements: prefs.notifyAnnouncements,
        notifySavedEvents: prefs.notifySavedEvents,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function ensureSavedEvent(slug: string): Promise<string[]> {
  const clean = slug.trim().toLowerCase();
  if (!clean) return getSavedEventSlugs();
  const current = getSavedEventSlugs();
  if (current.includes(clean)) return current;
  const savedSlugs = saveSlugsLocally([...current, clean]);
  void syncSubscriptionWithServer(savedSlugs, getPushPreferences());
  return savedSlugs;
}

export function getPushPromptDismissedAt(): number | null {
  try {
    const raw = window.localStorage.getItem(PUSH_PROMPT_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { dismissedAt?: unknown };
    const ts = Number(parsed.dismissedAt);
    return Number.isFinite(ts) && ts > 0 ? ts : null;
  } catch {
    return null;
  }
}

export function recordPushPromptDismissed(now = Date.now()): void {
  try {
    window.localStorage.setItem(PUSH_PROMPT_STATE_KEY, JSON.stringify({ dismissedAt: now }));
  } catch {
    // ignore storage errors
  }
}

export function shouldAutoPromptForPush(params: {
  now?: number;
  dismissedAt: number | null;
  hasConsent: boolean;
  isSubscribed: boolean;
  permission: NotificationPermission | 'unsupported';
}): boolean {
  if (!params.hasConsent || params.isSubscribed || params.permission === 'denied') {
    return false;
  }
  if (params.dismissedAt === null) {
    return true;
  }
  const now = params.now ?? Date.now();
  return now - params.dismissedAt >= PUSH_PROMPT_COOLDOWN_MS;
}

export async function isDevicePushSubscribed(): Promise<boolean> {
  if (!isWebPushSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  const sub = await getActivePushSubscription();
  return Boolean(sub);
}

export async function triggerRegistrationPushPrompt(
  eventTitle?: string,
  eventSlug?: string
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return;
  if (await isDevicePushSubscribed()) return;
  window.dispatchEvent(
    new CustomEvent<PushPromptContext>(OPEN_PUSH_PROMPT_EVENT, {
      detail: { source: 'registration', eventTitle, eventSlug },
    })
  );
}

export async function toggleSavedEvent(slug: string): Promise<{ saved: boolean; slugs: string[] }> {
  const clean = slug.trim().toLowerCase();
  const current = getSavedEventSlugs();
  const exists = current.includes(clean);
  const next = exists ? current.filter((s) => s !== clean) : [...current, clean];
  const savedSlugs = saveSlugsLocally(next);
  void syncSubscriptionWithServer(savedSlugs, getPushPreferences());
  return { saved: !exists, slugs: savedSlugs };
}

export async function updatePushPreferences(
  patch: Partial<PushPreferences>
): Promise<PushPreferences> {
  const next = { ...getPushPreferences(), ...patch };
  try {
    window.localStorage.setItem(PUSH_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(SCHEDULE_CHANGED_EVENT));
  await syncSubscriptionWithServer(getSavedEventSlugs(), next);
  return next;
}

export async function enablePushNotifications(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isWebPushSupported()) {
    if (isLikelyIosBrowserTab()) {
      return {
        ok: false,
        error: 'On iPhone/iPad, tap Share -> Add to Home Screen first (iOS 16.4+), then enable alerts inside the app.',
      };
    }
    return {
      ok: false,
      error: 'This browser does not support web push notifications.',
    };
  }

  let publicKey = '';
  let configured = false;
  try {
    const cfgRes = await fetch('/api/push/config', { cache: 'no-store' });
    if (cfgRes.ok) {
      const cfg = (await cfgRes.json()) as { configured?: boolean; publicKey?: string };
      configured = Boolean(cfg.configured);
      publicKey = cfg.publicKey || '';
    }
  } catch {
    return { ok: false, error: 'Could not reach notification server. Please try again.' };
  }

  if (!configured || !publicKey) {
    return {
      ok: false,
      error: 'Push server keys are not configured yet. Ask the web team to set VAPID keys.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      error:
        permission === 'denied'
          ? 'Notifications are blocked in your browser site settings. Allow notifications and retry.'
          : 'Notification permission was dismissed.',
    };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        savedEventSlugs: getSavedEventSlugs(),
        ...getPushPreferences(),
      }),
    });

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || 'Could not register device for notifications.' };
    }

    window.dispatchEvent(new CustomEvent(SCHEDULE_CHANGED_EVENT));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Failed to enable notifications on this device.' };
  }
}

export async function disablePushNotifications(): Promise<void> {
  const existing = await getActivePushSubscription();
  if (existing) {
    const endpoint = existing.endpoint;
    await existing.unsubscribe().catch(() => undefined);
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    }).catch(() => undefined);
  }
  window.dispatchEvent(new CustomEvent(SCHEDULE_CHANGED_EVENT));
}

export function useMySchedule() {
  const [savedSlugs, setSavedSlugs] = useState<string[]>(() => getSavedEventSlugs());
  const [prefs, setPrefs] = useState<PushPreferences>(() => getPushPreferences());

  const refresh = useCallback(() => {
    setSavedSlugs(getSavedEventSlugs());
    setPrefs(getPushPreferences());
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === SAVED_SLUGS_KEY || e.key === PUSH_PREFS_KEY) {
        refresh();
      }
    };
    window.addEventListener(SCHEDULE_CHANGED_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SCHEDULE_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  const savedSet = useMemo(() => new Set(savedSlugs), [savedSlugs]);

  const toggleEvent = useCallback(async (slug: string) => {
    return toggleSavedEvent(slug);
  }, []);

  const clearAll = useCallback(() => {
    const next = saveSlugsLocally([]);
    void syncSubscriptionWithServer(next, getPushPreferences());
  }, []);

  return {
    savedSlugs,
    savedSet,
    prefs,
    toggleEvent,
    clearAll,
    updatePrefs: updatePushPreferences,
  };
}
