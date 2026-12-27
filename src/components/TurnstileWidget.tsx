import { useEffect, useRef, useState } from 'react';
import { fetchTurnstileSiteKey } from '../lib/supabasePublic';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Turnstile script.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Turnstile script.'));
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

interface TurnstileWidgetProps {
  onTokenChange: (token: string) => void;
  resetSignal?: number;
  className?: string;
}

/**
 * Explicit Cloudflare Turnstile widget that fetches the configured site key,
 * notifies the parent on token issuance/expiry, and resets cleanly after use.
 */
export function TurnstileWidget({ onTokenChange, resetSignal = 0, className = '' }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbackRef = useRef(onTokenChange);
  callbackRef.current = onTokenChange;

  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchTurnstileSiteKey().then((key) => {
      if (active) setSiteKey(key);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    let mounted = true;

    loadTurnstileScript()
      .then(() => {
        if (!mounted || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore cleanup failures
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => callbackRef.current(token),
          'expired-callback': () => callbackRef.current(''),
          'error-callback': () => callbackRef.current(''),
        });
      })
      .catch(() => {
        if (mounted) {
          setLoadError('Unable to load human verification widget. Please refresh and try again.');
        }
      });

    return () => {
      mounted = false;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failures
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      callbackRef.current('');
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset failures
      }
    }
  }, [resetSignal]);

  if (siteKey === '') {
    return (
      <div
        role="alert"
        className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200"
      >
        Human verification is unavailable until VITE_TURNSTILE_SITE_KEY is configured.
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200"
      >
        {loadError}
      </div>
    );
  }

  return (
    <div className={`max-w-full overflow-x-auto ${className}`}>
      <div ref={containerRef} className="min-h-[65px]" />
    </div>
  );
}
