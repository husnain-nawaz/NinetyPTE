import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { countPuckBlocks } from '../../shared/puckContent.js';

let puckPagesTableReady;

function ensurePuckPagesTable() {
  puckPagesTableReady ??= ensureTables('cms', ['puck_pages']).catch((error) => {
    puckPagesTableReady = undefined;
    throw error;
  });
  return puckPagesTableReady;
}

export async function ensureCmsTables() {
  await ensureTables('cms', ['blog_posts', 'study_tools_items', 'strategy_videos']);
}

export async function getPuckPage(path) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const row = await source.getRepository('puck_pages').findOneBy({ path });
  return parseJsonColumn(row?.data_json);
}

export async function listPuckPages() {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('puck_pages').find();
  return rows
    .map((row) => {
      const parsed = parseJsonColumn(row?.data_json);
      return {
        path: row.path,
        blockCount: countPuckBlocks(parsed),
        pageTitle: String(parsed?.root?.props?.pageTitle || '').trim(),
      };
    })
    .filter((entry) => entry.blockCount > 0)
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function publishPuckPage(path, data) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  await source.createQueryBuilder().insert().into('puck_pages')
    .values({ path, data_json: serializeJsonParam(data) })
    .orUpdate(['data_json'])
    .updateEntity(false).execute();
}

export async function deletePuckPage(path) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const result = await source.getRepository('puck_pages').delete({ path });
  return Number(result?.affected || 0) > 0;
}

export async function listBlogPosts() {
  const source = await getDataSource('cms');
  const rows = await source.getRepository('blog_posts').createQueryBuilder()
    .select([
      'id', 'slug', 'title',
      'category', 'excerpt', 'content_html AS contentHtml',
      'read_minutes AS readMinutes', 'published_at AS publishedAt', 'updated_at AS updatedAt',
    ])
    .where('is_published = 1')
    .orderBy('id', 'DESC')
    .limit(100)
    .getRawMany();
  return rows;
}

export async function listStudyTools({ track, toolType }) {
  const source = await getDataSource('cms');
  const query = source.getRepository('study_tools_items').createQueryBuilder()
    .select([
      'id', 'track', 'tool_type AS toolType',
      'title', 'category', 'payload_json AS payload',
      'sort_order AS sortOrder', 'updated_at AS updatedAt',
    ])
    .where('is_active = 1')
    .orderBy('sort_order', 'ASC')
    .addOrderBy('id', 'DESC');
  if (track === 'academic' || track === 'core') query.andWhere("track IN (:track, 'both')", { track });
  if (toolType) query.andWhere('tool_type = :toolType', scalarFields({ toolType }));
  const rows = await query.getRawMany();
  return rows.map((row) => ({ ...row, payload: parseJsonColumn(row.payload, {}) }));
}

export async function listStrategyVideos(track) {
  const source = await getDataSource('cms');
  const query = source.getRepository('strategy_videos').createQueryBuilder()
    .select([
      'id', 'track', 'category',
      'title', 'duration_label AS durationLabel', 'video_url AS videoUrl',
      'thumbnail_url AS thumbnailUrl', 'sort_order AS sortOrder',
    ])
    .where('is_active = 1')
    .orderBy('sort_order', 'ASC')
    .addOrderBy('id', 'DESC');
  if (track === 'academic' || track === 'core') query.andWhere("track IN (:track, 'both')", { track });
  const rows = await query.getRawMany();
  return rows;
}

export async function upsertStudyToolItem(item) {
  const source = await getDataSource('cms');
  const res = await source.createQueryBuilder().insert().into('study_tools_items')
    .values(scalarFields({
      track: item.track || 'both',
      tool_type: item.toolType || 'templates',
      title: item.title,
      category: item.category || null,
      payload_json: serializeJsonParam(item.payload, {}),
      sort_order: Number(item.sortOrder) || 0,
    }))
    .updateEntity(false).execute();
  return { id: res.raw.insertId };
}
