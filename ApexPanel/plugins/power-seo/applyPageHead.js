import { resolvePageHead } from '../../../backend/shared/pageSeo.js';

export function applyPageHead(path, seo, missing = false) {
  const { head } = document;
  const blockSearchIndexing = head.dataset.searchIndexingBlocked === 'true';
  const { title, description, tags } = resolvePageHead({ path, origin: window.location.origin, seo, missing, blockSearchIndexing });
  document.title = title;
  const descriptionTag = head.querySelector('meta[name="description"]');
  if (descriptionTag) descriptionTag.content = description;

  head.querySelectorAll('[data-page-seo], meta[name="robots"]').forEach((tag) => tag.remove());
  for (const [type, attributes, content] of tags) {
    const tag = document.createElement(type);
    tag.setAttribute('data-page-seo', '');
    for (const [name, value] of Object.entries(attributes)) tag.setAttribute(name, value);
    if (content) tag.textContent = content;
    head.append(tag);
  }
  head.dataset.pageSeoPath = path || '';
}
