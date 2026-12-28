import { getDataSource } from '../../config/database.js';
import { ensureTables, readWithSchemaRecovery } from '../../database/schema.js';
import { DASHBOARD_TARGETS, DEFAULT_DASHBOARD_TARGETS } from '../../shared/dashboardPreferences.js';
import { parseJsonColumn } from '../../shared/jsonUtils.js';

let schemaReady;
async function preferencesSource() {
  schemaReady ??= ensureTables('auth', ['user_profiles']).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  await schemaReady;
  return getDataSource('auth');
}

function trackPreferences(profile, track, stored) {
  const legacyTrack = profile?.active_track === track;
  const previousTarget = legacyTrack && DASHBOARD_TARGETS[track].find(({ legacyRange }) => legacyRange === profile.target_score);
  const storedTarget = DASHBOARD_TARGETS[track].find(({ id }) => id === stored[track]?.targetId);
  const target = storedTarget || previousTarget;
  const legacyDate = legacyTrack && profile.exam_countdown_at ? new Date(profile.exam_countdown_at) : null;
  return {
    targetId: target?.id ?? DEFAULT_DASHBOARD_TARGETS[track],
    targetSaved: Boolean(target),
    examDate: stored[track]?.examDate ?? (legacyDate && Number.isFinite(legacyDate.getTime()) ? legacyDate.toISOString().slice(0, 10) : ''),
    track,
  };
}

export async function readDashboardPreferences(userId, track) {
  const source = await getDataSource('auth');
  const profile = await readWithSchemaRecovery(() => source.getRepository('user_profiles').findOneBy({ user_id: userId }), preferencesSource);
  return trackPreferences(profile, track, parseJsonColumn(profile?.dashboard_preferences_json, {}) || {});
}

export async function updateDashboardPreferences(userId, track, changes) {
  const source = await preferencesSource();
  return source.transaction(async (manager) => {
    const repository = manager.getRepository('user_profiles');
    await repository.createQueryBuilder().insert().values({ user_id: userId }).orIgnore().updateEntity(false).execute();
    const profile = await repository.findOne({ where: { user_id: userId }, lock: { mode: 'pessimistic_write' } });
    const stored = parseJsonColumn(profile.dashboard_preferences_json, {}) || {};
    const preferences = { ...trackPreferences(profile, track, stored), ...changes };
    const { targetId, examDate } = preferences;
    const targetSaved = preferences.targetSaved || changes.targetId !== undefined;
    await repository.update(userId, { dashboard_preferences_json: { ...stored, [track]: { examDate, ...(targetSaved && { targetId }) } } });
    return { ...preferences, targetSaved };
  });
}
