import { createContext, useContext, useEffect, useState } from 'react';
import { Pin } from 'lucide-react';
import { APEX_PANEL_STORAGE } from '../../frontend/src/utils/apexPanelStorage';

const PagePinsContext = createContext(null);
const EMPTY_PINS = [];

function readPins(storageKey) {
  if (!storageKey) return EMPTY_PINS;
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    return Array.isArray(saved) ? [...new Set(saved.filter((id) => typeof id === 'string'))] : EMPTY_PINS;
  } catch {
    return EMPTY_PINS;
  }
}

export function ApexPanelPagePins({ accountId, activePage, children }) {
  const storageKey = accountId == null ? null : `${APEX_PANEL_STORAGE.sidebarPins}:${accountId}`;
  const [pins, setPins] = useState(() => readPins(storageKey));
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!storageKey) return;
    function syncPins(event) {
      if (event.key === storageKey || event.key === null) setPins(readPins(storageKey));
    }
    window.addEventListener('storage', syncPins);
    return () => window.removeEventListener('storage', syncPins);
  }, [storageKey]);

  function toggleActivePage() {
    const { id, label } = activePage;
    const wasPinned = pins.includes(id);
    const next = wasPinned ? pins.filter((pin) => pin !== id) : [id, ...pins];
    setPins(next);
    setStatus(`${wasPinned ? 'Unpinned' : 'Pinned'} ${label}.`);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Keep pins usable in this tab when browser storage is unavailable.
      }
    }
  }

  return <PagePinsContext.Provider value={{ pins, activePage, toggleActivePage }}>
    <p role="status" className="sr-only">{status}</p>
    {children}
  </PagePinsContext.Provider>;
}

export function useApexPanelPins() {
  return useContext(PagePinsContext)?.pins ?? EMPTY_PINS;
}

export function ApexPanelPagePin({ onDarkSurface = false }) {
  const context = useContext(PagePinsContext);
  if (!context?.activePage) return null;
  const { activePage, pins, toggleActivePage } = context;
  const pinned = pins.includes(activePage.id);

  return <button type="button" aria-label={`Pin ${activePage.label} to sidebar`} aria-pressed={pinned}
    title={`${pinned ? 'Unpin' : 'Pin'} ${activePage.label}`} onClick={toggleActivePage}
    className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none pointer-fine:lg:size-8 ${onDarkSurface
      ? 'text-white/85 hover:bg-white/10 aria-pressed:bg-white/15 aria-pressed:text-white focus-visible:outline-white'
      : 'text-slate-500 hover:bg-theme-primary/5 hover:text-theme-secondary aria-pressed:bg-theme-primary/10 aria-pressed:text-theme-secondary focus-visible:outline-theme-primary dark:text-zinc-400 dark:hover:text-theme-dark-accent dark:aria-pressed:text-theme-dark-accent dark:focus-visible:outline-theme-dark-accent'}`}>
    <Pin aria-hidden="true" className={`size-4 ${pinned ? 'fill-current' : ''}`} />
  </button>;
}

export function ApexPanelPageHeading({ onDarkSurface, ...props }) {
  return <div className="flex min-w-0 items-center gap-2">
    <h1 {...props} />
    <ApexPanelPagePin onDarkSurface={onDarkSurface} />
  </div>;
}
