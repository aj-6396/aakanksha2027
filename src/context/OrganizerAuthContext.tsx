import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { OrganizerProfile } from '../components/admin/AdminAuthGate';

interface OrganizerAuthContextValue {
  token: string | null;
  user: OrganizerProfile | null;
  isSuperadmin: boolean;
  editMode: boolean;
  setEditMode: (enabled: boolean) => void;
  setSession: (token: string, user: OrganizerProfile) => void;
  clearSession: () => void;
}

const OrganizerAuthContext = createContext<OrganizerAuthContextValue | null>(null);

/**
 * Holds the signed-in organizer token and profile solely in React memory
 * across all routes so an authenticated Superadmin can edit public pages
 * directly without visiting the dashboard first.
 */
export function OrganizerAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<OrganizerProfile | null>(null);
  const [editMode, setEditModeState] = useState(true);

  const setSession = useCallback((nextToken: string, nextUser: OrganizerProfile) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextUser.role === 'superadmin') {
      setEditModeState(true);
    }
  }, []);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const setEditMode = useCallback((enabled: boolean) => {
    setEditModeState(enabled);
  }, []);

  const isSuperadmin = Boolean(token && user?.role === 'superadmin');

  const value = useMemo<OrganizerAuthContextValue>(
    () => ({
      token,
      user,
      isSuperadmin,
      editMode: isSuperadmin ? editMode : false,
      setEditMode,
      setSession,
      clearSession,
    }),
    [token, user, isSuperadmin, editMode, setEditMode, setSession, clearSession]
  );

  return <OrganizerAuthContext.Provider value={value}>{children}</OrganizerAuthContext.Provider>;
}

export function useOrganizerAuth() {
  const ctx = useContext(OrganizerAuthContext);
  if (!ctx) {
    throw new Error('useOrganizerAuth must be used inside OrganizerAuthProvider.');
  }
  return ctx;
}
