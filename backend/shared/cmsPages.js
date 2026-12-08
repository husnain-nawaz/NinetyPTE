import { getPublicBlogPostPath, getPublicPagePath } from './publicPages.js';

export const LANDING_PAGE_PREFIX = '/landing/';
export const LANDING_SLUG_PATTERN = '[a-z0-9]+(-[a-z0-9]+)*';
export const LANDING_SLUG_MAX_LENGTH = 80;
export const LANDING_NAME_MAX_LENGTH = 160;
export const LEGACY_PUCK_REVISION = 'legacy';
const landingSlugPattern = new RegExp(`^${LANDING_SLUG_PATTERN}$`);

export function getLandingPagePath(path) {
  if (typeof path !== 'string') return null;
  const normalized = path.toLowerCase().replace(/\/+$/, '');
  if (!normalized.startsWith(LANDING_PAGE_PREFIX)) return null;
  const slug = normalized.slice(LANDING_PAGE_PREFIX.length);
  return slug.length <= LANDING_SLUG_MAX_LENGTH && landingSlugPattern.test(slug) ? normalized : null;
}

export function getPublicCmsPagePath(path) {
  return getPublicPagePath(path) ?? getLandingPagePath(path);
}

export function getPublicWebsitePath(path) {
  return getPublicCmsPagePath(path) ?? getPublicBlogPostPath(path);
}

export function applyLandingPageDetails(data, { pageTitle, seoTitle, metaDescription }) {
  const props = data.root?.props || {};
  return {
    ...data,
    root: {
      ...data.root,
      props: {
        ...props,
        pageTitle,
        seo: { ...props.seo, title: seoTitle, description: metaDescription },
      },
    },
  };
}
