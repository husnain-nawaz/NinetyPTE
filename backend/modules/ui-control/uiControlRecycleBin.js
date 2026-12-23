import { parseJsonColumn } from '../../shared/jsonUtils.js';
import { DEFAULT_THEME, PREBUILT_THEME_TEMPLATES } from '../../shared/siteThemeDefaults.js';
import { EVENT_THEME_PRESETS } from '../../shared/eventThemePresets.js';
import { validateThemeSchedules } from '../../shared/themeSchedules.js';

const collections = {
  site_theme: ['customThemes', 'eventSchedules'],
  site_promotions: ['promotions'],
};
const limits = { customThemes: 24, promotions: 40 };

export const isRecyclableCollection = (key, collection) => Object.hasOwn(collections, key) && collections[key].includes(collection);
export const readUiRecycleBin = (row) => parseJsonColumn(row?.recycle_bin_json, {}) || {};

function recycleError(message, statusCode = 409) {
  return Object.assign(new Error(message), { statusCode });
}

export function themeIds(config) {
  return new Set([DEFAULT_THEME, ...PREBUILT_THEME_TEMPLATES, ...EVENT_THEME_PRESETS, ...(config.customThemes || [])].map(({ id }) => id));
}

export function archiveRemovedItems(controlKey, bin, previous, next) {
  const deletedAt = new Date().toISOString();
  for (const collection of collections[controlKey]) {
    const archived = bin[collection] || [];
    const ids = new Set(next[collection].map(({ id }) => id));
    if (ids.size !== next[collection].length) throw recycleError('Each item needs a unique ID.', 400);
    if (archived.some(({ record }) => ids.has(record.id))) {
      throw recycleError('An item with this ID is in the Recycle Bin. Restore it to use it again.');
    }
    const removed = (previous[collection] || []).filter(({ id }) => !ids.has(id));
    if (removed.length) bin[collection] = [...removed.map((record) => ({ record, deletedAt })), ...archived];
  }
}

export function restoreUiItem(current, bin, collection, id) {
  const archived = bin[collection] || [];
  const entry = archived.find(({ record }) => record.id === id);
  if (!entry) throw recycleError('Item not found in the Recycle Bin.', 404);
  const active = current[collection] || [];
  if (active.some((item) => item.id === id)) throw recycleError('An item with this ID is already in use.');
  if (active.length >= (limits[collection] ?? Infinity)) {
    throw recycleError('This list is full. Move an item to the Recycle Bin before restoring another.');
  }
  const updatedAt = new Date().toISOString();
  const record = collection === 'customThemes' ? entry.record : { ...entry.record, enabled: false };
  let items = [...active, record];
  if (collection === 'eventSchedules') {
    const availableThemes = themeIds(current);
    if (!availableThemes.has(record.themeId)) throw recycleError('Restore the custom theme before restoring this schedule.');
    items = validateThemeSchedules(items, availableThemes);
  }
  const config = {
    ...current,
    [collection]: items,
    revision: (current.revision ?? 0) + 1,
    updatedAt,
  };
  bin[collection] = archived.filter(({ record }) => record.id !== id);
  return config;
}
