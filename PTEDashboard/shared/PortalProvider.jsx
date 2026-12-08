import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../../frontend/src/theme/themeContext';
import {
  PORTAL_DARK_MODE_KEY,
  PORTAL_DARK_REVISION_KEY,
  PORTAL_MODE_KEY,
  PORTAL_TRACK_PARAM,
  PortalContext,
} from './portalContext';

function readInitialMode() {
  try {
    const saved = localStorage.getItem(PORTAL_MODE_KEY);
    return saved === 'core' ? 'core' : 'academic';
  } catch {
    return 'academic';
  }
}

function readInitialDark(appearanceMode, modeRevision) {
  if (appearanceMode === 'force-dark') return true;
  if (appearanceMode === 'force-light') return false;
  try {
    const userRev = Number(localStorage.getItem(PORTAL_DARK_REVISION_KEY) || '0');
    if (modeRevision > userRev && (appearanceMode === 'user-dark' || appearanceMode === 'user-light')) {
      return appearanceMode === 'user-dark';
    }
    return localStorage.getItem(PORTAL_DARK_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

function syncDocumentDarkClass(isDark) {
  if (typeof document === 'undefined') return;
  const active = Boolean(isDark);
  document.documentElement.classList.toggle('dark', active);
  document.documentElement.style.colorScheme = active ? 'dark' : 'light';
}

/**
 * Persists active dashboard track ('academic' for PTE A/UKVI vs 'core' for PTE Core)
 * and dark theme across the entire website cleanly.
 */
export default function PortalProvider({ children }) {
  const { siteThemeConfig } = useTheme();
  const { pathname, search } = useLocation();
  const appearanceMode = siteThemeConfig?.appearanceMode || 'user-light';
  const modeRevision = Number(siteThemeConfig?.modeRevision) || 1;
  const appearanceLocked = appearanceMode === 'force-dark' || appearanceMode === 'force-light'
    ? appearanceMode
    : null;

  const trackParam = pathname === '/dashboard' || pathname.startsWith('/v1/')
    ? new URLSearchParams(search).get(PORTAL_TRACK_PARAM)
    : null;
  const linkedMode = trackParam === 'academic' || trackParam === 'core' ? trackParam : null;
  const [savedMode, setModeState] = useState(() => linkedMode ?? readInitialMode());
  const portalMode = linkedMode ?? savedMode;
  const [userDarkMode, setDarkState] = useState(() => readInitialDark(appearanceMode, modeRevision));
  const portalDarkMode = appearanceMode === 'force-dark'
    ? true
    : appearanceMode === 'force-light'
      ? false
      : userDarkMode;
  const requestedDarkMode = useRef(portalDarkMode);
  const lastAppliedRevisionRef = useRef(0);
  const themeTransition = useRef(null);
  const themeTimer = useRef(null);

  useEffect(() => {
    requestedDarkMode.current = portalDarkMode;
  }, [portalDarkMode]);

  useEffect(() => {
    if (appearanceMode !== 'user-dark' && appearanceMode !== 'user-light') return;
    if (lastAppliedRevisionRef.current === modeRevision) return;
    lastAppliedRevisionRef.current = modeRevision;
    try {
      const userRev = Number(localStorage.getItem(PORTAL_DARK_REVISION_KEY) || '0');
      if (modeRevision > userRev) {
        const nextDefaultDark = appearanceMode === 'user-dark';
        localStorage.setItem(PORTAL_DARK_MODE_KEY, String(nextDefaultDark));
        localStorage.setItem(PORTAL_DARK_REVISION_KEY, String(modeRevision));
        setDarkState(nextDefaultDark);
      }
    } catch {
      // Ignore storage access failures
    }
  }, [appearanceMode, modeRevision]);

  useLayoutEffect(() => {
    syncDocumentDarkClass(portalDarkMode);
  }, [portalDarkMode]);

  const setPortalMode = useCallback((nextMode) => {
    const valid = nextMode === 'core' ? 'core' : 'academic';
    setModeState(valid);
    try {
      localStorage.setItem(PORTAL_MODE_KEY, valid);
    } catch {
      // Ignore storage quota / privacy mode failures gracefully
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Keep the selected track after leaving the linked URL.
    if (linkedMode) setPortalMode(linkedMode);
  }, [linkedMode, setPortalMode]);

  const setPortalDarkMode = useCallback((nextVal) => {
    if (appearanceLocked) return;
    const previous = requestedDarkMode.current;
    const next = Boolean(typeof nextVal === 'function' ? nextVal(previous) : nextVal);
    if (next === previous) return;
    requestedDarkMode.current = next;

    try {
      localStorage.setItem(PORTAL_DARK_MODE_KEY, String(next));
      localStorage.setItem(PORTAL_DARK_REVISION_KEY, String(modeRevision));
    } catch {
      // The current tab still switches theme if storage is unavailable.
    }

    themeTransition.current?.skipTransition();
    const root = document.documentElement;
    const animate = !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const applyTheme = () => {
      if (requestedDarkMode.current === next) flushSync(() => setDarkState(next));
    };

    if (animate && typeof document.startViewTransition === 'function') {
      root.classList.add('theme-crossfade');
      const transition = document.startViewTransition(applyTheme);
      themeTransition.current = transition;
      transition.ready.catch(() => {});
      const finish = () => {
        if (themeTransition.current !== transition) return;
        themeTransition.current = null;
        root.classList.remove('theme-crossfade');
      };
      transition.finished.then(finish, finish);
      return;
    }

    if (animate) {
      root.classList.add('theme-color-transition');
      clearTimeout(themeTimer.current);
      themeTimer.current = setTimeout(() => root.classList.remove('theme-color-transition'), 220);
    }
    applyTheme();
  }, [appearanceLocked, modeRevision]);

  return (
    <PortalContext.Provider
      value={{ portalMode, setPortalMode, portalDarkMode, setPortalDarkMode, appearanceLocked }}
    >
      {children}
    </PortalContext.Provider>
  );
}
