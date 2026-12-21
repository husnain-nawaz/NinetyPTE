import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { normalizeSeoRedirects } from '../../shared/seoRedirects.js';

const record = { id: 1 };
const empty = { revision: 'none', rules: [] };
let tableReady;
let cached;

export async function ensureSeoRedirectTable() {
  tableReady ??= ensureTables('cms', ['seo_redirect_settings']).catch((error) => {
    tableReady = undefined;
    throw error;
  });
  return tableReady;
}

function readSettings(row) {
  const data = parseJsonColumn(row?.data_json);
  return data ? { revision: data.revision, rules: normalizeSeoRedirects(data.rules) || [] } : empty;
}

export async function getSeoRedirectSettings() {
  await ensureSeoRedirectTable();
  const source = await getDataSource('cms');
  return readSettings(await source.getRepository('seo_redirect_settings').findOneBy(record));
}

export function getSeoRedirectMap() {
  if (cached?.expiresAt > Date.now()) return cached.value;
  const value = getSeoRedirectSettings().then(({ rules }) => new Map(rules.map((rule) => [rule.from, rule]))).catch((error) => {
    if (cached?.value === value) cached = undefined;
    throw error;
  });
  cached = { value, expiresAt: Date.now() + 30000 };
  return value;
}

function settingsChanged() {
  return Object.assign(new Error('Redirects changed in another session. Reload the list before saving.'), { statusCode: 409 });
}

async function writeSettings(settings, row, rules) {
  const data = { revision: randomUUID(), rules };
  if (row) await settings.update(record, { data_json: serializeJsonParam(data) });
  else await settings.insert({ ...record, data_json: serializeJsonParam(data) });
  return data;
}

export function invalidateSeoRedirectMap() {
  cached = undefined;
}

export async function updatePermalinkRedirects(manager, path, nextPath, published) {
  const settings = manager.getRepository('seo_redirect_settings');
  const row = await settings.findOne({ where: record, lock: { mode: 'pessimistic_write' } });
  const { rules } = readSettings(row);
  const destination = rules.find(({ from }) => from === nextPath);
  if (destination && !(destination.status === 301 && destination.to === path)) {
    throw Object.assign(new Error('That URL is already used by a redirect. Choose a different URL or edit the redirect in Power SEO.'), { statusCode: 409 });
  }
  if (!path) return;
  if (rules.some(({ from }) => from === path)) {
    throw Object.assign(new Error('Remove the redirect from the current URL in Power SEO before changing the permalink.'), { statusCode: 409 });
  }
  const next = rules.filter(({ from }) => from !== nextPath).map((rule) => (
    rule.to === path ? { ...rule, to: nextPath } : rule
  ));
  if (published) next.push({ from: path, to: nextPath, status: 301 });
  if (JSON.stringify(next) === JSON.stringify(rules)) return;
  const valid = normalizeSeoRedirects(next);
  if (!valid) throw Object.assign(new Error('The permalink change exceeds the redirect limit. Remove an unused redirect in Power SEO and try again.'), { statusCode: 409 });
  await writeSettings(settings, row, valid);
}

export async function saveSeoRedirectSettings(rules, revision) {
  await ensureSeoRedirectTable();
  const source = await getDataSource('cms');
  try {
    const saved = await source.transaction(async (manager) => {
      const settings = manager.getRepository('seo_redirect_settings');
      const row = await settings.findOne({ where: record, lock: { mode: 'pessimistic_write' } });
      if (readSettings(row).revision !== revision) throw settingsChanged();
      return writeSettings(settings, row, rules);
    });
    invalidateSeoRedirectMap();
    return saved;
  } catch (error) {
    if (['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK'].includes(error.driverError?.code || error.code)) throw settingsChanged();
    throw error;
  }
}
