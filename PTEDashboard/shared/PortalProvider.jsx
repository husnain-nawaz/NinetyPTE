import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  PORTAL_DARK_MODE_KEY,
  PORTAL_MODE_KEY,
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

function readInitialDark() {
  try {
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
  const [portalMode, setModeState] = useState(readInitialMode);
  const [portalDarkMode, setDarkState] = useState(readInitialDark);
  const requestedDarkMode = useRef(portalDarkMode);
  const themeTransition = useRef(null);
  const themeTimer = useRef(null);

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

  const setPortalDarkMode = useCallback((nextVal) => {
    const previous = requestedDarkMode.current;
    const next = Boolean(typeof nextVal === 'function' ? nextVal(previous) : nextVal);
    if (next === previous) return;
    requestedDarkMode.current = next;

    try {
      localStorage.setItem(PORTAL_DARK_MODE_KEY, String(next));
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
  }, []);

  return (
    <PortalContext.Provider
      value={{ portalMode, setPortalMode, portalDarkMode, setPortalDarkMode }}
    >
      {children}
    </PortalContext.Provider>
  );
}
