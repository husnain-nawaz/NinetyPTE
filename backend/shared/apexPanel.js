export const APEX_PANEL_NAME = 'ApexPanel';
export const APEX_PANEL_PATH = '/apexpanel';
export const LEGACY_APEX_PANEL_PATHS = ['/super-dashboard', '/superadmin'];

export function isApexPanelPath(pathname) {
  const path = pathname?.toLowerCase().replace(/\/+$/, '');
  return path === APEX_PANEL_PATH || LEGACY_APEX_PANEL_PATHS.includes(path);
}
