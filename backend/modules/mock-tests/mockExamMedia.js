import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { isGradingMediaKey, libraryAssetKey } from '../media/managedMediaReference.js';
import { ensureMediaTables } from '../media/media.model.js';
import { visibleLearningData } from '../learning-data/learningDataPolicy.js';

let usageReady;
const fields = ['audioUrl', 'imageUrl', 'videoUrl'];

export async function withMockMedia(questions, action) {
  const keys = [...new Set(questions.flatMap((question) => fields.map((field) => libraryAssetKey(question[field]))).filter(Boolean))];
  if (!keys.length) return action();
  await ensureMediaTables();
  const source = await getDataSource('media');
  return source.transaction(async (manager) => {
    const rows = await manager.getRepository('media_assets').createQueryBuilder('media')
      .select(['media.asset_key AS assetKey', 'media.trashed_at AS trashedAt'])
      .where('media.asset_key IN (:...keys)', { keys }).orderBy('media.id', 'ASC').setLock('pessimistic_write').getRawMany();
    if (rows.length !== keys.length || rows.some(({ assetKey, trashedAt }) => trashedAt || isGradingMediaKey(assetKey))) {
      throw Object.assign(new Error('One or more mock questions use unavailable media. Review their attachments.'), { statusCode: 409 });
    }
    return action();
  });
}

export async function isMockMediaInUse(fileUrl) {
  const key = libraryAssetKey(fileUrl);
  if (!key) return false;
  usageReady ??= Promise.all([ensureTables('mockCatalog', ['mock_blueprints']), ensureTables('mocks', ['mock_sessions'])])
    .catch((error) => { usageReady = undefined; throw error; });
  await usageReady;
  const pattern = `%/api/media/file/${key.replaceAll('_', '!_')}%`;
  const paths = fields.map((field) => `'$.questions[*].${field}'`).join(', ');
  const [catalog, sessions] = await Promise.all([getDataSource('mockCatalog'), getDataSource('mocks')]);
  const [published, active] = await Promise.all([
    catalog.getRepository('mock_blueprints').createQueryBuilder('m').select('1', 'used')
      .where(`m.is_active = 1 AND JSON_SEARCH(m.published_json, 'one', :pattern, '!', ${paths}) IS NOT NULL`, { pattern })
      .limit(1).getRawOne(),
    sessions.getRepository('mock_sessions').createQueryBuilder('s').select('1', 'used')
      .where(`s.status = 'in_progress' AND (s.expires_at IS NULL OR s.expires_at > :now)
        AND JSON_SEARCH(s.exam_json, 'one', :pattern, '!', ${paths}) IS NOT NULL`, { pattern, now: new Date() })
      .andWhere(visibleLearningData('mock_sessions', 's'))
      .limit(1).getRawOne(),
  ]);
  return Boolean(published || active);
}
