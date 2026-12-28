import * as webpushNs from 'web-push';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AnnouncementRow } from './supabase.ts';

const webpush = ((webpushNs as unknown as { default?: typeof webpushNs }).default ??
  webpushNs) as typeof webpushNs;

export const pushTransport = {
  sendNotification: (...args: Parameters<typeof webpush.sendNotification>) =>
    webpush.sendNotification(...args),
  setVapidDetails: (...args: Parameters<typeof webpush.setVapidDetails>) =>
    webpush.setVapidDetails(...args),
  generateVAPIDKeys: () => webpush.generateVAPIDKeys(),
};

export interface PushSubscriptionRow {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  saved_event_slugs: unknown;
  notify_announcements: boolean;
  notify_saved_events: boolean;
  user_agent?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface PushDispatchResult {
  configured: boolean;
  sent: number;
  failed: number;
  removed: number;
}

export function getVapidPublicKey(): string {
  return (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
}

export function getVapidPrivateKey(): string {
  return (process.env.VAPID_PRIVATE_KEY || '').trim();
}

export function getVapidSubject(): string {
  return (process.env.VAPID_SUBJECT || 'mailto:aakanksha@bhu.ac.in').trim();
}

export function isPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey());
}

let lastConfiguredKeyPair = '';

function ensureVapidDetails(): boolean {
  const pub = getVapidPublicKey();
  const priv = getVapidPrivateKey();
  const subject = getVapidSubject();
  if (!pub || !priv) return false;
  const sig = `${subject}|${pub}|${priv}`;
  if (lastConfiguredKeyPair !== sig) {
    pushTransport.setVapidDetails(subject, pub, priv);
    lastConfiguredKeyPair = sig;
  }
  return true;
}

export function normalizeSlugList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const slug = String(item || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 64);
    if (slug && !seen.has(slug)) {
      seen.add(slug);
      out.push(slug);
    }
    if (out.length >= 100) break;
  }
  return out;
}

async function fetchAllSubscriptions(supabaseAdmin: SupabaseClient): Promise<PushSubscriptionRow[]> {
  const all: PushSubscriptionRow[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabaseAdmin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth, saved_event_slugs, notify_announcements, notify_saved_events')
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error || !data || data.length === 0) break;
    all.push(...(data as PushSubscriptionRow[]));
    if (data.length < pageSize) break;
  }
  return all;
}

export async function sendPushToSubscriptions(
  supabaseAdmin: SupabaseClient,
  rows: PushSubscriptionRow[],
  payload: PushNotificationPayload
): Promise<PushDispatchResult> {
  if (!ensureVapidDetails()) {
    return { configured: false, sent: 0, failed: 0, removed: 0 };
  }
  if (rows.length === 0) {
    return { configured: true, sent: 0, failed: 0, removed: 0 };
  }

  const encoded = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    tag: payload.tag || 'aakanksha-update',
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];

  const batchSize = 10;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (sub) => {
        try {
          await pushTransport.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            encoded,
            { TTL: 86400 }
          );
          sent++;
        } catch (err: unknown) {
          failed++;
          const statusCode =
            err && typeof err === 'object' && 'statusCode' in err
              ? Number((err as { statusCode?: unknown }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      })
    );
  }

  if (expiredEndpoints.length > 0) {
    await supabaseAdmin
      .from('push_subscriptions')
      .delete()
      .in('endpoint', expiredEndpoints);
  }

  return {
    configured: true,
    sent,
    failed,
    removed: expiredEndpoints.length,
  };
}

export async function dispatchAnnouncementPush(
  supabaseAdmin: SupabaseClient,
  ann: Pick<AnnouncementRow, 'id' | 'title' | 'summary' | 'tag' | 'link'>
): Promise<PushDispatchResult> {
  if (!isPushConfigured()) {
    return { configured: false, sent: 0, failed: 0, removed: 0 };
  }
  const rows = await fetchAllSubscriptions(supabaseAdmin);
  const targets = rows.filter((r) => r.notify_announcements !== false);
  return sendPushToSubscriptions(supabaseAdmin, targets, {
    title: `${ann.tag ? `[${ann.tag}] ` : ''}${ann.title}`,
    body: ann.summary || 'New festival notice posted on AAKANKSHA 2027.',
    url: ann.link || '/',
    tag: `notice-${ann.id}`,
  });
}

export async function dispatchSavedEventPush(
  supabaseAdmin: SupabaseClient,
  eventSlug: string,
  payload: PushNotificationPayload
): Promise<PushDispatchResult> {
  if (!isPushConfigured()) {
    return { configured: false, sent: 0, failed: 0, removed: 0 };
  }
  const targetSlug = eventSlug.trim().toLowerCase();
  const rows = await fetchAllSubscriptions(supabaseAdmin);
  const targets = rows.filter((r) => {
    if (r.notify_saved_events === false) return false;
    return normalizeSlugList(r.saved_event_slugs).includes(targetSlug);
  });
  return sendPushToSubscriptions(supabaseAdmin, targets, payload);
}
