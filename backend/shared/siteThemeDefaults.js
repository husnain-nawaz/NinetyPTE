export const DEFAULT_THEME = {
  id: 'royal-sapphire',
  name: 'Royal Sapphire',
  description: 'Deep indigo ink paired with electric violet accents and midnight navy dark mode.',
  isDefault: true,
  isTemplate: false,
  darkBrand: {
    primary: '#6959dd',
    primaryHover: '#7062e3',
    secondary: '#6069b4',
    secondaryHover: '#686eb8',
    darkAccent: '#a69cff',
  },
  tokens: {
    primary: '#140178',
    primaryHover: '#110166',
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
};

const oceanCyanTokens = {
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

export const OCEAN_CYAN_THEME = {
  id: 'ocean-cyan',
  name: 'Ocean Cyan',
  description: 'Signature NinetyPTE aqua cyan with deep navy contrast and charcoal dark mode.',
  isTemplate: true,
  tokens: oceanCyanTokens,
};

/**
 * 3 pre-built theme templates available directly inside Super Admin.
 * Each template coordinates both Light Mode and Dark Mode across the entire website.
 */
export const PREBUILT_THEME_TEMPLATES = [
  OCEAN_CYAN_THEME,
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

export function createDefaultSiteThemeConfig() {
  return {
    activeThemeId: DEFAULT_THEME.id,
    appearanceMode: 'user-light',
    modeRevision: 1,
    activeTokens: { ...DEFAULT_THEME.tokens },
    customThemes: [],
    eventSchedules: [],
    revision: 0,
    updatedAt: null,
  };
}

export function resolveLegacySiteThemeDefault(config) {
  // The old seed has no save timestamp. Keep Ocean Cyan when it was explicitly saved.
  if (config?.activeThemeId === 'ocean-cyan' && !config.updatedAt) {
    return { ...config, activeThemeId: DEFAULT_THEME.id, activeTokens: { ...DEFAULT_THEME.tokens } };
  }
  return upgradeRoyalSapphirePalette(config);
}

export function upgradeRoyalSapphirePalette(config) {
  if (config?.activeThemeId !== DEFAULT_THEME.id || config.activeTokens?.primary?.toLowerCase?.() !== '#4f46e5') return config;
  const activeTokens = { ...config.activeTokens, primary: DEFAULT_THEME.tokens.primary };
  if (activeTokens.primaryHover?.toLowerCase?.() === '#4338ca') activeTokens.primaryHover = DEFAULT_THEME.tokens.primaryHover;
  return { ...config, activeTokens };
}
