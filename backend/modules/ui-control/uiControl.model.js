import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';

const DEFAULT_SITE_PROMOTIONS_CONFIG = {
  promotions: [],
  updatedAt: null,
};

const DEFAULT_SITE_THEME_CONFIG = {
  activeThemeId: 'ocean-cyan',
  appearanceMode: 'user-light',
  modeRevision: 1,
  activeTokens: {
    primary: '#00c2cb',
    primaryHover: '#00a8b5',
    secondary: '#0b4a7b',
    accentSoft: '#e6f9f8',
    navbarFrom: '#1e40af',
    navbarVia: '#0284c7',
    navbarTo: '#06b6d4',
    lightBg: '#f8fafc',
    lightSurface: '#ffffff',
    darkCanvas: '#090b0f',
    darkSurface: '#14171c',
    darkElevated: '#181c23',
    darkBorder: '#252b37',
    darkText: '#f1f5f9',
    darkMutedText: '#94a3b8',
    darkAccent: '#38bdf8',
  },
  customThemes: [],
};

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
}

function normalizeControlRow(row) {
  if (!row) return null;
  return {
    ...row,
    config: parseJsonColumn(row.config, {}),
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
    await upsertUiControl({
      controlKey,
      featureGroup: isTheme ? 'theme' : 'promotions',
      label: isTheme
        ? 'Website Theme & Dark Mode Configuration'
        : 'Website Promotional Banners & Popup Modals',
      isEnabled: true,
      config: isTheme ? DEFAULT_SITE_THEME_CONFIG : DEFAULT_SITE_PROMOTIONS_CONFIG,
    });
    return findUiControlByKey(controlKey);
  }
  return normalizeControlRow(rows[0]);
}

/**
 * Creates or updates a UI control record in real time.
 */
export async function upsertUiControl({ controlKey, featureGroup = 'general', label, isEnabled = true, config = {} }) {
  const source = await getDataSource('admin');
  await source.createQueryBuilder().insert().into('ui_controls')
    .values(scalarFields({
      control_key: controlKey,
      feature_group: featureGroup,
      label: label || controlKey,
      is_enabled: isEnabled ? 1 : 0,
      config_json: serializeJsonParam(config, {}),
    }))
    .orUpdate(['feature_group', 'label', 'is_enabled', 'config_json'])
    .updateEntity(false).execute();
  return findUiControlByKey(controlKey);
}
