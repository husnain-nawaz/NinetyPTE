import { PRACTICE_SKILL_GROUPS } from '../../shared/practiceTasksMeta.js';
import { ensureQuestionBankTables } from '../question-bank/questionBank.model.js';
import { questionTrackQueries } from '../question-bank/questionBankStorage.js';
import { libraryAssetKey } from './managedMediaReference.js';

const columns = { question_audio: 'audio_url', image: 'image_url', video: 'video_url' };
const questionWithMedia = ['q.media_asset_id', ...Object.values(columns).map((column) => `q.${column}`)]
  .map((column) => `${column} IS NOT NULL`).join(' OR ');
const tracks = ['academic', 'core'];
const trackMask = { academic: 1, core: 2 };
const modules = new Set(PRACTICE_SKILL_GROUPS.flatMap(({ skill, tasks }) => tasks.map(({ slug }) => `${skill}/${slug}`)));

async function loadTrackMedia(track) {
  const sources = await questionTrackQueries(track, (manager) => manager.createQueryBuilder()
    .select([
      'q.id AS storedId', 'q.skill AS skill', 'q.task_slug AS taskSlug', 'q.media_asset_id AS mediaAssetId',
      ...Object.values(columns).map((column) => `q.${column} AS ${column}`),
    ])
    .from('questions', 'q')
    .where(`(${questionWithMedia})`),
  { includeCoreDraftLinks: true });
  return Promise.all(sources.map(async ({ sourceBank, query }) => ({ sourceBank, rows: await query.getRawMany() })));
}

export async function listQuestionFileUsage(assets) {
  if (!assets.length) return new Map();
  await ensureQuestionBankTables();
  const byId = new Map(assets.map((asset) => [Number(asset.id), asset]));
  const byKey = new Map(assets.map((asset) => [asset.assetKey.toLowerCase(), asset]));
  const usage = new Map();
  const sourcesByTrack = await Promise.all(tracks.map(loadTrackMedia));

  for (const [index, sources] of sourcesByTrack.entries()) {
    const membership = trackMask[tracks[index]];
    for (const { sourceBank, rows } of sources) {
      for (const row of rows) {
        const module = `${row.skill}/${row.taskSlug}`;
        if (!modules.has(module)) continue;
        const question = `${sourceBank}/${row.storedId}`;
        const ids = new Set();
        for (const column of Object.values(columns)) {
          const asset = byKey.get(libraryAssetKey(row[column]));
          if (asset && Object.hasOwn(columns, asset.purpose)) ids.add(Number(asset.id));
        }
        const legacy = byId.get(Number(row.mediaAssetId));
        if (legacy && Object.hasOwn(columns, legacy.purpose) && !row[columns[legacy.purpose]]?.trim()) ids.add(Number(legacy.id));

        for (const id of ids) {
          if (!usage.has(id)) usage.set(id, new Map());
          const byModule = usage.get(id);
          if (!byModule.has(module)) byModule.set(module, { mask: 0, linked: false, questions: new Map() });
          const item = byModule.get(module);
          item.mask |= membership;
          if (item.linked) continue;
          const membershipForQuestion = (item.questions.get(question) ?? 0) | membership;
          if (membershipForQuestion === 3) {
            item.linked = true;
            item.questions.clear();
          } else item.questions.set(question, membershipForQuestion);
        }
      }
    }
  }

  return new Map([...usage].map(([id, byModule]) => [id, new Map([...byModule].map(([module, { mask, linked }]) => [module, {
    tracks: tracks.filter((track) => (mask & trackMask[track]) !== 0),
    relationship: linked ? 'linked' : mask === 3 ? 'shared' : null,
  }]))]));
}

export function describeQuestionFileUsage(byModule, module) {
  if (!byModule) return null;
  if (module) return byModule.get(module) ?? null;
  const uses = [...byModule.values()];
  return {
    tracks: tracks.filter((track) => uses.some((usage) => usage.tracks.includes(track))),
    relationship: uses.some(({ relationship }) => relationship === 'linked') ? 'linked'
      : uses.some(({ relationship }) => relationship === 'shared') ? 'shared' : null,
  };
}
