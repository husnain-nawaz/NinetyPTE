import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resolveLegacySiteThemeDefault } from '../../../backend/shared/siteThemeDefaults.js';
import { fetchSiteTheme, saveSiteTheme } from './themeApi';
import { ThemeContext } from './themeContext';
import {
  applyThemeToDocument,
  readCachedSiteTheme,
  SITE_THEME_CACHE_KEY,
  writeCachedSiteTheme,
} from './themeEngine';
import {
  createDefaultSiteThemeConfig,
  normalizeSiteThemeConfig,
  resolveActiveThemeObject,
} from './themePresets';

function readInitialConfig() {
  const cached = readCachedSiteTheme();
  return cached ? normalizeSiteThemeConfig(resolveLegacySiteThemeDefault(cached)) : createDefaultSiteThemeConfig();
}

/**
 * Loads, caches, previews, and persists the global website & dark-mode theme
 * stored in MySQL (`ui_controls` -> `site_theme`).
 */
export default function ThemeProvider({ children }) {
  const [siteThemeConfig, setSiteThemeConfig] = useState(readInitialConfig);
  const [previewTheme, setPreviewTheme] = useState(null);
  const [themeLoading, setThemeLoading] = useState(true);
  const [themeSaving, setThemeSaving] = useState(false);
  const lastFetchedAtRef = useRef(0);

  const activeTheme = useMemo(
    () => resolveActiveThemeObject(siteThemeConfig),
    [siteThemeConfig]
  );

  const effectiveTheme = previewTheme || activeTheme;

  useLayoutEffect(() => {
    applyThemeToDocument(effectiveTheme);
  }, [effectiveTheme]);

  const refreshWebsiteTheme = useCallback(async ({ signal, force = false } = {}) => {
    const now = Date.now();
    if (!force && now - lastFetchedAtRef.current < 10000) return;
    lastFetchedAtRef.current = now;
    try {
      const serverConfig = await fetchSiteTheme({ signal });
      if (signal?.aborted) return;
      setSiteThemeConfig(serverConfig);
      writeCachedSiteTheme(serverConfig);
    } catch {
      // Fallback safely to cached or default theme if API is unreachable
    } finally {
      if (!signal?.aborted) {
        setThemeLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchSiteTheme({ signal: controller.signal })
      .then((serverConfig) => {
        if (controller.signal.aborted) return;
        lastFetchedAtRef.current = Date.now();
        setSiteThemeConfig(serverConfig);
        writeCachedSiteTheme(serverConfig);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setThemeLoading(false);
      });

    const handleFocusRefresh = () => {
      if (!document.visibilityState || document.visibilityState === 'visible') {
        refreshWebsiteTheme();
      }
    };

    const handleStorageSync = (event) => {
      if (event.key === SITE_THEME_CACHE_KEY && event.newValue) {
        try {
          const parsed = normalizeSiteThemeConfig(resolveLegacySiteThemeDefault(JSON.parse(event.newValue)));
          setSiteThemeConfig(parsed);
        } catch {
          // Ignore malformed storage payload
        }
      }
    };

    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    window.addEventListener('storage', handleStorageSync);

    return () => {
      controller.abort();
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [refreshWebsiteTheme]);

  const saveWebsiteTheme = useCallback(async (nextConfig) => {
    setThemeSaving(true);
    try {
      const saved = await saveSiteTheme(nextConfig);
      lastFetchedAtRef.current = Date.now();
      setPreviewTheme(null);
      setSiteThemeConfig(saved);
      writeCachedSiteTheme(saved);
      return saved;
    } finally {
      setThemeSaving(false);
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      siteThemeConfig,
      activeTheme,
      effectiveTheme,
      previewTheme,
      themeLoading,
      themeSaving,
      setPreviewTheme,
      saveWebsiteTheme,
      refreshWebsiteTheme,
    }),
    [
      siteThemeConfig,
      activeTheme,
      effectiveTheme,
      previewTheme,
      themeLoading,
      themeSaving,
      saveWebsiteTheme,
      refreshWebsiteTheme,
    ]
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}
