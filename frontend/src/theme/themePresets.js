import { createDefaultSiteThemeConfig, DEFAULT_THEME, OCEAN_CYAN_THEME, PREBUILT_THEME_TEMPLATES } from '../../../backend/shared/siteThemeDefaults.js';
import { EVENT_THEME_PRESETS } from '../../../backend/shared/eventThemePresets.js';
import { APEX_PANEL_NAME } from '../../../backend/shared/apexPanel.js';
import { getActiveThemeSchedule } from '../../../backend/shared/themeSchedules.js';

export { createDefaultSiteThemeConfig, DEFAULT_THEME, EVENT_THEME_PRESETS, OCEAN_CYAN_THEME, PREBUILT_THEME_TEMPLATES };
export const DEFAULT_THEME_TOKENS = DEFAULT_THEME.tokens;

export function getRoyalSapphireDarkBrand(themeId, tokens) {
  if (themeId !== DEFAULT_THEME.id || tokens.primary !== DEFAULT_THEME_TOKENS.primary) return null;

  const { darkBrand } = DEFAULT_THEME;
  return {
    primary: darkBrand.primary,
    primaryHover: tokens.primaryHover === DEFAULT_THEME_TOKENS.primaryHover ? darkBrand.primaryHover : tokens.primaryHover,
    ...(tokens.secondary === DEFAULT_THEME_TOKENS.secondary && {
      secondary: darkBrand.secondary,
      secondaryHover: darkBrand.secondaryHover,
    }),
    darkAccent: tokens.darkAccent === DEFAULT_THEME_TOKENS.darkAccent ? darkBrand.darkAccent : tokens.darkAccent,
  };
}

export const VALID_APPEARANCE_MODES = ['user-light', 'user-dark', 'force-dark', 'force-light'];

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function normalizeHexColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeThemeTokens(rawTokens = {}, fallback = DEFAULT_THEME_TOKENS) {
  const result = {};
  for (const [key, defaultVal] of Object.entries(fallback)) {
    result[key] = normalizeHexColor(rawTokens?.[key], defaultVal);
  }
  return result;
}

export function getBuiltinThemeById(themeId) {
  if (themeId === DEFAULT_THEME.id) return DEFAULT_THEME;
  return PREBUILT_THEME_TEMPLATES.find((item) => item.id === themeId)
    || EVENT_THEME_PRESETS.find((item) => item.id === themeId)
    || null;
}

export function normalizeSiteThemeConfig(raw = {}) {
  const base = createDefaultSiteThemeConfig();
  const customThemes = Array.isArray(raw?.customThemes)
    ? raw.customThemes
        .filter((item) => item && typeof item === 'object' && item.id && item.name)
        .slice(0, 24)
        .map((item) => ({
          id: String(item.id).trim(),
          name: String(item.name).trim() || 'Custom Theme',
          description: String(item.description || '').trim(),
          isTemplate: false,
          isCustom: true,
          tokens: sanitizeThemeTokens(item.tokens, DEFAULT_THEME_TOKENS),
          updatedAt: item.updatedAt || null,
        }))
    : [];

  const activeThemeId = typeof raw?.activeThemeId === 'string' && raw.activeThemeId.trim()
    ? raw.activeThemeId.trim()
    : base.activeThemeId;

  const builtin = getBuiltinThemeById(activeThemeId);
  const customMatch = customThemes.find((item) => item.id === activeThemeId);
  const fallbackTokens = builtin?.tokens || customMatch?.tokens || DEFAULT_THEME_TOKENS;

  return {
    activeThemeId,
    appearanceMode: VALID_APPEARANCE_MODES.includes(raw?.appearanceMode)
      ? raw.appearanceMode
      : base.appearanceMode,
    modeRevision: Number.isFinite(Number(raw?.modeRevision)) && Number(raw.modeRevision) > 0
      ? Math.floor(Number(raw.modeRevision))
      : 1,
    activeTokens: sanitizeThemeTokens(raw?.activeTokens, fallbackTokens),
    customThemes,
    eventSchedules: Array.isArray(raw?.eventSchedules)
      ? raw.eventSchedules.filter((schedule) => schedule?.id && Array.isArray(schedule.countries))
      : [],
    revision: Number.isSafeInteger(raw?.revision) && raw.revision >= 0 ? raw.revision : 0,
    updatedAt: raw?.updatedAt || null,
  };
}

export function resolveActiveThemeObject(config) {
  const normalized = normalizeSiteThemeConfig(config);
  const builtin = getBuiltinThemeById(normalized.activeThemeId);
  const customMatch = normalized.customThemes.find((item) => item.id === normalized.activeThemeId);
  return {
    id: normalized.activeThemeId,
    name: builtin?.name || customMatch?.name || 'Custom Theme',
    description: builtin?.description || customMatch?.description || `Custom ${APEX_PANEL_NAME} theme`,
    isDefault: normalized.activeThemeId === DEFAULT_THEME.id,
    isTemplate: Boolean(builtin?.isTemplate),
    isEventPreset: Boolean(builtin?.isEventPreset),
    isCustom: Boolean(customMatch) || (!builtin),
    tokens: normalized.activeTokens,
  };
}

export function resolveScheduledTheme(config, country, time) {
  const schedule = getActiveThemeSchedule(config.eventSchedules, country, time);
  if (!schedule) return null;
  return getBuiltinThemeById(schedule.themeId) || config.customThemes.find(({ id }) => id === schedule.themeId);
}
