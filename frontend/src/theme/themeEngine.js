import { DEFAULT_THEME, DEFAULT_THEME_TOKENS, getRoyalSapphireDarkBrand, normalizeHexColor, OCEAN_CYAN_THEME } from './themePresets';

export const SITE_THEME_CACHE_KEY = 'ninetypte_site_theme_v1';

const TAILWIND_SCALE_KEYS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const appearanceFrames = new WeakMap();
const darkBrandThemes = new WeakMap();
const eventStyles = new WeakMap();

function hexToRgb(hex) {
  const clean = normalizeHexColor(hex, '#00c2cb').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function contrastingText({ r, g, b }) {
  const [red, green, blue] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function mixHex(hexA, hexB, weightA = 0.5) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex({
    r: a.r * w + b.r * (1 - w),
    g: a.g * w + b.g * (1 - w),
    b: a.b * w + b.b * (1 - w),
  });
}

function buildShadeScale(baseHex, hoverHex, darkAccentHex) {
  return {
    50: mixHex(baseHex, '#ffffff', 0.08),
    100: mixHex(baseHex, '#ffffff', 0.16),
    200: mixHex(baseHex, '#ffffff', 0.32),
    300: darkAccentHex ? mixHex(darkAccentHex, '#ffffff', 0.72) : mixHex(baseHex, '#ffffff', 0.52),
    400: darkAccentHex || mixHex(baseHex, '#ffffff', 0.78),
    500: baseHex,
    600: hoverHex || mixHex(baseHex, '#000000', 0.85),
    700: mixHex(baseHex, '#000000', 0.72),
    800: mixHex(baseHex, '#000000', 0.56),
    900: mixHex(baseHex, '#000000', 0.4),
    950: mixHex(baseHex, '#000000', 0.25),
  };
}

function tokensDifferFromOceanCyan(tokens, keys) {
  const baseline = OCEAN_CYAN_THEME.tokens;
  return keys.some(
    (key) => normalizeHexColor(tokens?.[key], baseline[key]) !== baseline[key]
  );
}

/**
 * Applies all theme CSS variables and dataset flags to `document.documentElement`
 * so changes reflect instantaneously across public pages, student portal, and Super Admin.
 */
export function applyThemeToDocument(themeLike, targetDocument = globalThis.document) {
  const root = targetDocument?.documentElement;
  if (!root) return;
  const themeId = themeLike?.id || DEFAULT_THEME.id;
  const baseTokens = { ...DEFAULT_THEME_TOKENS, ...(themeLike?.tokens || {}) };
  const royalDarkBrand = getRoyalSapphireDarkBrand(themeId, baseTokens);
  const eventDesign = themeLike?.eventDesign;
  const darkBrand = royalDarkBrand || eventDesign?.darkBrand;
  const useDarkBrand = Boolean(darkBrand && root.classList.contains('dark'));
  const tokens = useDarkBrand ? { ...baseTokens, ...darkBrand } : baseTokens;

  if (darkBrand) darkBrandThemes.set(root, themeLike || DEFAULT_THEME);
  else darkBrandThemes.delete(root);

  const previousEventStyles = eventStyles.get(root);
  if (previousEventStyles !== eventDesign?.styles) {
    for (const name of Object.keys(previousEventStyles || {})) root.style.removeProperty(name);
    if (eventDesign) {
      for (const [name, value] of Object.entries(eventDesign.styles)) root.style.setProperty(name, value);
      eventStyles.set(root, eventDesign.styles);
    } else {
      eventStyles.delete(root);
    }
  }

  const primaryRgb = hexToRgb(tokens.primary);
  const secondaryRgb = hexToRgb(tokens.secondary);
  const darkAccentRgb = hexToRgb(tokens.darkAccent);
  const scale = buildShadeScale(tokens.primary, tokens.primaryHover, tokens.darkAccent);
  const secondaryHover = (useDarkBrand && darkBrand.secondaryHover) || mixHex(tokens.secondary, '#000000', 0.86);

  const lightBrandKeys = [
    'primary',
    'primaryHover',
    'secondary',
    'accentSoft',
    'navbarFrom',
    'navbarVia',
    'navbarTo',
    'lightBg',
    'lightSurface',
  ];
  const darkKeys = [
    'darkCanvas',
    'darkSurface',
    'darkElevated',
    'darkBorder',
    'darkText',
    'darkMutedText',
    'darkAccent',
  ];

  const isCustomBrand = themeId !== OCEAN_CYAN_THEME.id || tokensDifferFromOceanCyan(tokens, lightBrandKeys);
  const isCustomDark = themeId !== OCEAN_CYAN_THEME.id || tokensDifferFromOceanCyan(tokens, darkKeys);

  root.dataset.themeId = themeId;
  root.toggleAttribute('data-royal-sapphire-dark', Boolean(royalDarkBrand && useDarkBrand));
  if (eventDesign) {
    root.dataset.eventTheme = themeId;
    root.dataset.eventLayout = eventDesign.layout;
  } else {
    delete root.dataset.eventTheme;
    delete root.dataset.eventLayout;
  }
  if (isCustomBrand) {
    root.dataset.customTheme = 'true';
  } else {
    delete root.dataset.customTheme;
  }

  if (isCustomDark) {
    root.dataset.customDark = 'true';
  } else {
    delete root.dataset.customDark;
  }

  const vars = {
    '--theme-primary': tokens.primary,
    '--theme-primary-hover': tokens.primaryHover,
    '--theme-primary-ink': useDarkBrand ? tokens.darkAccent : tokens.primary,
    '--theme-on-primary': contrastingText(primaryRgb),
    '--theme-on-primary-hover': contrastingText(hexToRgb(tokens.primaryHover)),
    '--theme-primary-soft': scale[50],
    '--theme-primary-mid': scale[300],
    '--theme-primary-light': scale[400],
    '--theme-primary-rgb': `${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}`,
    '--theme-secondary': tokens.secondary,
    '--theme-secondary-hover': secondaryHover,
    '--theme-on-secondary': contrastingText(secondaryRgb),
    '--theme-on-secondary-hover': contrastingText(hexToRgb(secondaryHover)),
    '--theme-secondary-rgb': `${secondaryRgb.r}, ${secondaryRgb.g}, ${secondaryRgb.b}`,
    '--theme-accent-soft': tokens.accentSoft,
    '--theme-navbar-from': tokens.navbarFrom,
    '--theme-navbar-via': tokens.navbarVia,
    '--theme-navbar-to': tokens.navbarTo,
    '--theme-light-bg': tokens.lightBg,
    '--theme-light-surface': tokens.lightSurface,
    '--theme-dark-canvas': tokens.darkCanvas,
    '--theme-dark-surface': tokens.darkSurface,
    '--theme-dark-elevated': tokens.darkElevated,
    '--theme-dark-muted': mixHex(tokens.darkElevated, tokens.darkBorder, 0.55),
    '--theme-dark-hover': mixHex(tokens.darkElevated, '#ffffff', 0.92),
    '--theme-dark-border': tokens.darkBorder,
    '--theme-dark-text': tokens.darkText,
    '--theme-dark-text-strong': '#ffffff',
    '--theme-dark-muted-text': tokens.darkMutedText,
    '--theme-dark-accent': tokens.darkAccent,
    '--theme-dark-accent-rgb': `${darkAccentRgb.r}, ${darkAccentRgb.g}, ${darkAccentRgb.b}`,
  };

  for (const [prop, value] of Object.entries(vars)) {
    root.style.setProperty(prop, value);
  }

  if (isCustomBrand) {
    root.style.setProperty('--color-practice-accent', tokens.primary);
    for (const step of TAILWIND_SCALE_KEYS) {
      root.style.setProperty(`--color-cyan-${step}`, scale[step]);
      root.style.setProperty(`--color-teal-${step}`, scale[step]);
    }
    root.style.setProperty('--color-sky-500', tokens.navbarTo);
    root.style.setProperty('--color-sky-600', tokens.navbarVia);
    root.style.setProperty('--color-sky-700', tokens.secondary);
  } else {
    root.style.removeProperty('--color-practice-accent');
    for (const step of TAILWIND_SCALE_KEYS) {
      root.style.removeProperty(`--color-cyan-${step}`);
      root.style.removeProperty(`--color-teal-${step}`);
    }
    root.style.removeProperty('--color-sky-500');
    root.style.removeProperty('--color-sky-600');
    root.style.removeProperty('--color-sky-700');
  }
}

export function applyAppearanceToDocument(isDark, targetDocument = globalThis.document) {
  const root = targetDocument?.documentElement;
  if (!root) return;
  const nextDark = Boolean(isDark);
  const changed = root.classList.contains('dark') !== nextDark;
  const view = targetDocument.defaultView;
  if (changed && view) {
    // Commit the new palette before individual components can animate their colors.
    const frame = appearanceFrames.get(root);
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    root.classList.add('theme-switching');
    appearanceFrames.set(root, view.requestAnimationFrame(() => {
      appearanceFrames.set(root, view.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
        appearanceFrames.delete(root);
      }));
    }));
  }
  root.classList.toggle('dark', nextDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';
  const darkBrandTheme = darkBrandThemes.get(root);
  if (changed && darkBrandTheme) applyThemeToDocument(darkBrandTheme, targetDocument);
}

export function readCachedSiteTheme() {
  try {
    const raw = localStorage.getItem(SITE_THEME_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function writeCachedSiteTheme(config) {
  try {
    localStorage.setItem(SITE_THEME_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}
