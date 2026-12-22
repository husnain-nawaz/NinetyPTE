export const DEFAULT_THEME = {
  id: 'royal-sapphire',
  name: 'Royal Sapphire',
  description: 'Deep indigo ink paired with electric violet accents and midnight navy dark mode.',
  isDefault: true,
  isTemplate: false,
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
};

export function createDefaultSiteThemeConfig() {
  return {
    activeThemeId: DEFAULT_THEME.id,
    appearanceMode: 'user-light',
    modeRevision: 1,
    activeTokens: { ...DEFAULT_THEME.tokens },
    customThemes: [],
    updatedAt: null,
  };
}

export function resolveLegacySiteThemeDefault(config) {
  // The old seed has no save timestamp. Keep Ocean Cyan when it was explicitly saved.
  if (config?.activeThemeId !== 'ocean-cyan' || config.updatedAt) return config;
  return { ...config, activeThemeId: DEFAULT_THEME.id, activeTokens: { ...DEFAULT_THEME.tokens } };
}
