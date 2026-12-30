import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { createDefaultSiteThemeConfig, resolveLegacySiteThemeDefault, upgradeRoyalSapphirePalette } from '../../shared/siteThemeDefaults.js';
import { validateThemeSchedules } from '../../shared/themeSchedules.js';
import { getTawkChatUrl, SITE_SUPPORT_CONTROL } from '../../shared/siteSupport.js';
import { DASHBOARD_CONTENT_KEY } from '../../shared/dashboardContent.js';
import { SIDEBAR_BANNERS_KEY } from '../../shared/sidebarBanners.js';
import { discountStatus } from '../discounts/discountStatus.js';
import { archiveRemovedItems, readUiRecycleBin, removeUiRecycleItem, restoreUiItem, themeIds } from './uiControlRecycleBin.js';

const DEFAULT_SITE_PROMOTIONS_CONFIG = {
  promotions: [],
  updatedAt: null,
};

const DEFAULT_SITE_THEME_CONFIG = createDefaultSiteThemeConfig();

/**
 * Ensures `ui_controls` and `admin_announcements` exist in the Admin DB and seeds baseline toggles.
 */
export async function ensureUiControlsTable() {
  await ensureTables('admin', ['ui_controls', 'admin_announcements']);
  const source = await getDataSource('admin');

  const defaults = [
    [
      'platform_brand',
      'global',
      'NinetyPTE Brand & Track Defaults',
      1,
      serializeJsonParam({ brandName: 'NinetyPTE', defaultTrack: 'academic', supportEmail: 'support@ninetypte.com' }),
    ],
    [
      'site_theme',
      'theme',
      'Website Theme & Dark Mode Configuration',
      1,
      serializeJsonParam(DEFAULT_SITE_THEME_CONFIG),
    ],
    [
      'site_promotions',
      'promotions',
      'Website Promotional Banners & Popup Modals',
      1,
      serializeJsonParam(DEFAULT_SITE_PROMOTIONS_CONFIG),
    ],
    [
      'mock_tests_module',
      'mock-tests',
      'Mock Tests & Score History Controls',
      1,
      serializeJsonParam({ enableTimedMode: true, enableSectionalMode: true, allowDeleteAttempt: true }),
    ],
    [
      'practice_arena_module',
      'practice',
      'Practice Arena AI Evaluation Controls',
      1,
      serializeJsonParam({ enableAiScoring: true, defaultSpeakingTimerSec: 40 }),
    ],
    [
      'auth_settings',
      'auth',
      'Authentication & Google Direct Login Settings',
      1,
      serializeJsonParam({ googleClientId: '', allowRegistration: true }),
    ],
  ];

  await Promise.all(
    defaults.map(([key, group, label, enabled, configJson]) =>
      source.createQueryBuilder().insert().into('ui_controls')
        .values(scalarFields({
          control_key: key,
          feature_group: group,
          label,
          is_enabled: enabled,
          config_json: configJson,
        }))
        .orIgnore()
        .updateEntity(false).execute()
    )
  );

  await source.transaction(async (manager) => {
    const controls = manager.getRepository('ui_controls');
    const row = await controls.findOne({ where: { control_key: 'site_theme' }, lock: { mode: 'pessimistic_write' } });
    const current = parseJsonColumn(row?.config_json, {});
    const upgraded = upgradeRoyalSapphirePalette(current);
    if (upgraded === current) return;
    await controls.update(row.id, {
      config_json: serializeJsonParam({
        ...upgraded,
        revision: (current.revision ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      }),
    });
  });
  cachedTheme = undefined;
}

function normalizeControlRow(row) {
  if (!row) return null;
  const config = parseJsonColumn(row.config, {});
  return {
    ...row,
    config: row.controlKey === 'site_theme' ? resolveLegacySiteThemeDefault(config) : config,
    isEnabled: Boolean(row.isEnabled),
  };
}

/**
 * Lists all UI control records ordered by feature group and key.
 */
export async function listUiControls() {
  const source = await getDataSource('admin');
  const rows = await source.getRepository('ui_controls').createQueryBuilder()
    .select([
      'id', 'control_key AS controlKey', 'feature_group AS featureGroup',
      'label', 'is_enabled AS isEnabled', 'config_json AS config',
      'updated_at AS updatedAt',
    ])
    .orderBy('feature_group', 'ASC')
    .addOrderBy('control_key', 'ASC')
    .getRawMany();
  return rows.map(normalizeControlRow);
}

// The public theme is embedded in every HTML response. Share concurrent reads
// and briefly reuse the result between requests, including theme polling.
let cachedTheme;

export function readSiteTheme() {
  if (cachedTheme?.until > Date.now()) return cachedTheme.request;
  const request = findUiControlByKey('site_theme').catch(error => {
    if (cachedTheme?.request === request) cachedTheme = undefined;
    throw error;
  });
  cachedTheme = { request, until: Date.now() + 10_000 };
  return request;
}

export async function findUiControlByKey(controlKey) {
  const source = await getDataSource('admin');
  const rows = await source.getRepository('ui_controls').createQueryBuilder()
    .select([
      'id', 'control_key AS controlKey', 'feature_group AS featureGroup',
      'label', 'is_enabled AS isEnabled', 'config_json AS config',
      'updated_at AS updatedAt',
    ])
    .where('control_key = :controlKey', scalarFields({ controlKey }))
    .limit(1)
    .getRawMany();
  if (!rows[0] && controlKey === DASHBOARD_CONTENT_KEY) {
    await writeUiControl(source, { controlKey, featureGroup: 'dashboard', label: 'Dashboard Content', config: { videos: [], community: {}, social: {}, revision: 0 } })
      .orIgnore().updateEntity(false).execute();
    return findUiControlByKey(controlKey);
  }
  if (!rows[0] && (controlKey === 'site_theme' || controlKey === 'site_promotions')) {
    const isTheme = controlKey === 'site_theme';
    await writeUiControl(source, {
      controlKey,
      featureGroup: isTheme ? 'theme' : 'promotions',
      label: isTheme
        ? 'Website Theme & Dark Mode Configuration'
        : 'Website Promotional Banners & Popup Modals',
      isEnabled: true,
      config: isTheme ? DEFAULT_SITE_THEME_CONFIG : DEFAULT_SITE_PROMOTIONS_CONFIG,
    }).orIgnore().updateEntity(false).execute();
    return findUiControlByKey(controlKey);
  }
  return normalizeControlRow(rows[0]);
}

function writeUiControl(source, { controlKey, featureGroup = 'general', label, isEnabled = true, config = {} }) {
  return source.createQueryBuilder().insert().into('ui_controls')
    .values(scalarFields({
      control_key: controlKey,
      feature_group: featureGroup,
      label: label || controlKey,
      is_enabled: isEnabled ? 1 : 0,
      config_json: serializeJsonParam(config, {}),
    }));
}

/** Creates or updates a UI control record. */
export async function upsertUiControl(control) {
  const source = await getDataSource('admin');
  await writeUiControl(source, control)
    .orUpdate(['feature_group', 'label', 'is_enabled', 'config_json'])
    .updateEntity(false).execute();
  if (control.controlKey === 'site_theme') cachedTheme = undefined;
  return findUiControlByKey(control.controlKey);
}

export async function readSupportConnection() {
  const control = await findUiControlByKey(SITE_SUPPORT_CONTROL);
  const chatUrl = getTawkChatUrl(control?.config?.chatUrl);
  return { chatUrl, isEnabled: Boolean(chatUrl && control?.isEnabled), revision: control?.config?.revision ?? 0 };
}

export async function saveSupportConnection({ chatUrl, isEnabled, revision }) {
  const source = await getDataSource('admin');
  try {
    return await source.transaction(async (manager) => {
      const controls = manager.getRepository('ui_controls');
      const current = await controls.findOne({ where: { control_key: SITE_SUPPORT_CONTROL }, lock: { mode: 'pessimistic_write' } });
      const savedRevision = parseJsonColumn(current?.config_json, {}).revision ?? 0;
      if (revision !== savedRevision) throw Object.assign(new Error('The chat connection changed. Reload its settings and try again.'), { statusCode: 409 });
      const config = { chatUrl, revision: savedRevision + 1 };
      const fields = { is_enabled: isEnabled ? 1 : 0, config_json: serializeJsonParam(config) };
      if (current) await controls.update(current.id, fields);
      else await controls.insert({ ...fields, control_key: SITE_SUPPORT_CONTROL, feature_group: 'support', label: 'Website Support' });
      return { ...config, isEnabled };
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw Object.assign(new Error('Reload the chat connection and try again.'), { statusCode: 409 });
    throw error;
  }
}

/** Serializes changes to active settings and their archived entries. */
let recycleSchemaReady;

function ensureRecycleSchema() {
  recycleSchemaReady ??= ensureTables('admin', ['ui_controls']).catch((error) => {
    recycleSchemaReady = undefined;
    throw error;
  });
  return recycleSchemaReady;
}

async function updateRecyclableControl(controlKey, update) {
  await ensureRecycleSchema();
  await findUiControlByKey(controlKey);
  const source = await getDataSource('admin');

  const result = await source.transaction(async (manager) => {
    const controls = manager.getRepository('ui_controls');
    const row = await controls.findOne({ where: { control_key: controlKey }, lock: { mode: 'pessimistic_write' } });
    const bin = readUiRecycleBin(row);
    const { next, fields } = update(parseJsonColumn(row.config_json, {}) || {}, bin);
    await controls.update(row.id, { ...fields, config_json: serializeJsonParam(next), recycle_bin_json: serializeJsonParam(bin) });
    const saved = await controls.findOneBy({ id: row.id });
    return normalizeControlRow({
      id: saved.id, controlKey, featureGroup: saved.feature_group, label: saved.label,
      isEnabled: saved.is_enabled, config: next, updatedAt: saved.updated_at,
    });
  });
  if (controlKey === 'site_theme') cachedTheme = undefined;
  return result;
}

export async function saveRecyclableUiControl({ controlKey, config, eventSchedules, expectedRevision, featureGroup, label, isEnabled, linkedDiscounts = [] }) {
  return updateRecyclableControl(controlKey, (previous, bin) => {
    const revision = previous.revision ?? 0;
    if (revision !== expectedRevision) {
      throw Object.assign(new Error('Settings changed in another session. Review the latest settings before trying again.'), { statusCode: 409 });
    }
    const next = { ...config, revision: revision + 1 };
    if (controlKey === 'site_theme') {
      next.eventSchedules = validateThemeSchedules(eventSchedules === undefined ? previous.eventSchedules ?? [] : eventSchedules, themeIds(config));
    } else {
      const activeIds = new Set(linkedDiscounts.filter((discount) => discountStatus(discount) === 'Available').map(({ id }) => id));
      const previousPromotions = new Map((previous.promotions || []).map((promotion) => [promotion.id, promotion]));
      for (const { id, enabled, placement, discountId } of next.promotions) {
        if (enabled && placement !== 'top-bar' && !discountId) {
          throw Object.assign(new Error('Select a linked discount before enabling the promotion.'), { statusCode: 400 });
        }
        const previous = previousPromotions.get(id);
        if (discountId && !activeIds.has(discountId) && (previous?.discountId !== discountId || (enabled && !previous?.enabled))) {
          throw Object.assign(new Error('Select an active discount for the promotion.'), { statusCode: 400 });
        }
      }
    }
    archiveRemovedItems(controlKey, bin, previous, next);
    return { next, fields: { feature_group: featureGroup, label, is_enabled: isEnabled ? 1 : 0 } };
  });
}

export async function saveDashboardContent({ videos, community, social, revision }) {
  const updated = await updateRecyclableControl(DASHBOARD_CONTENT_KEY, (previous, bin) => {
    if (revision !== (previous.revision ?? 0)) {
      throw Object.assign(new Error('Dashboard content changed. Reload it and review the latest changes.'), { statusCode: 409 });
    }
    const publishedDates = new Map(previous.videos?.map(({ id, publishedAt }) => [id, publishedAt]));
    const next = { videos: videos.map((video) => ({ ...video,
      publishedAt: publishedDates.get(video.id) || (video.published ? new Date().toISOString() : null),
    })), community, social, revision: revision + 1 };
    archiveRemovedItems(DASHBOARD_CONTENT_KEY, bin, previous, next);
    return { next };
  });
  return updated.config;
}

export async function saveSidebarBanners({ banners, revision }) {
  await ensureRecycleSchema();
  const source = await getDataSource('admin');
  await writeUiControl(source, {
    controlKey: SIDEBAR_BANNERS_KEY, featureGroup: 'dashboard', label: 'SideBar Banners', config: { banners: [], revision: 0 },
  }).orIgnore().updateEntity(false).execute();
  const updated = await updateRecyclableControl(SIDEBAR_BANNERS_KEY, (previous) => {
    if (revision !== (previous.revision ?? 0)) {
      throw Object.assign(new Error('The banners changed in another session. Reload the list before saving.'), { statusCode: 409 });
    }
    return { next: { banners, revision: revision + 1 } };
  });
  return updated.config;
}

export async function listUiRecycleItems(controlKey, collection) {
  await ensureRecycleSchema();
  const source = await getDataSource('admin');
  const row = await source.getRepository('ui_controls').findOne({
    select: { recycle_bin_json: true }, where: { control_key: controlKey },
  });
  const bin = readUiRecycleBin(row);
  const archivedThemes = new Map((bin.customThemes || []).map(({ record }) => [record.id, record]));
  return (bin[collection] || []).map(({ record, deletedAt }) => {
    const theme = collection === 'eventSchedules' && archivedThemes.get(record.themeId);
    return {
      ...record,
      deletedAt,
      ...(collection === 'promotions' && { kind: record.placement === 'top-bar' ? 'Announcement bar' : 'Campaign' }),
      ...(theme && { archivedTheme: { name: theme.name, primary: theme.tokens?.primary } }),
    };
  });
}

export function restoreUiRecycleItem(controlKey, collection, id) {
  return updateRecyclableControl(controlKey, (current, bin) => ({ next: restoreUiItem(current, bin, collection, id) }));
}

export function purgeUiRecycleItem(controlKey, collection, id) {
  return updateRecyclableControl(controlKey, (current, bin) => {
    removeUiRecycleItem(bin, collection, id);
    return { next: current };
  });
}
