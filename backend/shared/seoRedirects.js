import { getPublicCmsPagePath } from './cmsPages.js';

export const SEO_REDIRECT_LIMIT = 250;
export const SEO_REDIRECT_CODES = { 301: '301 Permanent', 302: '302 Temporary', 307: '307 Temporary (preserve method)', 308: '308 Permanent (preserve method)', 410: '410 Gone' };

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
    const status = entry?.status;
    if (!from || sources.has(from) || typeof status !== 'number' || !Object.hasOwn(SEO_REDIRECT_CODES, status)) return null;
    const to = status === 410 ? '' : getPublicCmsPagePath(normalizeSeoRedirectPath(entry?.to));
    if (status !== 410 && (!to || from === to)) return null;
    sources.add(from);
    rules.push({ from, to, status });
  }
  return rules.some(({ to }) => sources.has(to)) ? null : rules;
}
