export const DEFAULT_THEME_TOKENS = {
  primary: '#00c2cb',
  primaryHover: '#00a8b5',
  secondary: '#0b4a7b',
  accentSoft: '#e6f9f8',
  navbarFrom: '#1e40af',
  navbarVia: '#0284c7',
  navbarTo: '#06b6d4',
  lightBg: '#f8fafc',
  lightSurface: '#ffffff',
  darkCanvas: '#090b0f',
  darkSurface: '#14171c',
  darkElevated: '#181c23',
  darkBorder: '#252b37',
  darkText: '#f1f5f9',
  darkMutedText: '#94a3b8',
  darkAccent: '#38bdf8',
};

export const DEFAULT_THEME = {
  id: 'ocean-cyan',
  name: 'Ocean Cyan (Default)',
  description: 'Signature NinetyPTE aqua cyan with deep navy contrast and charcoal dark mode.',
  isDefault: true,
  isTemplate: false,
  tokens: { ...DEFAULT_THEME_TOKENS },
};

/**
 * 3 pre-built theme templates available directly inside Super Admin.
 * Each template coordinates both Light Mode and Dark Mode across the entire website.
 */
export const PREBUILT_THEME_TEMPLATES = [
  {
    id: 'royal-sapphire',
    name: 'Royal Sapphire',
    description: 'Deep indigo ink paired with electric violet accents and midnight navy dark mode.',
    isTemplate: true,
    tokens: {
      primary: '#4f46e5',
      primaryHover: '#4338ca',
      secondary: '#1e1b4b',
      accentSoft: '#eef2ff',
      navbarFrom: '#1e1b4b',
      navbarVia: '#3730a3',
      navbarTo: '#0ea5e9',
      lightBg: '#f6f7fb',
      lightSurface: '#ffffff',
      darkCanvas: '#080b14',
      darkSurface: '#101526',
      darkElevated: '#171e34',
      darkBorder: '#283354',
      darkText: '#f8fafc',
      darkMutedText: '#94a3b8',
      darkAccent: '#818cf8',
    },
  },
  {
    id: 'emerald-mint',
    name: 'Emerald Forest',
    description: 'Fresh emerald buttons and jade highlights with deep obsidian forest dark surfaces.',
    isTemplate: true,
    tokens: {
      primary: '#10b981',
      primaryHover: '#059669',
      secondary: '#064e3b',
      accentSoft: '#ecfdf5',
      navbarFrom: '#064e3b',
      navbarVia: '#047857',
      navbarTo: '#14b8a6',
      lightBg: '#f4fbf8',
      lightSurface: '#ffffff',
      darkCanvas: '#070d0b',
      darkSurface: '#0f1a16',
      darkElevated: '#152520',
      darkBorder: '#233c34',
      darkText: '#f0fdf4',
      darkMutedText: '#94a3b8',
      darkAccent: '#34d399',
    },
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    description: 'Energetic coral-amber palette with rich espresso-dark surfaces and warm highlights.',
    isTemplate: true,
    tokens: {
      primary: '#f97316',
      primaryHover: '#ea580c',
      secondary: '#7c2d12',
      accentSoft: '#fff7ed',
      navbarFrom: '#7c2d12',
      navbarVia: '#c2410c',
      navbarTo: '#f59e0b',
      lightBg: '#fdfaf7',
      lightSurface: '#ffffff',
      darkCanvas: '#110a08',
      darkSurface: '#1b120f',
      darkElevated: '#251915',
      darkBorder: '#3c2922',
      darkText: '#fff7ed',
      darkMutedText: '#cbd5e1',
      darkAccent: '#fb923c',
    },
  },
];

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
  return PREBUILT_THEME_TEMPLATES.find((item) => item.id === themeId) || null;
}

export function createDefaultSiteThemeConfig() {
  return {
    activeThemeId: DEFAULT_THEME.id,
    appearanceMode: 'user-light',
    modeRevision: 1,
    activeTokens: { ...DEFAULT_THEME_TOKENS },
    customThemes: [],
    updatedAt: null,
  };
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
    description: builtin?.description || customMatch?.description || 'Custom Super Admin theme',
    isDefault: normalized.activeThemeId === DEFAULT_THEME.id,
    isTemplate: Boolean(builtin?.isTemplate),
    isCustom: Boolean(customMatch) || (!builtin),
    tokens: normalized.activeTokens,
  };
}
