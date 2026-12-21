import { auditPage, auditSite } from '@power-seo/audit';
import { calculateKeywordDensity, getTextStatistics } from '@power-seo/core';
import { analyzeAltText, analyzeImageFormats, auditLazyLoading } from '@power-seo/images';
import { analyzeLinkEquity, buildLinkGraph, findOrphanPages, suggestLinks } from '@power-seo/links';
import { getPublicCmsPagePath } from '../../../backend/shared/cmsPages.js';
import { readSeoPageContent } from './analyzePublicPage';

export function schemaEntries(json) {
  try {
    const schema = JSON.parse(json);
    if (!schema || typeof schema !== 'object') return [];
    const entries = Array.isArray(schema) ? schema : Array.isArray(schema['@graph']) ? schema['@graph'] : [schema];
    return entries.filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry));
  } catch {
    return [];
  }
}

export function readSeoSnapshot(document, main) {
  const origin = document.location.origin;
  const url = `${origin}${document.location.pathname}`;
  const meta = (selector) => document.head.querySelector(selector)?.content;
  const nav = document.defaultView?.performance.getEntriesByType('navigation')[0];
  const internalLinks = new Set();
  const externalLinks = new Set();
  for (const anchor of main.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('#')) continue;
    try {
      const link = new URL(href, document.baseURI);
      if (!['http:', 'https:'].includes(link.protocol)) continue;
      if (link.origin === origin) internalLinks.add(`${origin}${link.pathname}`);
      else externalLinks.add(link.href);
    } catch { /* Ignore malformed content links. */ }
  }
  const images = [...main.querySelectorAll('img[src], img[srcset]')].flatMap((image) => {
    const src = image.currentSrc || image.src;
    if (!/^https?:\/\//.test(src)) return [];
    const rect = image.getBoundingClientRect();
    return [{
      src, alt: image.getAttribute('alt') ?? undefined,
      width: image.naturalWidth || undefined, height: image.naturalHeight || undefined,
      loading: image.getAttribute('loading') ?? undefined, decoding: image.getAttribute('decoding') ?? undefined,
      srcset: image.getAttribute('srcset') ?? undefined, sizes: image.getAttribute('sizes') ?? undefined,
      ...(rect.width > 0 && rect.height > 0 && { isAboveFold: rect.top < document.documentElement.clientHeight }),
    }];
  });
  const html = readSeoPageContent(main);
  const bodyLinks = main.querySelectorAll('a[sponsored], a[rel~="sponsored"]');
  const schema = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => schemaEntries(script.textContent));
  const headings = [...main.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((heading) => `${heading.tagName.toLowerCase()}: ${heading.textContent.trim()}`);
  return {
    html, url, images, headings, title: document.title,
    description: meta('meta[name="description"]'),
    canonical: document.head.querySelector('link[rel="canonical"]')?.href,
    robots: meta('meta[name="robots"]'),
    openGraph: { title: meta('meta[property="og:title"]'), description: meta('meta[property="og:description"]'), image: meta('meta[property="og:image"]') },
    internalLinks: [...internalLinks], externalLinks: [...externalLinks], schema,
    locale: document.documentElement.lang,
    heading: main.querySelector('h1')?.textContent?.trim(),
    author: meta('meta[name="author"]'),
    publishDate: meta('meta[property="article:published_time"]'), modifiedDate: meta('meta[property="article:modified_time"]'),
    hasAffiliateLinks: bodyLinks.length ? true : undefined,
    statusCode: nav?.responseStatus || undefined,
    responseTime: nav?.responseStart > nav?.requestStart ? Math.round(nav.responseStart - nav.requestStart) : undefined,
    contentLength: nav?.decodedBodySize || undefined,
  };
}

export function technicalAuditInput(snapshot, overrides = {}) {
  const focusKeyphrase = overrides.focusKeyphrase;
  return {
    ...snapshot,
    metaDescription: snapshot.description,
    wordCount: getTextStatistics(snapshot.html).wordCount,
    keywordDensity: focusKeyphrase ? calculateKeywordDensity(focusKeyphrase, snapshot.html).density : undefined,
    headings: snapshot.headings.some((heading) => heading.startsWith('h1:')) ? snapshot.headings : [],
    ...overrides,
  };
}

export function inspectPage(snapshot, head, keyphrase) {
  const technical = auditPage(technicalAuditInput(snapshot, {
    title: head.title, metaDescription: head.description, canonical: head.canonicalUrl,
    robots: head.robots, openGraph: head.social, schema: head.schema ? schemaEntries(head.schema) : [], focusKeyphrase: keyphrase,
  }));
  const alt = analyzeAltText(snapshot.images, keyphrase);
  const loading = auditLazyLoading(snapshot.images);
  const formats = analyzeImageFormats(snapshot.images);
  return { technical, alt, loading, formats };
}

export function buildSiteReport(outcomes, pages, origin) {
  const completed = Object.values(outcomes).flatMap(({ snapshot }) => snapshot ? [snapshot] : []);
  if (!completed.length) return null;
  const focus = new Map(pages.map(({ path, focusKeyphrase }) => [path, focusKeyphrase]));
  const audit = auditSite({ pages: completed.map((snapshot) => technicalAuditInput(snapshot, { focusKeyphrase: focus.get(new URL(snapshot.url).pathname) })) });
  const scannedUrls = new Set(completed.map(({ url }) => url));
  const graphPages = completed.map((page) => ({
    url: page.url, title: page.title, content: page.html,
    links: page.internalLinks.flatMap((link) => {
      const target = new URL(link);
      const canonical = getPublicCmsPagePath(target.pathname);
      const url = `${target.origin}${canonical}`;
      return scannedUrls.has(url) ? [url] : [];
    }),
  }));
  const graph = buildLinkGraph(graphPages);
  return {
    audit, graph, completed,
    orphans: findOrphanPages(graph, [`${origin}/`]),
    suggestions: suggestLinks(graphPages, { maxSuggestions: 25 }),
    equity: analyzeLinkEquity(graph),
  };
}
