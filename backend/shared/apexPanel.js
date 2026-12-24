export const APEX_PANEL_NAME = 'ApexPanel';
export const APEX_PANEL_PATH = '/apexpanel';
export const APEX_PANEL_PROFILE_PATH = '/me/apexpanel-profile';

export function isApexPanelPath(pathname) {
  return pathname?.toLowerCase().replace(/\/+$/, '') === APEX_PANEL_PATH;
}
