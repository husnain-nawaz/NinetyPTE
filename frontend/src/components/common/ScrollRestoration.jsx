import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigationType } from 'react-router-dom';
import { PageContentSkeleton } from './LoadingSkeleton';

const STORAGE_KEY = 'ninetypte_scroll_positions_v1';
const MAX_SAVED_ENTRIES = 60;
const RESTORE_TIMEOUT_MS = 5000;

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
  const root = targetDocument.documentElement;
  const scrollArea = targetDocument.scrollingElement || root;
  let frame;
  let timeout;

  function stop() {
    viewport.cancelAnimationFrame(frame);
    viewport.clearTimeout(timeout);
    delete root.dataset.scrollRestoring;
  }

  function restore(force = false) {
    const maxScroll = Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight);
    if (force || position <= maxScroll + 1) {
      const top = Math.min(position, maxScroll);
      viewport.scrollTo({ top, behavior: 'instant' });
      if (force || Math.abs(viewport.scrollY - top) <= 1) {
        onRestored(viewport.scrollY);
        stop();
        return;
      }
    }

    // Hold the loading view until the content can reach the saved position.
    root.dataset.scrollRestoring = '';
    frame = viewport.requestAnimationFrame(() => restore());
  }

  timeout = viewport.setTimeout(() => restore(true), RESTORE_TIMEOUT_MS);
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

  if (!canRestore) return null;
  return createPortal(
    <div className="scroll-restoration-placeholder">
      {scope === 'puck-canvas' ? (
        <p role="status" className="p-6 text-sm">Restoring page position…</p>
      ) : <PageContentSkeleton label="Restoring page position" />}
    </div>,
    targetDocument.body,
  );
}
