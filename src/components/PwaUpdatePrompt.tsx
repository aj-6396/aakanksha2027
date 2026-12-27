import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const VISIBILITY_THROTTLE_MS = 60 * 1000;

export function PwaUpdatePrompt() {
  const [updating, setUpdating] = useState(false);
  const lastCheckRef = useRef(0);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      lastCheckRef.current = Date.now();
      registration.update().catch(() => undefined);
    },
  });

  useEffect(() => {
    const checkForUpdate = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const reg = registrationRef.current;
      if (!reg) return;
      const now = Date.now();
      if (now - lastCheckRef.current < VISIBILITY_THROTTLE_MS) return;
      lastCheckRef.current = now;
      reg.update().catch(() => undefined);
    };

    const intervalId = window.setInterval(checkForUpdate, CHECK_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };
    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', checkForUpdate);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', checkForUpdate);
    };
  }, []);

  if (!needRefresh) return null;

  const handleUpdate = async () => {
    setUpdating(true);
    try {
      await updateServiceWorker(true);
    } catch {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed top-20 inset-x-3 sm:inset-x-auto sm:right-5 z-50 sm:w-full sm:max-w-sm"
    >
      <div className="stage-glass bg-[#101223]/95 border border-amber-400/45 rounded-2xl p-3.5 sm:p-4 shadow-2xl shadow-black/70 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4 text-amber-300" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs sm:text-sm font-bold text-white">New Version Available</p>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-snug">
                An updated version of AAKANKSHA 2027 is ready. Update now to get the latest features.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              aria-label="Dismiss update notification"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleUpdate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
              {updating ? 'Updating...' : 'Update Now'}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => setNeedRefresh(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white rounded-xl hover:bg-white/10"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
