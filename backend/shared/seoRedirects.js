import { getPublicCmsPagePath } from './cmsPages.js';

export const SEO_REDIRECT_LIMIT = 250;

export function normalizeSeoRedirectPath(input) {
  if (typeof input !== 'string' || input.length > 191) return '';
  const path = input.trim().toLowerCase().replace(/\/+$/, '') || (input.trim() === '/' ? '/' : '');
  if (!/^\/(?:[a-z0-9]+(?:[-/][a-z0-9]+)*)?$/.test(path) || !getPublicCmsPagePath(path)) return '';
  return path;
}

export function normalizeSeoRedirects(input) {
  if (!Array.isArray(input) || input.length > SEO_REDIRECT_LIMIT) return null;
  const sources = new Set();
  const rules = [];
  for (const entry of input) {
    const from = normalizeSeoRedirectPath(entry?.from);
    const to = getPublicCmsPagePath(normalizeSeoRedirectPath(entry?.to));
    const status = entry?.status;
    if (!from || !to || from === to || sources.has(from) || ![301, 302].includes(status)) return null;
    sources.add(from);
    rules.push({ from, to, status });
  }
  return rules.some(({ to }) => sources.has(to)) ? null : rules;
}
