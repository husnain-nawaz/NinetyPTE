import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { writeAdminAuditLog } from '../logs/logs.model.js';
import {
  findUiControlByKey,
  listUiControls,
  upsertUiControl,
} from './uiControl.model.js';

/**
 * GET /api/ui-control — returns all UI control records from MySQL.
 */
export const getAllUiControls = asyncHandler(async (_req, res) => {
  const controls = await listUiControls();
  return sendSuccess(res, controls, 'Loaded UI controls from database');
});

/**
 * GET /api/ui-control/:controlKey — returns one UI control entry by key.
 */
export const getUiControlByKey = asyncHandler(async (req, res) => {
  const control = await findUiControlByKey(req.params.controlKey);
  if (!control) {
    return sendError(res, `UI control "${req.params.controlKey}" not found`, 404);
  }
  return sendSuccess(res, control, 'Loaded UI control record');
});

const HEX_RE = /^#[0-9a-f]{6}$/i;
const VALID_APPEARANCE_MODES = new Set(['user-light', 'user-dark', 'force-dark', 'force-light']);

function sanitizeThemeTokens(tokens = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(tokens || {})) {
    if (typeof value === 'string' && HEX_RE.test(value.trim())) {
      clean[key] = value.trim().toLowerCase();
    }
  }
  return clean;
}

function sanitizeSiteThemePayload(config = {}) {
  const customThemes = Array.isArray(config.customThemes)
    ? config.customThemes
        .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string')
        .slice(0, 24)
        .map((item) => ({
          id: String(item.id).trim().slice(0, 64),
          name: String(item.name).trim().slice(0, 60) || 'Custom Theme',
          description: String(item.description || '').trim().slice(0, 140),
          tokens: sanitizeThemeTokens(item.tokens),
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
        }))
    : [];

  return {
    activeThemeId: typeof config.activeThemeId === 'string' && config.activeThemeId.trim()
      ? config.activeThemeId.trim().slice(0, 64)
      : 'ocean-cyan',
    appearanceMode: VALID_APPEARANCE_MODES.has(config.appearanceMode) ? config.appearanceMode : 'user-light',
    modeRevision: Number.isFinite(Number(config.modeRevision)) && Number(config.modeRevision) > 0
      ? Math.floor(Number(config.modeRevision))
      : 1,
    activeTokens: sanitizeThemeTokens(config.activeTokens),
    customThemes,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * PUT /api/ui-control/:controlKey — creates or updates a real-time UI control row.
 */
export const saveUiControlByKey = asyncHandler(async (req, res) => {
  const { featureGroup, label, isEnabled, config } = req.body || {};
  const rawConfig = config && typeof config === 'object' ? config : {};
  const sanitizedConfig = req.params.controlKey === 'site_theme'
    ? sanitizeSiteThemePayload(rawConfig)
    : rawConfig;
  const updated = await upsertUiControl({
    controlKey: req.params.controlKey,
    featureGroup: featureGroup || (req.params.controlKey === 'site_theme' ? 'theme' : 'general'),
    label: label || req.params.controlKey,
    isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
    config: sanitizedConfig,
  });
  writeAdminAuditLog({
    adminUserId: req.user?.id || null,
    action: 'upsert_ui_control',
    targetType: 'ui_controls',
    targetKey: req.params.controlKey,
    details: { featureGroup: featureGroup || 'general', isEnabled: updated?.isEnabled },
    ipAddress: req.ip,
  }).catch(() => {});
  return sendSuccess(res, updated, 'Saved UI control record');
});
