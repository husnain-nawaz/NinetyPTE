import { createContext, useContext } from 'react';

export const PORTAL_MODE_KEY = 'ninetypte_portal_mode';
export const PORTAL_TRACK_PARAM = 'portalTrack';
export const PORTAL_DARK_MODE_KEY = 'ninetypte_portal_dark';
export const PORTAL_DARK_REVISION_KEY = 'ninetypte_portal_dark_revision';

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
