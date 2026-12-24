import { APEX_PANEL_NAME } from '../../../backend/shared/apexPanel.js';
import { APEX_PANEL_STORAGE } from '../utils/apexPanelStorage';

const MAX_LOCAL_ADMIN_EVENTS = 150;

let toastCounter = 0;
let toastsState = [];
let adminEventsState = readInitialAdminEvents();

const toastListeners = new Set();
const adminEventListeners = new Set();

function readInitialAdminEvents() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(APEX_PANEL_STORAGE.activity);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map((item) => item?.section === 'Super Admin'
      ? { ...item, section: APEX_PANEL_NAME }
      : item) : [];
  } catch {
    return [];
  }
}

function persistAdminEvents(list) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APEX_PANEL_STORAGE.activity, JSON.stringify(list.slice(0, MAX_LOCAL_ADMIN_EVENTS)));
  } catch {
    // Ignore quota errors
  }
}

function emitToastChange() {
  const snapshot = [...toastsState];
  toastListeners.forEach((listener) => listener(snapshot));
}

function emitAdminEventsChange() {
  const snapshot = [...adminEventsState];
  adminEventListeners.forEach((listener) => listener(snapshot));
}

export function subscribeToasts(listener) {
  toastListeners.add(listener);
  listener([...toastsState]);
  return () => toastListeners.delete(listener);
}

export function subscribeAdminEvents(listener) {
  adminEventListeners.add(listener);
  listener([...adminEventsState]);
  return () => adminEventListeners.delete(listener);
}

export function dismissToast(id) {
  if (!toastsState.some((item) => item.id === id)) return;
  toastsState = toastsState.map((item) => (item.id === id ? { ...item, closing: true } : item));
  emitToastChange();
  setTimeout(() => {
    toastsState = toastsState.filter((item) => item.id !== id);
    emitToastChange();
  }, 300);
}

/**
 * Displays a smooth 3-second side toast notification anywhere on the website
 * and optionally logs ApexPanel activity entries.
 */
export function pushNotification({
  title = 'Saved',
  message,
  type = 'success',
  durationMs = 3000,
  recordAdmin = false,
  section = 'System',
} = {}) {
  const cleanMessage = String(message || title || '').trim();
  if (!cleanMessage) return null;

  const id = `toast-${Date.now()}-${++toastCounter}`;
  const entry = {
    id,
    title: String(title || 'Update'),
    message: cleanMessage,
    type, // 'created' | 'updated' | 'deleted' | 'success' | 'info' | 'error'
    durationMs: Math.max(1200, Number(durationMs) || 3000),
    closing: false,
    createdAt: new Date().toISOString(),
  };

  toastsState = [entry, ...toastsState].slice(0, 5);
  emitToastChange();

  const exitDelay = Math.max(400, entry.durationMs - 300);
  setTimeout(() => {
    dismissToast(id);
  }, exitDelay);

  if (recordAdmin) {
    recordAdminActivity({
      title: entry.title,
      message: cleanMessage,
      type,
      section,
    });
  }

  return id;
}

export function recordAdminActivity({ title, message, type = 'updated', section = APEX_PANEL_NAME } = {}) {
  const cleanMessage = String(message || title || '').trim();
  if (!cleanMessage) return;

  const item = {
    id: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: String(title || 'Activity'),
    message: cleanMessage,
    type,
    section,
    createdAt: new Date().toISOString(),
    source: 'live',
  };
  adminEventsState = [item, ...adminEventsState].slice(0, MAX_LOCAL_ADMIN_EVENTS);
  persistAdminEvents(adminEventsState);
  emitAdminEventsChange();
}

export function removeAdminActivity(id) {
  adminEventsState = adminEventsState.filter((item) => item.id !== id);
  persistAdminEvents(adminEventsState);
  emitAdminEventsChange();
}

export function clearLocalAdminActivity() {
  adminEventsState = [];
  persistAdminEvents(adminEventsState);
  emitAdminEventsChange();
}

export function normalizeAuditLogEntry(row) {
  if (!row) return null;
  const action = String(row.action || '').toLowerCase();
  const targetKey = row.target_key || row.targetKey || '';
  const targetType = row.target_type || row.targetType || '';

  let type = 'info';
  let title = 'Activity';
  let message = `${row.action || 'Admin update'}${targetKey ? ` (${targetKey})` : ''}`;

  if (action.includes('delete') || action.includes('remove')) {
    type = 'deleted';
    title = 'Deleted';
  } else if (action.includes('create') || action.includes('upload') || action.includes('generate')) {
    type = 'created';
    title = 'Created';
  } else if (action.includes('upsert') || action.includes('update') || action.includes('save')) {
    type = 'updated';
    title = 'Updated';
  }

  if (targetKey === 'site_theme') {
    message = 'Website Theme & Dark Mode saved in database';
  } else if (targetKey === 'site_promotions') {
    message = 'Promotional Banners & Popup Modals saved in database';
  } else if (targetType) {
    message = `${row.action || 'Updated'} on ${targetType}${targetKey ? ` (${targetKey})` : ''}`;
  }

  return {
    id: `audit-${row.id}`,
    auditId: row.id,
    title,
    message,
    type,
    section: targetType || 'Database Audit',
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    source: 'audit',
  };
}

/**
 * Convenience helpers usable directly from any React component or JS helper.
 */
export const notify = {
  created: (message, opts = {}) =>
    pushNotification({ title: 'Created', message, type: 'created', ...opts }),
  updated: (message, opts = {}) =>
    pushNotification({ title: 'Updated', message, type: 'updated', ...opts }),
  deleted: (message, opts = {}) =>
    pushNotification({ title: 'Deleted', message, type: 'deleted', ...opts }),
  success: (message, opts = {}) =>
    pushNotification({ title: 'Success', message, type: 'success', ...opts }),
  info: (message, opts = {}) =>
    pushNotification({ title: 'Notice', message, type: 'info', ...opts }),
  error: (message, opts = {}) =>
    pushNotification({ title: 'Error', message, type: 'error', ...opts }),
};
