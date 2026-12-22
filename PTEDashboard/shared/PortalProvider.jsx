import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../../frontend/src/theme/themeContext';
import { applyAppearanceToDocument } from '../../frontend/src/theme/themeEngine';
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

function readSavedAppearance() {
  try {
    return {
      dark: localStorage.getItem(PORTAL_DARK_MODE_KEY) === 'true',
      revision: Number(localStorage.getItem(PORTAL_DARK_REVISION_KEY)) || 0,
    };
  } catch {
    return { dark: false, revision: 0 };
  }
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
  const scoringRoute = /^\/v1\/(core\/)?(?:practice|mock-test|mock-tests)(?:\/|$)/.exec(pathname);
  const explicitTrack = trackParam === 'academic' || trackParam === 'core' ? trackParam : null;
  const linkedMode = scoringRoute?.[1] ? 'core' : explicitTrack ?? (scoringRoute ? 'academic' : null);
  const [savedMode, setModeState] = useState(() => linkedMode ?? readInitialMode());
  const portalMode = linkedMode ?? savedMode;
  const [savedAppearance, setSavedAppearance] = useState(readSavedAppearance);
  if (!appearanceLocked && modeRevision > savedAppearance.revision) {
    setSavedAppearance({ dark: appearanceMode === 'user-dark', revision: modeRevision });
  }
  const portalDarkMode = appearanceLocked ? appearanceLocked === 'force-dark' : savedAppearance.dark;
  const appearanceRequest = useRef(null);
  const themeTransition = useRef(null);

  useEffect(() => {
    if (!savedAppearance.revision) return;
    try {
      localStorage.setItem(PORTAL_DARK_MODE_KEY, String(savedAppearance.dark));
      localStorage.setItem(PORTAL_DARK_REVISION_KEY, String(savedAppearance.revision));
    } catch {
      // The current tab still switches appearance when storage is unavailable.
    }
  }, [savedAppearance]);

  useLayoutEffect(() => () => {
    appearanceRequest.current = null;
    themeTransition.current?.skipTransition();
  }, [appearanceLocked, modeRevision]);

  useLayoutEffect(() => {
    applyAppearanceToDocument(portalDarkMode);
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
    const previous = appearanceRequest.current?.dark ?? portalDarkMode;
    const next = Boolean(typeof nextVal === 'function' ? nextVal(previous) : nextVal);
    if (next === previous) return;
    const request = { dark: next, revision: modeRevision };
    appearanceRequest.current = request;

    themeTransition.current?.skipTransition();
    const root = document.documentElement;
    const animate = !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const applyTheme = () => {
      if (appearanceRequest.current !== request) return;
      appearanceRequest.current = null;
      flushSync(() => setSavedAppearance(request));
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

    applyTheme();
  }, [appearanceLocked, modeRevision, portalDarkMode]);

  return (
    <PortalContext.Provider
      value={{ portalMode, setPortalMode, portalDarkMode, setPortalDarkMode, appearanceLocked }}
    >
      {children}
    </PortalContext.Provider>
  );
}
