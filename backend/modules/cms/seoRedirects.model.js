import { randomUUID } from 'node:crypto';
import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { normalizeSeoRedirects } from '../../shared/seoRedirects.js';

const record = { id: 1 };
const empty = { revision: 'none', rules: [] };
let tableReady;
let cached;

async function getSource() {
  tableReady ??= ensureTables('cms', ['seo_redirect_settings']).catch((error) => {
    tableReady = undefined;
    throw error;
  });
  await tableReady;
  return getDataSource('cms');
}

function readSettings(row) {
  const data = parseJsonColumn(row?.data_json);
  return data ? { revision: data.revision, rules: normalizeSeoRedirects(data.rules) || [] } : empty;
}

export async function getSeoRedirectSettings() {
  const source = await getSource();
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

export async function saveSeoRedirectSettings(rules, revision) {
  const source = await getSource();
  try {
    const saved = await source.transaction(async (manager) => {
      const settings = manager.getRepository('seo_redirect_settings');
      const row = await settings.findOne({ where: record, lock: { mode: 'pessimistic_write' } });
      if (readSettings(row).revision !== revision) throw settingsChanged();
      const data = { revision: randomUUID(), rules };
      if (row) await settings.update(record, { data_json: serializeJsonParam(data) });
      else await settings.insert({ ...record, data_json: serializeJsonParam(data) });
      return data;
    });
    cached = undefined;
    return saved;
  } catch (error) {
    if (['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK'].includes(error.driverError?.code || error.code)) throw settingsChanged();
    throw error;
  }
}
