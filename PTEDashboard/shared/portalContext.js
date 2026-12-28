import { createContext, useContext } from 'react';

export const PORTAL_MODE_KEY = 'ninetypte_portal_mode';
export const PORTAL_TRACK_PARAM = 'portalTrack';
export const PORTAL_DARK_MODE_KEY = 'ninetypte_portal_dark';
export const PORTAL_DARK_REVISION_KEY = 'ninetypte_portal_dark_revision';

export function isCorePortalHomePath(pathname) {
  return /^\/(?:v1\/core\/dashboard|core-dashboard)\/?$/i.test(pathname);
}

export function isPortalHomePath(pathname) {
  return isCorePortalHomePath(pathname) || /^\/(?:dashboard|v1\/dashboard|pte-dashboard)\/?$/i.test(pathname);
}

export function readSavedAppearance() {
  try {
    return {
      dark: localStorage.getItem(PORTAL_DARK_MODE_KEY) === 'true',
      revision: Number(localStorage.getItem(PORTAL_DARK_REVISION_KEY)) || 0,
    };
  } catch {
    return { dark: false, revision: 0 };
  }
}

export function getPortalDarkMode({ appearanceMode, modeRevision }, saved) {
  if (appearanceMode === 'force-dark') return true;
  if (appearanceMode === 'force-light') return false;
  return modeRevision > saved.revision ? appearanceMode === 'user-dark' : saved.dark;
}

export const PortalContext = createContext({
  portalMode: 'academic',
  setPortalMode: () => {},
  portalDarkMode: false,
  setPortalDarkMode: () => {},
  appearanceLocked: null,
});

/**
 * Access current portal track ('academic' | 'core'), mode setter, and portal dark theme
 * across PTEDashboard pages.
 */
export function usePortal() {
  return useContext(PortalContext);
}
