import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import {
  SCHEDULE_CHANGED_EVENT,
  disablePushNotifications,
  enablePushNotifications,
  getActivePushSubscription,
  isWebPushSupported,
} from '../lib/mySchedule';

export function PushNotificationButton({
  idleLabel = 'Enable Push Alerts',
  activeLabel = 'Push Alerts Active',
  compact = false,
}: {
  idleLabel?: string;
  activeLabel?: string;
  compact?: boolean;
}) {
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refreshState = useCallback(async () => {
    if (!isWebPushSupported()) {
      setSubscribed(false);
      return;
    }
    const sub = await getActivePushSubscription();
    setSubscribed(Boolean(sub && Notification.permission === 'granted'));
  }, []);

  useEffect(() => {
    void refreshState();
    const handler = () => void refreshState();
    window.addEventListener(SCHEDULE_CHANGED_EVENT, handler);
    return () => window.removeEventListener(SCHEDULE_CHANGED_EVENT, handler);
  }, [refreshState]);

  const handleToggle = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      if (subscribed) {
        await disablePushNotifications();
        setSubscribed(false);
        setFeedback('Push notifications paused on this device.');
      } else {
        const res = await enablePushNotifications();
        if (res.ok) {
          setSubscribed(true);
          setFeedback('You will now receive alerts for notices & saved events!');
        } else {
          setFeedback(res.error || 'Could not enable notifications.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start sm:items-end gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleToggle()}
        className={`inline-flex items-center gap-1.5 rounded-xl font-semibold border transition-colors whitespace-nowrap disabled:opacity-60 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm'
        } ${
          subscribed
            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
            : 'bg-amber-400/15 border-amber-400/40 text-amber-200 hover:bg-amber-400/25'
        }`}
      >
        {busy ? (
          <Bell className="w-3.5 h-3.5 animate-pulse" />
        ) : subscribed ? (
          <BellRing className="w-3.5 h-3.5 text-emerald-300" />
        ) : (
          <BellOff className="w-3.5 h-3.5 text-amber-300" />
        )}
        <span>{busy ? 'Updating...' : subscribed ? activeLabel : idleLabel}</span>
      </button>
      {feedback && <p className="text-[11px] text-slate-300 max-w-xs sm:text-right">{feedback}</p>}
    </div>
  );
}
