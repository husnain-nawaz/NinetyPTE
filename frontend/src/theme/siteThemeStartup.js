import { getPortalDarkMode, readSavedAppearance } from '../../../PTEDashboard/shared/portalContext.js';
import { resolveLegacySiteThemeDefault } from '../../../backend/shared/siteThemeDefaults.js';
import { readPromotionLocation } from '../promotions/promotionLocation.js';
import { loadEventThemeDesign } from './eventThemeLoader.js';
import { applyAppearanceToDocument, applyThemeToDocument, readCachedSiteTheme, writeCachedSiteTheme } from './themeEngine.js';
import { normalizeSiteThemeConfig, resolveActiveThemeObject, resolveScheduledTheme } from './themePresets.js';

function readDocumentTheme() {
  try {
    return JSON.parse(document.getElementById('site-theme-config')?.textContent || 'null');
  } catch {
    return null;
  }
}

export async function initializeSiteTheme() {
  const pageConfig = readDocumentTheme();
  const config = normalizeSiteThemeConfig(resolveLegacySiteThemeDefault(pageConfig || readCachedSiteTheme()));
  const scheduleTime = Date.now();
  const storedTheme = resolveActiveThemeObject(config);
  const { regionalThemeCountry } = readPromotionLocation();
  const selected = resolveScheduledTheme(config, regionalThemeCountry, scheduleTime) || storedTheme;

  applyAppearanceToDocument(getPortalDarkMode(config, readSavedAppearance()));
  applyThemeToDocument(selected.tokens ? selected : storedTheme);
  if (pageConfig) writeCachedSiteTheme(config);

  let eventDesign = null;
  if (selected.isEventPreset) {
    try {
      const design = await loadEventThemeDesign(selected.id);
      applyThemeToDocument({ ...selected, tokens: design.tokens, eventDesign: design });
      eventDesign = { id: selected.id, status: 'ready', design };
    } catch {
      // The saved palette is available if a scheduled event design cannot load.
    }
  }

  return { config, scheduleTime, eventDesign, fromDocument: Boolean(pageConfig) };
}
