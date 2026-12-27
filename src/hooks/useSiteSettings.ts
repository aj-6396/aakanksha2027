import { useCallback, useEffect, useState } from 'react';
import { fetchLiveSiteSettings, subscribeLiveTables } from '../lib/supabasePublic';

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
  brochureUrl: '',
  contactEmail: 'isc.aakanksha@bhu.ac.in',
  contactPhones:
    'Rohan Raj (+91 7488433925), Vinay Kumar Maurya (+91 8303557953), Aman Narwar (+91 6378050013), Shubham Kumar Gond (+91 7275480679)',
};

export function parseHelplineContacts(raw: string): { label: string; telHref?: string }[] {
  return raw
    .split(/[,\n]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const digits = entry.replace(/[^\d+]/g, '');
      return {
        label: entry,
        telHref: digits.length >= 10 ? `tel:${digits}` : undefined,
      };
    });
}

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const refresh = useCallback(async () => {
    const live = await fetchLiveSiteSettings();
    if (live) {
      setSettings((prev) => ({ ...prev, ...live }));
    }
  }, []);

  useEffect(() => {
    refresh();
    return subscribeLiveTables(['site_settings'], refresh);
  }, [refresh]);

  return { settings, refresh };
}
