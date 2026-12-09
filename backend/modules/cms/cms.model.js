import { randomUUID } from 'node:crypto';
import { Like } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { getBlogPageSeo, getBlogPageStatus, getBlogPageSummary, getLegacyBlogDraft, getLegacyBlogPost } from '../../shared/blogPages.js';
import { applyLandingPageDetails, BLOG_PAGE_PREFIX, getBlogPagePath, getLandingPagePath, getManagedPuckPagePath, getPublicCmsPagePath, LEGACY_PUCK_REVISION } from '../../shared/cmsPages.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { countPuckBlocks } from '../../shared/puckContent.js';
import { normalizePageSeo } from '../../shared/pageSeo.js';
import { BLOG_POSTS } from '../../shared/publicBlogData.js';

let puckPagesTableReady;
const PAGE_HEAD_TTL_MS = 30_000;
const MAX_CACHED_PAGE_HEADS = 128;
const publicPageHeads = new Map();

function requirePublicPagePath(path) {
  const canonicalPath = getPublicCmsPagePath(path);
  if (!canonicalPath) throw Object.assign(new Error('Puck is available for public website pages only.'), { statusCode: 404 });
  return canonicalPath;
}

function pageRevision(page) {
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
    revision: pageRevision(page),
  };
}

async function withCurrentManagedPage(path, expectedRevision, update) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  return source.transaction(async (manager) => {
    const pages = manager.getRepository('puck_pages');
    const row = await pages.findOne({ where: { path }, lock: { mode: 'pessimistic_write' } });
    const page = row ? parseJsonColumn(row.data_json, {}) : getLegacyBlogDraft(path);
    if (!page) throw Object.assign(new Error('This page is unavailable. Reopen it from Super Admin.'), { statusCode: 404 });
    if (expectedRevision !== pageRevision(page)) throw pageChanged();
    return update(pages, page, Boolean(row));
  });
}

function pageChanged() {
  return Object.assign(new Error('This page changed. Reopen it from Super Admin and try again.'), { statusCode: 409 });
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

export async function getPuckPage(requestedPath, { editor = false } = {}) {
  const path = requirePublicPagePath(requestedPath);
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const row = await source.getRepository('puck_pages').findOneBy({ path });
  const data = parseJsonColumn(row?.data_json) ?? (editor ? getLegacyBlogDraft(path) : null);
  if (!editor && getBlogPagePath(path) && getBlogPageStatus(path, data) !== 'published') return null;
  return data;
}

export function getPublicPageHead(requestedPath) {
  const path = requirePublicPagePath(requestedPath);
  const now = Date.now();
  const cached = publicPageHeads.get(path);
  if (cached && cached.expiresAt > now) return cached.value;

  publicPageHeads.delete(path);
  if (publicPageHeads.size >= MAX_CACHED_PAGE_HEADS) publicPageHeads.delete(publicPageHeads.keys().next().value);
  const blog = Boolean(getBlogPagePath(path));
  const value = getPuckPage(path, { editor: blog && !getLegacyBlogPost(path) }).then((data) => {
    if (blog) {
      const status = getBlogPageStatus(path, data);
      if (status === 'scheduled') {
        const entry = publicPageHeads.get(path);
        // A cached 404 must expire when the post becomes public.
        if (entry?.value === value) entry.expiresAt = Math.min(entry.expiresAt, Date.parse(data.publishedAt));
      }
      if (status !== 'published') return { hasBlocks: false, seo: {} };
      return { hasBlocks: true, seo: normalizePageSeo(getBlogPageSeo(path, data)) || {} };
    }
    const hasBlocks = Boolean(data?.content?.length);
    const seo = data?.root?.props?.seo;
    const unpublished = getManagedPuckPagePath(path) && !hasBlocks;
    return { hasBlocks, seo: unpublished ? {} : normalizePageSeo(seo) || {} };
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
  const now = Date.now();
  const pages = rows
    .filter(({ path }) => getPublicCmsPagePath(path) === path)
    .map((row) => {
      const parsed = parseJsonColumn(row?.data_json);
      return {
        path: row.path,
        blockCount: countPuckBlocks(parsed),
        pageTitle: String(parsed?.root?.props?.pageTitle || '').trim(),
        hasSeo: Object.keys(normalizePageSeo(parsed?.root?.props?.seo) || {}).length > 0,
        ...(parsed && getLandingPagePath(row.path) ? landingSummary(row.path, parsed) : {}),
        ...(getBlogPagePath(row.path) ? getBlogPageSummary(row.path, parsed, now) : {}),
      };
    })
    .filter((entry) => entry.status === 'draft' || entry.status === 'scheduled'
      ? includeDrafts
      : entry.blockCount > 0 || entry.hasSeo);
  const storedPaths = new Set(pages.map(({ path }) => path));
  for (const post of BLOG_POSTS) {
    const path = `${BLOG_PAGE_PREFIX}${post.slug}`;
    if (!storedPaths.has(path)) pages.push({ ...getBlogPageSummary(path), blockCount: post.sections.length, hasSeo: true });
  }
  return pages.sort((a, b) => a.path.localeCompare(b.path));
}

export async function listPublishedBlogPages() {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('puck_pages').find({ where: { path: Like(`${BLOG_PAGE_PREFIX}%`) } });
  const now = Date.now();
  return rows.flatMap(({ path, data_json }) => {
    if (getBlogPagePath(path) !== path) return [];
    const data = parseJsonColumn(data_json);
    return data?.content?.length && getBlogPageStatus(path, data, now) === 'published' ? [getBlogPageSummary(path, data, now)] : [];
  });
}

export async function createManagedPuckPage(details) {
  const path = getManagedPuckPagePath(details.path);
  if (!path) throw Object.assign(new Error('Choose a valid public URL.'), { statusCode: 400 });
  if (getLegacyBlogPost(path)) throw Object.assign(new Error('A blog post already uses this URL.'), { statusCode: 409 });
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const blog = Boolean(getBlogPagePath(path));
  const draft = { content: [], revision: randomUUID() };
  if (blog) draft.root = { props: { blogExcerpt: details.metaDescription } };
  const data = applyLandingPageDetails(draft, {
    ...details,
    seoTitle: details.seoTitle || details.pageTitle,
  });
  try {
    await source.getRepository('puck_pages').insert({ path, data_json: serializeJsonParam(data) });
  } catch (error) {
    handleLandingPathCollision(error);
  }
  publicPageHeads.delete(path);
  return blog ? { ...getBlogPageSummary(path, data), revision: pageRevision(data) } : landingSummary(path, data);
}

export async function updateLandingPage(requestedPath, details, revision) {
  const path = getLandingPagePath(requestedPath);
  const nextPath = getLandingPagePath(details.path);
  if (!path || !nextPath) throw Object.assign(new Error('Choose a public landing page URL.'), { statusCode: 400 });
  try {
    const saved = await withCurrentManagedPage(path, revision, async (pages, current) => {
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

export async function publishPuckPage(requestedPath, data, revision, { publicationMode = 'publish', publishAt } = {}) {
  const path = requirePublicPagePath(requestedPath);
  if (getManagedPuckPagePath(path)) {
    try {
      const saved = await withCurrentManagedPage(path, revision, async (pages, current, exists) => {
        const page = { ...data, revision: randomUUID() };
        if (getBlogPagePath(path)) {
          const now = Date.now();
          const wasPublished = getBlogPageStatus(path, current, now) === 'published';
          if (wasPublished && publicationMode !== 'publish') {
            throw Object.assign(new Error('This post is already published.'), { statusCode: 409 });
          }
          if (publicationMode === 'draft') {
            page.publicationStatus = 'draft';
          } else if (publicationMode === 'schedule') {
            if (!(Date.parse(publishAt) > now)) {
              throw Object.assign(new Error('Choose a publish time in the future.'), { statusCode: 400 });
            }
            page.publishedAt = publishAt;
          } else if (!getLegacyBlogPost(path)) {
            page.publishedAt = (wasPublished && current.publishedAt) || new Date(now).toISOString();
          }
        }
        const row = { data_json: serializeJsonParam(page) };
        if (exists) await pages.update({ path }, row);
        else await pages.insert({ path, ...row });
        return page;
      });
      publicPageHeads.delete(path);
      return saved;
    } catch (error) {
      const code = error.driverError?.code || error.code;
      if (code === 'ER_DUP_ENTRY' || code === 'ER_LOCK_DEADLOCK') throw pageChanged();
      throw error;
    }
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
  if (getBlogPagePath(path)) throw Object.assign(new Error('This action is unavailable for blog posts.'), { statusCode: 404 });
  if (getLandingPagePath(path)) {
    await withCurrentManagedPage(path, revision, (pages) => pages.delete({ path }));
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
