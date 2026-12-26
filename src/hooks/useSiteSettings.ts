import { useCallback, useEffect, useState } from 'react';

export interface SiteSettings {
  datesBadge: string;
  heroTagline: string;
  scheduleSubtitle: string;
  registrationBanner: string;
  showRegistrationBanner: boolean;
  brochureUrl: string;
  contactEmail: string;
  contactPhones: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  datesBadge: 'Dates To Be Announced',
  heroTagline: 'Reverberating talents since 1995 — Spread the Colors of Diversity!',
  scheduleSubtitle:
    'Audition rounds at New Lecture Theatre Complex · Carnival & Finals at Swatantrata Bhawan · Dates To Be Announced.',
  registrationBanner:
    'Event registration forms are currently closed and will open individually soon. Please review the official rules meanwhile.',
  showRegistrationBanner: true,
  brochureUrl: '/assets/aistudio/AAKANSHA_2026-Brochure_dba811fe.pdf',
  contactEmail: 'isc.aakanksha@bhu.ac.in',
  contactPhones: '+91 9807007464 / +91 9955882269',
};

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) return;
      const data = (await res.json()) as { settings?: Partial<SiteSettings> };
      if (data?.settings) {
        setSettings((prev) => ({ ...prev, ...data.settings }));
      }
    } catch {
      // Keep default site settings
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { settings, refresh };
}
