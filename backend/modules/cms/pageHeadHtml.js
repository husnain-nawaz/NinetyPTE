const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

export function renderSitemapXml(pages, origin, redirects) {
  const urls = pages.flatMap(({ path, seo }) => {
    if (seo.noIndex || seo.excludeFromSitemap || redirects.has(path)) return [];
    const url = new URL(path, origin);
    const canonical = new URL(seo.canonicalUrl || path, origin);
    canonical.hash = '';
    if (canonical.href !== url.href) return [];
    return `  <url><loc>${escapeHtml(url.href)}</loc></url>`;
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}

export function renderPageHeadHtml(html, path, head, blockSearchIndexing, siteTheme) {
  const tags = head.tags.map(([tag, attributes, content]) => {
    const props = Object.entries(attributes).map(([name, value]) => `${name}="${escapeHtml(value)}"`).join(' ');
    if (tag === 'script') return `<script data-page-seo ${props}>${content.replace(/</g, '\\u003c')}</script>`;
    return `<${tag} data-page-seo ${props}>`;
  }).join('\n    ');
  const themeTag = '<script type="application/json" id="site-theme-config">';
  const themeJson = siteTheme ? JSON.stringify(siteTheme).replace(/</g, '\\u003c') : '';

  return html
    .replace('<head>', () => `<head data-page-seo-path="${escapeHtml(path)}" data-search-indexing-blocked="${Boolean(blockSearchIndexing)}">`)
    .replace(`${themeTag}</script>`, () => `${themeTag}${themeJson}</script>`)
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(head.title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, () => `<meta name="description" content="${escapeHtml(head.description)}">`)
    .replace(/<meta\s+name="robots"[^>]*>/i, '')
    .replace('</head>', () => `    ${tags}\n  </head>`);
}
