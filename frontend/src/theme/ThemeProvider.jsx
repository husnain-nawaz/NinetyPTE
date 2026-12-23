import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resolveLegacySiteThemeDefault } from '../../../backend/shared/siteThemeDefaults.js';
import { getActiveThemeSchedule } from '../../../backend/shared/themeSchedules.js';
import { usePromotions } from '../promotions/promoContext';
import { fetchSiteTheme, saveSiteTheme } from './themeApi';
import { loadEventThemeDesign } from './eventThemeLoader';
import { ThemeContext } from './themeContext';
import {
  applyThemeToDocument,
  readCachedSiteTheme,
  SITE_THEME_CACHE_KEY,
  writeCachedSiteTheme,
} from './themeEngine';
import {
  createDefaultSiteThemeConfig,
  getBuiltinThemeById,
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
  const { regionalThemeCountry } = usePromotions();
  const [siteThemeConfig, setSiteThemeConfig] = useState(readInitialConfig);
  const [previewTheme, setPreviewTheme] = useState(null);
  const [eventDesignState, setEventDesignState] = useState(null);
  const [themeLoading, setThemeLoading] = useState(true);
  const [themeSaving, setThemeSaving] = useState(false);
  const [scheduleTime, setScheduleTime] = useState(Date.now);
  const lastFetchedAtRef = useRef(0);
  const refreshRequestRef = useRef(null);
  const lastRevisionRef = useRef(-1);

  const storedTheme = useMemo(
    () => resolveActiveThemeObject(siteThemeConfig),
    [siteThemeConfig]
  );

  const { eventSchedules, customThemes } = siteThemeConfig;
  const activeSchedule = getActiveThemeSchedule(eventSchedules, regionalThemeCountry, scheduleTime);
  const scheduledTheme = activeSchedule && (
    getBuiltinThemeById(activeSchedule.themeId) || customThemes.find((theme) => theme.id === activeSchedule.themeId)
  );
  const selectedTheme = previewTheme || scheduledTheme || storedTheme;
  const eventId = selectedTheme.isEventPreset ? selectedTheme.id : null;
  const selectedEventDesign = eventId && eventDesignState?.id === eventId ? eventDesignState : null;
  const eventDesignStatus = eventId ? selectedEventDesign?.status || 'loading' : null;
  const effectiveTheme = useMemo(() => {
    if (!eventId) return selectedTheme;
    const design = selectedEventDesign?.design;
    if (!design) return selectedTheme.tokens ? selectedTheme : storedTheme;
    // The saved palette provides initial colors while the current preset loads.
    return { ...selectedTheme, tokens: design.tokens, eventDesign: design };
  }, [eventId, selectedEventDesign, selectedTheme, storedTheme]);
  const activeTheme = effectiveTheme.id === storedTheme.id && effectiveTheme.eventDesign ? effectiveTheme : storedTheme;

  useEffect(() => {
    if (!eventId) return;
    let current = true;
    loadEventThemeDesign(eventId).then(
      (design) => {
        if (current) setEventDesignState({ id: eventId, status: 'ready', design });
      },
      () => {
        if (current) setEventDesignState({ id: eventId, status: 'error' });
      }
    );
    return () => { current = false; };
  }, [eventId]);

  useLayoutEffect(() => {
    applyThemeToDocument(effectiveTheme);
  }, [effectiveTheme]);

  useEffect(() => {
    let nextChange = Infinity;
    for (const schedule of eventSchedules) {
      if (!schedule.enabled) continue;
      for (const boundary of [Date.parse(schedule.startsAt), Date.parse(schedule.endsAt)]) {
        if (boundary > scheduleTime && boundary < nextChange) nextChange = boundary;
      }
    }
    if (!Number.isFinite(nextChange)) return;

    const timer = window.setTimeout(() => setScheduleTime(Date.now()), Math.min(2_147_483_647, Math.max(0, nextChange - Date.now())));
    return () => window.clearTimeout(timer);
  }, [eventSchedules, scheduleTime]);

  const acceptConfig = useCallback((config) => {
    if (config.revision < lastRevisionRef.current) return false;
    lastRevisionRef.current = config.revision;
    setSiteThemeConfig(config);
    setScheduleTime(Date.now());
    return true;
  }, []);

  const refreshWebsiteTheme = useCallback(async ({ signal, force = false } = {}) => {
    const now = Date.now();
    if (signal?.aborted || (!force && (refreshRequestRef.current || now - lastFetchedAtRef.current < 10000))) return;
    refreshRequestRef.current?.abort();
    const request = new AbortController();
    refreshRequestRef.current = request;
    const requestSignal = signal ? AbortSignal.any([signal, request.signal]) : request.signal;
    lastFetchedAtRef.current = now;
    try {
      const serverConfig = await fetchSiteTheme({ signal: requestSignal });
      if (requestSignal.aborted) return;
      if (acceptConfig(serverConfig)) writeCachedSiteTheme(serverConfig);
    } catch {
      // Fallback safely to cached or default theme if API is unreachable
    } finally {
      if (refreshRequestRef.current === request) {
        refreshRequestRef.current = null;
        if (!requestSignal.aborted) setThemeLoading(false);
      }
    }
  }, [acceptConfig]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) refreshWebsiteTheme({ signal: controller.signal, force: true });
    });

    const handleFocusRefresh = () => {
      if (!document.visibilityState || document.visibilityState === 'visible') {
        setScheduleTime(Date.now());
        refreshWebsiteTheme({ signal: controller.signal });
      }
    };

    const handleStorageSync = (event) => {
      if (event.key === SITE_THEME_CACHE_KEY && event.newValue) {
        try {
          const parsed = normalizeSiteThemeConfig(resolveLegacySiteThemeDefault(JSON.parse(event.newValue)));
          acceptConfig(parsed);
        } catch {
          // Ignore malformed storage payload
        }
      }
    };

    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    window.addEventListener('storage', handleStorageSync);
    const refreshTimer = window.setInterval(handleFocusRefresh, 60_000);

    return () => {
      controller.abort();
      refreshRequestRef.current?.abort();
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [acceptConfig, refreshWebsiteTheme]);

  const saveWebsiteTheme = useCallback(async (nextConfig) => {
    setThemeSaving(true);
    try {
      const saved = await saveSiteTheme(nextConfig);
      lastFetchedAtRef.current = Date.now();
      setPreviewTheme(null);
      if (acceptConfig(saved)) writeCachedSiteTheme(saved);
      return saved;
    } catch (error) {
      if (error.status === 409) await refreshWebsiteTheme({ force: true });
      throw error;
    } finally {
      setThemeSaving(false);
    }
  }, [acceptConfig, refreshWebsiteTheme]);

  const contextValue = useMemo(
    () => ({
      siteThemeConfig,
      activeTheme,
      effectiveTheme,
      previewTheme,
      eventDesignStatus,
      themeLoading,
      themeSaving,
      scheduleTime,
      setPreviewTheme,
      saveWebsiteTheme,
      refreshWebsiteTheme,
    }),
    [
      siteThemeConfig,
      activeTheme,
      effectiveTheme,
      previewTheme,
      eventDesignStatus,
      themeLoading,
      themeSaving,
      scheduleTime,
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
