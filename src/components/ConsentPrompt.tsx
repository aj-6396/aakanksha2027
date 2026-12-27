import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  CONSENT_EVENT_NAME,
  CONSENT_OPEN_EVENT,
  getStoredConsent,
  saveConsentPreferences,
} from '../lib/consent';

export function ConsentPrompt() {
  const [visible, setVisible] = useState<boolean>(() => getStoredConsent() === null);
  const [showCustomize, setShowCustomize] = useState(false);
  const [cachingEnabled, setCachingEnabled] = useState<boolean>(() => {
    const existing = getStoredConsent();
    return existing ? existing.cachingAndPreferences : true;
  });
  const [agreedPolicies, setAgreedPolicies] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleOpen = () => {
      const current = getStoredConsent();
      setCachingEnabled(current ? current.cachingAndPreferences : true);
      setAgreedPolicies(Boolean(current));
      setValidationMsg(null);
      setVisible(true);
    };
    const handleUpdated = () => {
      const current = getStoredConsent();
      if (current) {
        setCachingEnabled(current.cachingAndPreferences);
      } else {
        setVisible(true);
      }
    };

    window.addEventListener(CONSENT_OPEN_EVENT, handleOpen);
    window.addEventListener(CONSENT_EVENT_NAME, handleUpdated);
    return () => {
      window.removeEventListener(CONSENT_OPEN_EVENT, handleOpen);
      window.removeEventListener(CONSENT_EVENT_NAME, handleUpdated);
    };
  }, []);

  if (!visible) return null;

  const commitConsent = (allowCaching: boolean) => {
    if (!agreedPolicies) {
      setValidationMsg('Please check the box confirming you accept our Privacy Policy and Terms of Use.');
      return;
    }
    setValidationMsg(null);
    saveConsentPreferences(allowCaching);
    setVisible(false);
    setShowCustomize(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookies, Caching, Privacy Policy and Terms Acceptance"
      className="no-print fixed bottom-2 inset-x-2 sm:bottom-4 sm:inset-x-4 z-50 max-w-3xl mx-auto"
    >
      <div className="stage-glass rounded-2xl border border-amber-400/35 bg-[#0B0C17]/95 backdrop-blur-xl shadow-2xl shadow-black/70 p-3.5 sm:p-5 space-y-2.5 sm:space-y-3.5 max-h-[78dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3">
            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/30 items-center justify-center text-amber-300 shrink-0 mt-0.5">
              <Cookie className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Cookie className="w-3.5 h-3.5 text-amber-300 sm:hidden shrink-0" />
                <h2 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                  Cookies, Caching & Legal Policy
                </h2>
              </div>
              <p className="hidden sm:block text-xs text-slate-300 leading-relaxed">
                AAKANKSHA 2027 uses essential storage, Cloudflare Turnstile security, and optional browser caching for faster loads while staying synced with Supabase.
              </p>
            </div>
          </div>

          {getStoredConsent() && (
            <button
              type="button"
              onClick={() => setVisible(false)}
              aria-label="Close preferences banner"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {showCustomize && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-black/40 border border-white/10 text-xs">
            <div className="flex items-start justify-between gap-2.5">
              <div>
                <p className="font-semibold text-white">Essential & Security</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Consent state, form security, and organizer session integrity.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-semibold shrink-0 text-[10px]">
                Always On
              </span>
            </div>

            <label className="flex items-start justify-between gap-2.5 cursor-pointer">
              <div>
                <p className="font-semibold text-white">Caching & Preferences</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Remembers event/schedule filters and speeds up asset loads.
                </p>
              </div>
              <input
                type="checkbox"
                checked={cachingEnabled}
                onChange={(e) => setCachingEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400 focus:ring-amber-400 shrink-0"
              />
            </label>
          </div>
        )}

        <label className="flex items-start gap-2 text-[11px] sm:text-xs text-slate-200 cursor-pointer leading-snug">
          <input
            type="checkbox"
            checked={agreedPolicies}
            onChange={(e) => {
              setAgreedPolicies(e.target.checked);
              if (e.target.checked) setValidationMsg(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400 focus:ring-amber-400 shrink-0"
          />
          <span>
            I accept the{' '}
            <Link to="/privacy-policy" className="text-amber-300 underline">
              Privacy Policy
            </Link>
            ,{' '}
            <Link to="/terms" className="text-amber-300 underline">
              Terms of Use
            </Link>
            , and{' '}
            <Link to="/cookies-policy" className="text-amber-300 underline">
              Cookies Policy
            </Link>
            .
          </span>
        </label>

        {validationMsg && (
          <p role="alert" className="text-[11px] sm:text-xs text-rose-300 font-medium">
            {validationMsg}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setShowCustomize((p) => !p)}
            className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-300 hover:text-amber-300 self-start"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showCustomize ? 'Hide Cache Settings' : 'Customize Caching'}
          </button>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto sm:ml-auto">
            <button
              type="button"
              onClick={() => commitConsent(false)}
              className="px-3 py-2 text-xs font-semibold text-slate-200 bg-white/10 border border-white/15 rounded-xl hover:bg-white/15 transition-colors text-center"
            >
              Essential Only
            </button>
            {showCustomize ? (
              <button
                type="button"
                onClick={() => commitConsent(cachingEnabled)}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Save & Accept
              </button>
            ) : (
              <button
                type="button"
                onClick={() => commitConsent(true)}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Accept All
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
