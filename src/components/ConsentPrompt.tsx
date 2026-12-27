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
      className="no-print fixed bottom-4 inset-x-4 z-50 max-w-4xl mx-auto"
    >
      <div className="stage-glass rounded-2xl border border-amber-400/35 bg-[#0B0C17]/95 backdrop-blur-xl shadow-2xl shadow-black/70 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
              <Cookie className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Cookies, Caching & Legal Notice
              </p>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Accept Cookies, Performance Caching, Privacy Policy & Terms of Use
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                AAKANKSHA 2027 uses essential cookies & browser caching for fast asset delivery while keeping live festival data synced with Supabase. Please review and accept our{' '}
                <Link
                  to="/privacy-policy"
                  className="text-amber-300 hover:text-amber-200 underline underline-offset-2 font-medium"
                >
                  Privacy Policy
                </Link>
                ,{' '}
                <Link
                  to="/terms"
                  className="text-amber-300 hover:text-amber-200 underline underline-offset-2 font-medium"
                >
                  Terms of Use
                </Link>
                , and{' '}
                <Link
                  to="/cookies-policy"
                  className="text-amber-300 hover:text-amber-200 underline underline-offset-2 font-medium"
                >
                  Cookies & Caching Policy
                </Link>
                .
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-black/40 border border-white/10 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-white">Essential Cookies & Security</p>
                <p className="text-slate-400 mt-0.5">
                  Required for consent tracking, registration validation, and organizer session integrity.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-semibold shrink-0">
                Always On
              </span>
            </div>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="font-semibold text-white">Performance Caching & UI Preferences</p>
                <p className="text-slate-400 mt-0.5">
                  Enables fast local caching of gallery/event preferences and repeat asset loads.
                </p>
              </div>
              <input
                type="checkbox"
                checked={cachingEnabled}
                onChange={(e) => setCachingEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400 focus:ring-amber-400 shrink-0"
              />
            </label>
          </div>
        )}

        <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={agreedPolicies}
            onChange={(e) => {
              setAgreedPolicies(e.target.checked);
              if (e.target.checked) setValidationMsg(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400 focus:ring-amber-400"
          />
          <span>
            I have read and accept the{' '}
            <Link to="/privacy-policy" className="text-amber-300 underline">
              Privacy Policy
            </Link>
            ,{' '}
            <Link to="/terms" className="text-amber-300 underline">
              Terms of Use
            </Link>
            , and{' '}
            <Link to="/cookies-policy" className="text-amber-300 underline">
              Cookies & Caching Policy
            </Link>
            .
          </span>
        </label>

        {validationMsg && (
          <p role="alert" className="text-xs text-rose-300 font-medium">
            {validationMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setShowCustomize((p) => !p)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-amber-300"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showCustomize ? 'Hide Cache Settings' : 'Customize Caching & Cookies'}
          </button>

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={() => commitConsent(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-200 bg-white/10 border border-white/15 rounded-xl hover:bg-white/15 transition-colors"
            >
              Essential Only
            </button>
            {showCustomize ? (
              <button
                type="button"
                onClick={() => commitConsent(cachingEnabled)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Save & Accept
              </button>
            ) : (
              <button
                type="button"
                onClick={() => commitConsent(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Accept All & Continue
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
