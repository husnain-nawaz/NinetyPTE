import { randomUUID } from 'node:crypto';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { applyLandingPageDetails, getLandingPagePath, getPublicCmsPagePath, LEGACY_PUCK_REVISION } from '../../shared/cmsPages.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { countPuckBlocks } from '../../shared/puckContent.js';
import { normalizePageSeo } from '../../shared/pageSeo.js';

let puckPagesTableReady;
const PAGE_HEAD_TTL_MS = 30_000;
const MAX_CACHED_PAGE_HEADS = 128;
const publicPageHeads = new Map();

function requirePublicPagePath(path) {
  const canonicalPath = getPublicCmsPagePath(path);
  if (!canonicalPath) throw Object.assign(new Error('Puck is available for public website pages only.'), { statusCode: 404 });
  return canonicalPath;
}

function landingRevision(page) {
  return page.revision || LEGACY_PUCK_REVISION;
}

function landingSummary(path, page) {
  const props = page.root?.props || {};
  return {
    path,
    pageTitle: props.pageTitle || '',
    seoTitle: props.seo?.title || '',
    metaDescription: props.seo?.description || '',
    status: page.content?.length ? 'published' : 'draft',
    revision: landingRevision(page),
  };
}

async function withCurrentLandingPage(path, expectedRevision, update) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  return source.transaction(async (manager) => {
    const pages = manager.getRepository('puck_pages');
    const row = await pages.findOne({ where: { path }, lock: { mode: 'pessimistic_write' } });
    if (!row) throw Object.assign(new Error('This page is unavailable. Open Pages to find or create it.'), { statusCode: 404 });
    const page = parseJsonColumn(row.data_json, {});
    if (expectedRevision !== landingRevision(page)) {
      throw Object.assign(new Error('This page changed. Reopen it from Pages and try again.'), { statusCode: 409 });
    }
    return update(pages, page);
  });
}

function handleLandingPathCollision(error) {
  if (error.code === 'ER_DUP_ENTRY' || error.driverError?.code === 'ER_DUP_ENTRY') {
    throw Object.assign(new Error('A page already uses this URL.'), { statusCode: 409 });
  }
  throw error;
}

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

export async function getPuckPage(requestedPath) {
  const path = requirePublicPagePath(requestedPath);
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const row = await source.getRepository('puck_pages').findOneBy({ path });
  return parseJsonColumn(row?.data_json);
}

export function getPublicPageHead(requestedPath) {
  const path = requirePublicPagePath(requestedPath);
  const now = Date.now();
  const cached = publicPageHeads.get(path);
  if (cached && cached.expiresAt > now) return cached.value;

  publicPageHeads.delete(path);
  if (publicPageHeads.size >= MAX_CACHED_PAGE_HEADS) publicPageHeads.delete(publicPageHeads.keys().next().value);
  const value = getPuckPage(path).then((data) => {
    const hasBlocks = Boolean(data?.content?.length);
    const unpublished = getLandingPagePath(path) && !hasBlocks;
    return { hasBlocks, seo: unpublished ? {} : normalizePageSeo(data?.root?.props?.seo) || {} };
  }).catch((error) => {
    if (publicPageHeads.get(path)?.value === value) publicPageHeads.delete(path);
    throw error;
  });
  publicPageHeads.set(path, { value, expiresAt: now + PAGE_HEAD_TTL_MS });
  return value;
}

export async function listPuckPages({ includeDrafts = false } = {}) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('puck_pages').find();
  return rows
    .filter(({ path }) => getPublicCmsPagePath(path) === path)
    .map((row) => {
      const parsed = parseJsonColumn(row?.data_json);
      return {
        path: row.path,
        blockCount: countPuckBlocks(parsed),
        pageTitle: String(parsed?.root?.props?.pageTitle || '').trim(),
        hasSeo: Object.keys(normalizePageSeo(parsed?.root?.props?.seo) || {}).length > 0,
        ...(parsed && getLandingPagePath(row.path) ? landingSummary(row.path, parsed) : {}),
      };
    })
    .filter((entry) => entry.status === 'draft' ? includeDrafts : entry.blockCount > 0 || entry.hasSeo)
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function createLandingPage(details) {
  const path = getLandingPagePath(details.path);
  if (!path) throw Object.assign(new Error('Choose a public landing page URL.'), { statusCode: 400 });
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const data = applyLandingPageDetails({ content: [], revision: randomUUID() }, {
    ...details,
    seoTitle: details.seoTitle || details.pageTitle,
  });
  try {
    await source.getRepository('puck_pages').insert({ path, data_json: serializeJsonParam(data) });
  } catch (error) {
    handleLandingPathCollision(error);
  }
  publicPageHeads.delete(path);
  return landingSummary(path, data);
}

export async function updateLandingPage(requestedPath, details, revision) {
  const path = getLandingPagePath(requestedPath);
  const nextPath = getLandingPagePath(details.path);
  if (!path || !nextPath) throw Object.assign(new Error('Choose a public landing page URL.'), { statusCode: 400 });
  try {
    const saved = await withCurrentLandingPage(path, revision, async (pages, current) => {
      const data = { ...applyLandingPageDetails(current, details), revision: randomUUID() };
      await pages.update({ path }, { path: nextPath, data_json: serializeJsonParam(data) });
      return landingSummary(nextPath, data);
    });
    publicPageHeads.delete(path);
    publicPageHeads.delete(nextPath);
    return saved;
  } catch (error) {
    handleLandingPathCollision(error);
  }
}

export async function publishPuckPage(requestedPath, data, revision) {
  const path = requirePublicPagePath(requestedPath);
  if (getLandingPagePath(path)) {
    const saved = await withCurrentLandingPage(path, revision, async (pages) => {
      const page = { ...data, revision: randomUUID() };
      await pages.update({ path }, { data_json: serializeJsonParam(page) });
      return page;
    });
    publicPageHeads.delete(path);
    return saved;
  }
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  await source.createQueryBuilder().insert().into('puck_pages')
    .values({ path, data_json: serializeJsonParam(data) })
    .orUpdate(['data_json'])
    .updateEntity(false).execute();
  publicPageHeads.delete(path);
  return data;
}

export async function deletePuckPage(requestedPath, revision) {
  const path = requirePublicPagePath(requestedPath);
  if (getLandingPagePath(path)) {
    await withCurrentLandingPage(path, revision, (pages) => pages.delete({ path }));
    publicPageHeads.delete(path);
    return true;
  }
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const result = await source.getRepository('puck_pages').delete({ path });
  publicPageHeads.delete(path);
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
