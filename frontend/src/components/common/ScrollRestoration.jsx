import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const STORAGE_KEY = 'ninetypte_scroll_positions_v1';
const MAX_SAVED_ENTRIES = 60;
const RESTORE_TIMEOUT_MS = 5000;
const SCROLL_KEYS = new Set([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']);

function getEntryKey({ pathname, search, hash }, key) {
  return `${key}:${pathname}${search}${hash}`;
}

const initialEntryKey = getEntryKey(window.location, window.history.state?.key || 'default');
const navigation = window.performance.getEntriesByType('navigation')[0]?.type;
const restoredDocument = navigation === 'reload' || navigation === 'back_forward';
let hasNavigated = false;

function readPositions() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function savePosition(key, position) {
  if (!Number.isFinite(position)) return;
  try {
    const positions = readPositions();
    delete positions[key];
    positions[key] = position;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(Object.entries(positions).slice(-MAX_SAVED_ENTRIES))));
  } catch {
    // Scrolling works for the current page when session storage is unavailable.
  }
}

function restoreScroll(targetDocument, position, onRestored) {
  const viewport = targetDocument.defaultView;
  const scrollArea = targetDocument.scrollingElement || targetDocument.documentElement;
  const observer = new viewport.ResizeObserver(() => restore());
  const timeout = viewport.setTimeout(() => restore(true), RESTORE_TIMEOUT_MS);

  function stop() {
    observer.disconnect();
    viewport.clearTimeout(timeout);
    viewport.removeEventListener('wheel', finish);
    viewport.removeEventListener('pointerdown', finish);
    viewport.removeEventListener('keydown', handleKey);
  }

  function finish() {
    stop();
    onRestored(viewport.scrollY);
  }

  function handleKey(event) {
    if (SCROLL_KEYS.has(event.key)) finish();
  }

  function restore(force = false) {
    const maxScroll = Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight);
    if (!force && position > maxScroll + 1) return;
    viewport.scrollTo({ top: Math.min(position, maxScroll), behavior: 'instant' });
    finish();
  }

  // Keep the page usable while it grows and let user input take over scrolling.
  observer.observe(targetDocument.body);
  observer.observe(scrollArea);
  viewport.addEventListener('wheel', finish, { passive: true });
  viewport.addEventListener('pointerdown', finish, { passive: true });
  viewport.addEventListener('keydown', handleKey);
  restore();
  return stop;
}

export default function ScrollRestoration({ targetDocument = document, scope = 'page' }) {
  const { key, pathname, search, hash } = useLocation();
  const navigationType = useNavigationType();
  const previousPath = useRef(null);
  const canRestore = Boolean(targetDocument?.body && targetDocument.defaultView && (scope !== 'page' || window.self === window.top));

  useLayoutEffect(() => {
    if (!canRestore) return;
    const viewport = targetDocument.defaultView;
    const entry = getEntryKey({ pathname, search, hash }, key);
    if (entry !== initialEntryKey) hasNavigated = true;
    const storageKey = `${scope}:${entry}`;
    const restoreEntry = navigationType === 'POP' && (restoredDocument || hasNavigated);
    const saved = restoreEntry ? readPositions()[storageKey] : undefined;
    const hasSavedPosition = Number.isFinite(saved) && saved >= 0;
    if (!hasSavedPosition && previousPath.current && previousPath.current !== pathname && !hash) {
      viewport.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    previousPath.current = pathname;

    let pending = hasSavedPosition;
    let latestPosition = viewport.scrollY;
    const cancelRestore = hasSavedPosition ? restoreScroll(targetDocument, saved, (position) => {
      pending = false;
      latestPosition = position;
    }) : undefined;
    const trackScroll = () => {
      if (!pending) latestPosition = viewport.scrollY;
    };
    const save = () => savePosition(storageKey, pending ? saved : latestPosition);
    const saveOnPageHide = () => {
      trackScroll();
      save();
    };

    viewport.addEventListener('scroll', trackScroll, { passive: true });
    // The parent window reloads both the page and any embedded editor canvas.
    window.addEventListener('pagehide', saveOnPageHide);
    return () => {
      viewport.removeEventListener('scroll', trackScroll);
      window.removeEventListener('pagehide', saveOnPageHide);
      save();
      cancelRestore?.();
    };
  }, [canRestore, hash, key, navigationType, pathname, scope, search, targetDocument]);

  return null;
}
