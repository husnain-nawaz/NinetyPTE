import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { createDefaultSiteThemeConfig, DEFAULT_THEME, PREBUILT_THEME_TEMPLATES, resolveLegacySiteThemeDefault, upgradeRoyalSapphirePalette } from '../../shared/siteThemeDefaults.js';
import { EVENT_THEME_PRESETS } from '../../shared/eventThemePresets.js';
import { validateThemeSchedules } from '../../shared/themeSchedules.js';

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

/**
 * Retrieves a single UI control entry by its unique key.
 */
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
  return findUiControlByKey(control.controlKey);
}

/** Serializes theme edits so simultaneous saves cannot overwrite or overlap schedules. */
export async function saveSiteThemeControl({ config, eventSchedules, expectedRevision, featureGroup, label, isEnabled }) {
  const controlKey = 'site_theme';
  await findUiControlByKey(controlKey);
  const source = await getDataSource('admin');

  return source.transaction(async (manager) => {
    const controls = manager.getRepository('ui_controls');
    const row = await controls.findOne({ where: { control_key: controlKey }, lock: { mode: 'pessimistic_write' } });
    const previous = parseJsonColumn(row.config_json, {}) || {};
    const revision = previous.revision ?? 0;
    if (revision !== expectedRevision) {
      throw Object.assign(new Error('Theme settings changed in another session. Review the latest settings before trying again.'), { statusCode: 409 });
    }

    const themeIds = new Set(
      [DEFAULT_THEME, ...PREBUILT_THEME_TEMPLATES, ...EVENT_THEME_PRESETS, ...config.customThemes].map(({ id }) => id)
    );
    const next = {
      ...config,
      revision: revision + 1,
      eventSchedules: validateThemeSchedules(eventSchedules === undefined ? previous.eventSchedules ?? [] : eventSchedules, themeIds),
    };
    await controls.update(row.id, { feature_group: featureGroup, label, is_enabled: isEnabled ? 1 : 0, config_json: serializeJsonParam(next) });
    const saved = await controls.findOneBy({ id: row.id });
    return { id: row.id, controlKey, featureGroup, label, isEnabled, config: next, updatedAt: saved.updated_at };
  });
}
