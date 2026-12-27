import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Eye, Globe, LayoutDashboard, LogOut, Pencil } from 'lucide-react';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { SiteSettingsEditModal } from './InlineEditModals';

/**
 * Floating control bar displayed only when a Superadmin is signed in,
 * allowing direct on-page website editing without leaving public pages.
 */
export function SuperadminEditBar() {
  const { token, user, isSuperadmin, editMode, setEditMode, clearSession } = useOrganizerAuth();
  const { settings } = useSiteSettings();
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  if (!isSuperadmin || !token || !user) return null;

  return (
    <>
      <div className="no-print fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1rem)] sm:w-[calc(100%-1.5rem)] max-w-3xl">
        <div className="stage-glass bg-[#0D0E1B]/95 border border-fuchsia-400/40 rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xl shadow-violet-950/60 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 font-semibold shrink-0">
              <Crown className="w-3 h-3" /> Superadmin
            </span>
            <span className="text-slate-300 truncate hidden sm:inline">{user.email}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditMode(!editMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold border transition-colors ${
                editMode
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10'
              }`}
            >
              {editMode ? (
                <>
                  <Pencil className="w-3.5 h-3.5" /> Live Edit: ON
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" /> Preview Mode
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-white/5 text-slate-200 border border-white/15 hover:bg-white/10"
            >
              <Globe className="w-3.5 h-3.5 text-amber-300" /> Site Text & Links
            </button>

            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold bg-white/5 text-slate-200 border border-white/15 hover:bg-white/10"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-violet-300" /> Dashboard
            </Link>

            <button
              type="button"
              onClick={clearSession}
              aria-label="Sign out of superadmin session"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-semibold bg-rose-500/15 text-rose-200 border border-rose-400/30 hover:bg-rose-500/25"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {showSettingsModal && (
        <SiteSettingsEditModal settings={settings} onClose={() => setShowSettingsModal(false)} />
      )}
    </>
  );
}
