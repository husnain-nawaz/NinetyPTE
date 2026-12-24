import { randomUUID } from 'node:crypto';
import { Like } from 'typeorm';
import { scalarFields } from '../../database/parameters.js';
import { ensureTables } from '../../database/schema.js';
import { getDataSource } from '../../config/database.js';
import { APEX_PANEL_NAME } from '../../shared/apexPanel.js';
import { getBlogPageSeo, getBlogPageStatus, getBlogPageSummary, getLegacyBlogDraft, getLegacyBlogPost } from '../../shared/blogPages.js';
import { applyLandingPageDetails, BLOG_PAGE_PREFIX, getBlogPagePath, getLandingPagePath, getLandingPageSeo, getManagedPuckPagePath, getPublicCmsPagePath, LEGACY_PUCK_REVISION } from '../../shared/cmsPages.js';
import { parseJsonColumn, serializeJsonParam } from '../../shared/jsonUtils.js';
import { countPuckBlocks } from '../../shared/puckContent.js';
import { getFocusKeywords, MAX_FOCUS_KEYWORDS, normalizePageSeo } from '../../shared/pageSeo.js';
import { BLOG_POSTS } from '../../shared/publicBlogData.js';
import { PUBLIC_PAGE_GROUPS } from '../../shared/publicPages.js';
import { ensureSeoRedirectTable, invalidateSeoRedirectMap, updatePermalinkRedirects } from './seoRedirects.model.js';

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
  return page?.revision || LEGACY_PUCK_REVISION;
}

function validateFocusKeywords(seo, previousSeo) {
  const keywords = getFocusKeywords(seo);
  if (keywords.length <= MAX_FOCUS_KEYWORDS) return;
  const previous = getFocusKeywords(previousSeo);
  // Existing lists may be over the limit until their keywords are edited.
  if (keywords.length === previous.length && keywords.every((keyword, index) => keyword === previous[index])) return;
  throw Object.assign(new Error(`Use up to ${MAX_FOCUS_KEYWORDS} focus keywords per page.`), { statusCode: 400 });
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

async function withCurrentPage(path, expectedRevision, update) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const managed = Boolean(getManagedPuckPagePath(path));
  return source.transaction(async (manager) => {
    const pages = manager.getRepository('puck_pages');
    const row = await pages.findOne({ where: { path }, lock: { mode: 'pessimistic_write' } });
    const page = row ? parseJsonColumn(row.data_json, {}) : managed ? getLegacyBlogDraft(path) : { content: [] };
    if (!page) throw Object.assign(new Error(`This page is unavailable. Reopen it from ${APEX_PANEL_NAME}.`), { statusCode: 404 });
    const revision = expectedRevision ?? (!managed ? LEGACY_PUCK_REVISION : undefined);
    if (revision !== pageRevision(page)) throw pageChanged();
    return update(pages, page, Boolean(row), manager);
  });
}

function pageChanged() {
  return Object.assign(new Error(`This page changed. Reopen it from ${APEX_PANEL_NAME} and try again.`), { statusCode: 409 });
}

function handlePageWriteConflict(error) {
  const code = error.driverError?.code || error.code;
  if (code === 'ER_DUP_ENTRY' || code === 'ER_LOCK_DEADLOCK') throw pageChanged();
  throw error;
}

function handlePermalinkConflict(error) {
  if (error.code === 'ER_DUP_ENTRY' || error.driverError?.code === 'ER_DUP_ENTRY') {
    throw Object.assign(new Error('A page already uses this URL.'), { statusCode: 409 });
  }
  handlePageWriteConflict(error);
}

async function withPagePermalink(path, nextPath, revision, write) {
  const moving = path !== nextPath;
  if (moving) {
    const match = getBlogPagePath(path) ? getBlogPagePath : getLandingPagePath;
    if (!match(path) || match(nextPath) !== nextPath || getLegacyBlogPost(path)) {
      throw Object.assign(new Error('This page has a fixed URL.'), { statusCode: 400 });
    }
    if (getLegacyBlogPost(nextPath)) throw Object.assign(new Error('A blog post already uses this URL.'), { statusCode: 409 });
    await ensureSeoRedirectTable();
  }
  try {
    const saved = await withCurrentPage(path, revision, async (pages, current, exists, manager) => {
      if (moving) {
        const published = getBlogPagePath(path) ? getBlogPageStatus(path, current) === 'published' : Boolean(current.content?.length);
        await updatePermalinkRedirects(manager, path, nextPath, published);
      }
      return write(pages, current, exists);
    });
    publicPageHeads.delete(path);
    if (moving) {
      publicPageHeads.delete(nextPath);
      invalidateSeoRedirectMap();
    }
    return saved;
  } catch (error) {
    if (moving) handlePermalinkConflict(error);
    handlePageWriteConflict(error);
  }
}

function ensurePuckPagesTable() {
  puckPagesTableReady ??= ensureTables('cms', ['puck_pages', 'puck_page_recycle_bin']).catch((error) => {
    puckPagesTableReady = undefined;
    throw error;
  });
  return puckPagesTableReady;
}

export async function ensureCmsTables() {
  await ensureTables('cms', ['blog_posts', 'study_tools_items', 'strategy_videos', 'job_listings']);
}

export async function getPuckPage(requestedPath, { editor = false } = {}) {
  const path = requirePublicPagePath(requestedPath);
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const row = await source.getRepository('puck_pages').findOneBy({ path });
  const data = parseJsonColumn(row?.data_json);
  if (editor) {
    const legacy = getLegacyBlogDraft(path);
    if (!data || (legacy && !data.content?.length)) return data ? { ...data, content: legacy.content } : legacy;
  }
  if (!editor && getBlogPagePath(path) && getBlogPageStatus(path, data) !== 'published') return null;
  return data;
}

function describePageSeo(path, data) {
  const props = data?.root?.props;
  const blog = Boolean(getBlogPagePath(path));
  const post = blog ? getBlogPageSummary(path, data) : null;
  return {
    path,
    pageTitle: post?.pageTitle || props?.pageTitle || '',
    revision: pageRevision(data),
    status: blog ? getBlogPageStatus(path, data) : getLandingPagePath(path) && !data?.content?.length ? 'draft' : 'published',
    seo: normalizePageSeo(props?.seo) || {},
    defaults: blog ? normalizePageSeo(getBlogPageSeo(path, { ...data, root: { props: { ...props, seo: undefined } } })) || {}
      : getLandingPagePath(path) ? normalizePageSeo({ title: props?.pageTitle }) || {} : {},
    analysisContext: post ? { authorName: post.author, contentCategory: post.category, publishedOn: post.publishedAt?.slice(0, 10) } : {},
  };
}

export async function getPageSeoSettings(path) {
  const data = await getPuckPage(path, { editor: true });
  if (!data && getManagedPuckPagePath(path)) throw Object.assign(new Error('Page not found.'), { statusCode: 404 });
  return describePageSeo(path, data);
}

export async function savePageSeoSettings(requestedPath, seo, revision, { nextPath, pageTitle } = {}) {
  const path = requirePublicPagePath(requestedPath);
  nextPath ??= path;
  return withPagePermalink(path, nextPath, revision, async (pages, current, exists) => {
    validateFocusKeywords(seo, current.root?.props?.seo);
    const props = { ...current.root?.props, seo: permalinkSeo(seo, path, nextPath) };
    if (pageTitle !== undefined) props.pageTitle = pageTitle;
    const data = {
      ...current,
      // Legacy articles keep rendering their built-in body until edited in Puck.
      content: !exists && getLegacyBlogPost(path) ? [] : current.content,
      root: { ...current.root, props },
      revision: randomUUID(),
    };
    const row = { path: nextPath, data_json: serializeJsonParam(data) };
    if (exists) await pages.update({ path }, row);
    else await pages.insert(row);
    return describePageSeo(nextPath, data);
  });
}

function permalinkSeo(seo, path, nextPath) {
  return path !== nextPath && seo?.canonicalUrl === path ? { ...seo, canonicalUrl: nextPath } : seo;
}

export async function listSitemapPages() {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('puck_pages').find();
  const stored = new Map(rows.map(({ path, data_json }) => [path, parseJsonColumn(data_json)]));
  const paths = new Set(PUBLIC_PAGE_GROUPS.flatMap(({ pages }) => pages.flatMap(([, path, core]) => core ? [path, core] : [path])));
  for (const post of BLOG_POSTS) paths.add(`${BLOG_PAGE_PREFIX}${post.slug}`);
  for (const path of stored.keys()) {
    if (getManagedPuckPagePath(path) === path) paths.add(path);
  }
  return [...paths].flatMap((path) => {
    const { status, seo, defaults } = describePageSeo(path, stored.get(path));
    return status === 'published' ? [{ path, seo: { ...defaults, ...seo } }] : [];
  });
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
    const seo = getLandingPagePath(path) ? getLandingPageSeo(data) : data?.root?.props?.seo;
    const unpublished = getManagedPuckPagePath(path) && !hasBlocks;
    return { hasBlocks, seo: unpublished ? {} : normalizePageSeo(seo) || {} };
  }).catch((error) => {
    if (publicPageHeads.get(path)?.value === value) publicPageHeads.delete(path);
    throw error;
  });
  publicPageHeads.set(path, { value, expiresAt: now + PAGE_HEAD_TTL_MS });
  return value;
}

export async function listPuckPages({ includeDrafts = false, includeKeyphrases = false } = {}) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const rows = await source.getRepository('puck_pages').find();
  const now = Date.now();
  const pages = rows
    .filter(({ path }) => getPublicCmsPagePath(path) === path)
    .map((row) => {
      const parsed = parseJsonColumn(row?.data_json);
      const seo = normalizePageSeo(parsed?.root?.props?.seo) || {};
      const [focusKeyphrase] = includeKeyphrases ? getFocusKeywords(seo) : [];
      return {
        path: row.path,
        blockCount: countPuckBlocks(parsed),
        pageTitle: String(parsed?.root?.props?.pageTitle || '').trim(),
        hasSeo: Object.keys(seo).length > 0,
        ...(focusKeyphrase && { focusKeyphrase }),
        ...(includeKeyphrases && seo.excludeFromSitemap ? { excludeFromSitemap: true } : {}),
        ...(parsed && getLandingPagePath(row.path) ? landingSummary(row.path, parsed) : {}),
        ...(getBlogPagePath(row.path) ? getBlogPageSummary(row.path, parsed, now) : {}),
      };
    })
    .filter((entry) => entry.status === 'draft' || entry.status === 'scheduled'
      ? includeDrafts
      : entry.blockCount > 0 || entry.hasSeo || Boolean(entry.pageTitle));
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
    return getBlogPageStatus(path, data, now) === 'published' ? [getBlogPageSummary(path, data, now)] : [];
  });
}

export async function createManagedPuckPage(details) {
  const path = getManagedPuckPagePath(details.path);
  if (!path) throw Object.assign(new Error('Choose a valid public URL.'), { statusCode: 400 });
  if (getLegacyBlogPost(path)) throw Object.assign(new Error('A blog post already uses this URL.'), { statusCode: 409 });
  await ensurePuckPagesTable();
  await ensureSeoRedirectTable();
  const source = await getDataSource('cms');
  const blog = Boolean(getBlogPagePath(path));
  const draft = { content: [], revision: randomUUID() };
  if (blog) draft.root = { props: { blogExcerpt: details.metaDescription } };
  const data = applyLandingPageDetails(draft, details);
  try {
    await source.transaction(async (manager) => {
      await updatePermalinkRedirects(manager, null, path, false);
      await manager.getRepository('puck_pages').insert({ path, data_json: serializeJsonParam(data) });
    });
  } catch (error) {
    handlePermalinkConflict(error);
  }
  publicPageHeads.delete(path);
  return blog ? { ...getBlogPageSummary(path, data), revision: pageRevision(data) } : landingSummary(path, data);
}

export async function updateLandingPage(requestedPath, details, revision) {
  const path = getLandingPagePath(requestedPath);
  const nextPath = getLandingPagePath(details.path);
  if (!path || !nextPath) throw Object.assign(new Error('Choose a public landing page URL.'), { statusCode: 400 });
  return withPagePermalink(path, nextPath, revision, async (pages, current) => {
    const data = { ...applyLandingPageDetails(current, details), revision: randomUUID() };
    data.root.props.seo = permalinkSeo(data.root.props.seo, path, nextPath);
    await pages.update({ path }, { path: nextPath, data_json: serializeJsonParam(data) });
    return landingSummary(nextPath, data);
  });
}

export async function publishPuckPage(requestedPath, data, revision, { publicationMode = 'publish', publishAt, nextPath } = {}) {
  const path = requirePublicPagePath(requestedPath);
  nextPath ??= path;
  return withPagePermalink(path, nextPath, revision, async (pages, current, exists) => {
    validateFocusKeywords(data.root?.props?.seo, current.root?.props?.seo);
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
    if (page.root?.props?.seo) page.root.props.seo = permalinkSeo(page.root.props.seo, path, nextPath);
    const row = { path: nextPath, data_json: serializeJsonParam(page) };
    if (exists) await pages.update({ path }, row);
    else await pages.insert(row);
    return { ...page, path: nextPath };
  });
}

export async function deletePuckPage(requestedPath, revision) {
  const path = requirePublicPagePath(requestedPath);
  if (getBlogPagePath(path)) throw Object.assign(new Error('This action is unavailable for blog posts.'), { statusCode: 404 });
  const deleted = await withCurrentPage(path, revision, async (pages, current, exists, manager) => {
    if (!exists) return false;
    await manager.getRepository('puck_page_recycle_bin').insert({
      path, name: String(current.root?.props?.pageTitle || path).slice(0, 191), data_json: serializeJsonParam(current),
    });
    await pages.delete({ path });
    return true;
  });
  publicPageHeads.delete(path);
  return deleted;
}

export async function listTrashedPuckPages() {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const pages = await source.getRepository('puck_page_recycle_bin').createQueryBuilder('page')
    .select(['page.id AS id', 'page.path AS path', 'page.name AS name', 'page.deleted_at AS deletedAt'])
    .addSelect("JSON_LENGTH(page.data_json, '$.content')", 'blocks')
    .orderBy('page.id', 'DESC').getRawMany();
  return pages.map(({ id, path, name, blocks, deletedAt }) => ({
    id, path, name, pageTitle: name, kind: path, deletedAt,
    status: Number(blocks) > 0 ? 'published' : 'draft',
  }));
}

export async function restorePuckPage(id) {
  await ensurePuckPagesTable();
  await ensureSeoRedirectTable();
  const source = await getDataSource('cms');
  try {
    const path = await source.transaction(async (manager) => {
      const bin = manager.getRepository('puck_page_recycle_bin');
      const saved = await bin.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!saved) throw Object.assign(new Error('Page not found in the Recycle Bin.'), { statusCode: 404 });
      const path = requirePublicPagePath(saved.path);
      const pages = manager.getRepository('puck_pages');
      if (await pages.findOne({ where: { path }, lock: { mode: 'pessimistic_write' } })) {
        throw Object.assign(new Error('A page already uses this URL. Free up the URL before restoring this copy.'), { statusCode: 409 });
      }
      if (getManagedPuckPagePath(path)) await updatePermalinkRedirects(manager, null, path, false);
      const data = { ...parseJsonColumn(saved.data_json, {}), revision: randomUUID() };
      await pages.insert({ path, data_json: serializeJsonParam(data) });
      await bin.delete({ id });
      return path;
    });
    publicPageHeads.delete(path);
    return path;
  } catch (error) {
    handlePermalinkConflict(error);
  }
}

export async function purgePuckPage(id) {
  await ensurePuckPagesTable();
  const source = await getDataSource('cms');
  const result = await source.getRepository('puck_page_recycle_bin').delete({ id });
  return Boolean(result.affected);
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
