import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OPEN_PUSH_PROMPT_EVENT,
  PUSH_PROMPT_COOLDOWN_MS,
  shouldAutoPromptForPush,
  triggerRegistrationPushPrompt,
} from '../src/lib/mySchedule';

describe('PushPermissionPrompt timing and triggers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('prompts on first visit once site consent is granted, respects 2.5-day cooldown, and re-prompts after cooldown', () => {
    const t0 = 1_700_000_000_000;

    // Wait until initial privacy/cookie consent modal is answered
    expect(
      shouldAutoPromptForPush({
        now: t0,
        dismissedAt: null,
        hasConsent: false,
        isSubscribed: false,
        permission: 'default',
      })
    ).toBe(false);

    // First visit right after consent -> prompt
    expect(
      shouldAutoPromptForPush({
        now: t0,
        dismissedAt: null,
        hasConsent: true,
        isSubscribed: false,
        permission: 'default',
      })
    ).toBe(true);

    // Already subscribed or permission blocked -> never auto-prompt
    expect(
      shouldAutoPromptForPush({
        now: t0,
        dismissedAt: null,
        hasConsent: true,
        isSubscribed: true,
        permission: 'granted',
      })
    ).toBe(false);
    expect(
      shouldAutoPromptForPush({
        now: t0,
        dismissedAt: null,
        hasConsent: true,
        isSubscribed: false,
        permission: 'denied',
      })
    ).toBe(false);

    // 1 day after dismissal -> stay quiet
    expect(
      shouldAutoPromptForPush({
        now: t0 + 24 * 60 * 60 * 1000,
        dismissedAt: t0,
        hasConsent: true,
        isSubscribed: false,
        permission: 'default',
      })
    ).toBe(false);

    // After 2.5 days (between 2 and 3 days) -> prompt again
    expect(
      shouldAutoPromptForPush({
        now: t0 + PUSH_PROMPT_COOLDOWN_MS,
        dismissedAt: t0,
        hasConsent: true,
        isSubscribed: false,
        permission: 'default',
      })
    ).toBe(true);
  });

  it('prompts again on every registration when unsubscribed, but skips if already subscribed', async () => {
    const dispatched: CustomEvent[] = [];
    vi.stubGlobal('window', {
      dispatchEvent: (ev: Event) => {
        dispatched.push(ev as CustomEvent);
        return true;
      },
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('Notification', { permission: 'default' });
    vi.stubGlobal('navigator', { userAgent: 'Chrome' });

    await triggerRegistrationPushPrompt('Solo Vocal', 'solo-vocal-indian');
    await triggerRegistrationPushPrompt('Drama', 'drama');
    expect(dispatched).toHaveLength(2);
    expect(dispatched[0].type).toBe(OPEN_PUSH_PROMPT_EVENT);
    expect(dispatched[0].detail).toEqual({
      source: 'registration',
      eventTitle: 'Solo Vocal',
      eventSlug: 'solo-vocal-indian',
    });

    // If subscribed already, registration prompt does not fire
    const pushManagerCtor = function () {};
    const grantedNotification = { permission: 'granted' };
    vi.stubGlobal('window', {
      dispatchEvent: (ev: Event) => {
        dispatched.push(ev as CustomEvent);
        return true;
      },
      matchMedia: () => ({ matches: false }),
      Notification: grantedNotification,
      PushManager: pushManagerCtor,
    });
    vi.stubGlobal('PushManager', pushManagerCtor);
    vi.stubGlobal('Notification', grantedNotification);
    vi.stubGlobal('navigator', {
      userAgent: 'Chrome',
      serviceWorker: {
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => ({ endpoint: 'https://push.example/ok' }),
          },
        }),
      },
    });
    await triggerRegistrationPushPrompt('Quiz', 'quiz');
    expect(dispatched).toHaveLength(2);
  });
});
