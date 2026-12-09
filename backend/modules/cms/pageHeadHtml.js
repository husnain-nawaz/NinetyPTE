const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

export function renderPageHeadHtml(html, path, head, { hasPuckSections = false } = {}) {
  const tags = head.tags.map(([tag, attributes]) => {
    const props = Object.entries(attributes).map(([name, value]) => `${name}="${escapeHtml(value)}"`).join(' ');
    return `<${tag} data-page-seo ${props}>`;
  }).join('\n    ');

  return html
    .replace('<head>', () => {
      const escapedPath = escapeHtml(path);
      const sections = hasPuckSections ? ` data-puck-sections-path="${escapedPath}"` : '';
      return `<head data-page-seo-path="${escapedPath}"${sections}>`;
    })
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(head.title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, () => `<meta name="description" content="${escapeHtml(head.description)}">`)
    .replace(/<meta\s+name="robots"[^>]*>/i, '')
    .replace('</head>', () => `    ${tags}\n  </head>`);
}
