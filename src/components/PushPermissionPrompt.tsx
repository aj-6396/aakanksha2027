import { useCallback, useEffect, useState } from 'react';
import { Bell, BellRing, Share, X } from 'lucide-react';
import { CONSENT_EVENT_NAME, getStoredConsent } from '../lib/consent';
import {
  OPEN_PUSH_PROMPT_EVENT,
  PushPromptContext,
  SCHEDULE_CHANGED_EVENT,
  enablePushNotifications,
  ensureSavedEvent,
  getPushPromptDismissedAt,
  isDevicePushSubscribed,
  isLikelyIosBrowserTab,
  isWebPushSupported,
  recordPushPromptDismissed,
  shouldAutoPromptForPush,
} from '../lib/mySchedule';

export function PushPermissionPrompt() {
  const [visible, setVisible] = useState(false);
  const [context, setContext] = useState<PushPromptContext>({ source: 'visit' });
  const [saveRegisteredEvent, setSaveRegisteredEvent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evaluateVisitPrompt = useCallback(async () => {
    const consent = getStoredConsent();
    const isSubscribed = await isDevicePushSubscribed();
    const permission: NotificationPermission | 'unsupported' =
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

    if (
      shouldAutoPromptForPush({
        dismissedAt: getPushPromptDismissedAt(),
        hasConsent: Boolean(consent),
        isSubscribed,
        permission,
      })
    ) {
      setContext({ source: 'visit' });
      setError(null);
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void evaluateVisitPrompt();
    }, 900);

    const onConsentChanged = () => {
      window.setTimeout(() => {
        void evaluateVisitPrompt();
      }, 450);
    };

    const onOpenFromReg = (e: Event) => {
      const detail = (e as CustomEvent<PushPromptContext>).detail || { source: 'registration' };
      setContext(detail);
      setSaveRegisteredEvent(true);
      setError(null);
      setVisible(true);
    };

    const onScheduleChanged = () => {
      void isDevicePushSubscribed().then((subscribed) => {
        if (subscribed) setVisible(false);
      });
    };

    window.addEventListener(CONSENT_EVENT_NAME, onConsentChanged);
    window.addEventListener(OPEN_PUSH_PROMPT_EVENT, onOpenFromReg);
    window.addEventListener(SCHEDULE_CHANGED_EVENT, onScheduleChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CONSENT_EVENT_NAME, onConsentChanged);
      window.removeEventListener(OPEN_PUSH_PROMPT_EVENT, onOpenFromReg);
      window.removeEventListener(SCHEDULE_CHANGED_EVENT, onScheduleChanged);
    };
  }, [evaluateVisitPrompt]);

  if (!visible) return null;

  const iosBrowserTab = !isWebPushSupported() && isLikelyIosBrowserTab();

  const handleDismiss = () => {
    recordPushPromptDismissed();
    setVisible(false);
  };

  const handleEnable = async () => {
    setBusy(true);
    setError(null);
    try {
      if (context.source === 'registration' && context.eventSlug && saveRegisteredEvent) {
        await ensureSavedEvent(context.eventSlug);
      }
      const res = await enablePushNotifications();
      if (res.ok) {
        setVisible(false);
      } else {
        setError(res.error || 'Could not enable push notifications.');
      }
    } finally {
      setBusy(false);
    }
  };

  const isRegistrationPrompt = context.source === 'registration';

  return (
    <div
      className="no-print fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md"
      role="dialog"
      aria-modal="false"
      aria-label="Enable Festival Push Notifications"
    >
      <div className="stage-glass bg-[#0E1022]/95 border border-amber-400/45 rounded-2xl p-4 sm:p-5 shadow-2xl shadow-black/80 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0 mt-0.5">
              <BellRing className="w-5 h-5 text-amber-300" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                {isRegistrationPrompt && context.eventTitle
                  ? `Get Alerts for ${context.eventTitle} & Notices`
                  : 'Turn On AAKANKSHA 2027 Alerts'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                {isRegistrationPrompt
                  ? 'Never miss schedule updates, reporting times, venue changes, or live festival notices.'
                  : 'Get instant alerts on your phone or browser for festival notices, announcements, and your saved events.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss notification prompt"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isRegistrationPrompt && context.eventSlug && context.eventTitle && (
          <label className="flex items-center gap-2 text-xs text-slate-200 bg-black/35 border border-white/10 rounded-xl px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={saveRegisteredEvent}
              onChange={(e) => setSaveRegisteredEvent(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <span>Also save {context.eventTitle} to My Schedule</span>
          </label>
        )}

        {iosBrowserTab && (
          <div className="p-2.5 rounded-xl bg-violet-500/15 border border-violet-400/30 text-[11px] text-slate-200 leading-relaxed">
            On iPhone/iPad: tap <Share className="w-3.5 h-3.5 inline mx-0.5 text-amber-300" />{' '}
            <strong>Share</strong> -&gt; <strong>Add to Home Screen</strong>, then enable notifications inside the installed app.
          </div>
        )}

        {error && (
          <p className="text-[11px] text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white rounded-xl hover:bg-white/10"
          >
            Later
          </button>
          {!iosBrowserTab && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnable()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
            >
              <Bell className="w-3.5 h-3.5" />
              {busy ? 'Enabling...' : 'Allow Notifications'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
