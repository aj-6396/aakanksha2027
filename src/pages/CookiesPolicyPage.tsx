import { useEffect, useState } from 'react';
import { CheckCircle2, Cookie, Database, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  CONSENT_EVENT_NAME,
  ConsentPreferences,
  getStoredConsent,
  openConsentPrompt,
  resetStoredConsent,
} from '../lib/consent';

export function CookiesPolicyPage() {
  const [consent, setConsent] = useState<ConsentPreferences | null>(() => getStoredConsent());

  useEffect(() => {
    const sync = () => setConsent(getStoredConsent());
    window.addEventListener(CONSENT_EVENT_NAME, sync);
    return () => window.removeEventListener(CONSENT_EVENT_NAME, sync);
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 border-b border-white/10 pb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">
          <Cookie className="w-3.5 h-3.5 text-amber-300" />
          Effective Version 2027-01
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          Cookies, Local Storage & Caching Policy
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          This policy explains how the AAKANKSHA 2027 portal uses essential cookies, local browser storage, and HTTP caching to deliver fast page loads while keeping live festival data synchronized with Supabase.
        </p>
      </div>

      {/* Live Consent Status Box */}
      <div className="stage-glass rounded-2xl border border-amber-400/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Your Current Consent Status
          </p>
          {consent ? (
            <>
              <p className="text-sm font-semibold text-white inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Accepted Privacy Policy, Terms & Cookies ({consent.cachingAndPreferences ? 'All Caching & Preferences Enabled' : 'Essential Only'})
              </p>
              <p className="text-xs text-slate-400">
                Policy v{consent.policyVersion} · Recorded on {new Date(consent.acceptedAt).toLocaleString()}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-300">
              You have not recorded your cookie & policy preference yet on this browser.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openConsentPrompt()}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 transition-colors"
          >
            {consent ? 'Manage Preferences' : 'Review & Accept'}
          </button>
          {consent && (
            <button
              type="button"
              onClick={() => resetStoredConsent()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="space-y-8 text-sm text-slate-300 leading-relaxed">
        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">1. Categories of Cookies & Browser Storage</h2>
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <p className="font-semibold text-white">A. Strictly Necessary & Security Verification (Always Active)</p>
              <p className="text-xs text-slate-400">
                Storage key / Cookie: <code className="text-amber-300">aakanksha_consent_v1</code> (180 days, <code className="text-slate-300">SameSite=Lax</code>), plus Cloudflare Turnstile security verification challenges on registration, contact, and organizer sign-in forms. Organizer sessions use signed tokens held only in browser memory (never saved to persistent storage).
              </p>
            </div>
            <div className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <p className="font-semibold text-white">B. Performance Caching & UI Preferences (Optional)</p>
              <p className="text-xs text-slate-400">
                Remembers interface convenience selections (such as your last browsed event category or schedule tab in <code className="text-amber-300">aakanksha_ui_prefs</code> inside <code className="text-amber-300">localStorage</code>) and enables fast repeat loads of images and bundled assets. We do <strong>not</strong> use advertising trackers, cross-site profiling pixels, or third-party ad cookies.
              </p>
            </div>
          </div>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
            <Database className="w-5 h-5 text-violet-400" />
            2. HTTP Caching Architecture (Fast Media + Live Data)
          </h2>
          <p>
            Our servers and CDN enforce explicit cache policies tailored by resource type so you get instant asset loads without ever seeing outdated registration statuses or team changes:
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-slate-300">
            <li>
              <strong className="text-white">Fingerprinted App Bundles (<code className="text-amber-300">/assets/*</code>):</strong> Cached with <code className="text-amber-300">public, max-age=31536000, immutable</code> since filenames change on every build.
            </li>
            <li>
              <strong className="text-white">Gallery, Team & Event Photos (<code className="text-amber-300">/img/*</code>):</strong> Cached for 7 days (<code className="text-amber-300">public, max-age=604800, stale-while-revalidate=86400</code>).
            </li>
            <li>
              <strong className="text-white">Brochure PDF (<code className="text-amber-300">/assets/aistudio/*</code>):</strong> Cached for 24 hours (<code className="text-amber-300">public, max-age=86400, stale-while-revalidate=604800</code>).
            </li>
            <li>
              <strong className="text-white">Live Database APIs (<code className="text-amber-300">/api/*</code>) & HTML Entry (<code className="text-amber-300">index.html</code>):</strong> Never cached stale (<code className="text-amber-300">no-store</code> on APIs, <code className="text-amber-300">no-cache, must-revalidate</code> on HTML), paired with Supabase Realtime updates.
            </li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">3. Managing Browser Cookies</h2>
          <p>
            You can clear or block cookies in your browser settings at any time, or click <strong>Manage Preferences</strong> above to switch between full performance caching and essential-only storage.
          </p>
        </section>
      </div>
    </div>
  );
}
