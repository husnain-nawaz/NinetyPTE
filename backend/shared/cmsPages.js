import { getPublicPagePath } from './publicPages.js';

export const LANDING_PAGE_PREFIX = '/landing/';
export const BLOG_PAGE_PREFIX = '/blog/';
export const LANDING_SLUG_PATTERN = '[a-z0-9]+(-[a-z0-9]+)*';
export const LANDING_SLUG_MAX_LENGTH = 80;
export const LANDING_NAME_MAX_LENGTH = 160;
export const LEGACY_PUCK_REVISION = 'legacy';
const landingSlugPattern = new RegExp(`^${LANDING_SLUG_PATTERN}$`);

function getSlugPath(path, prefix) {
  if (typeof path !== 'string') return null;
  const normalized = path.toLowerCase().replace(/\/+$/, '');
  if (!normalized.startsWith(prefix)) return null;
  const slug = normalized.slice(prefix.length);
  return slug.length <= LANDING_SLUG_MAX_LENGTH && landingSlugPattern.test(slug) ? normalized : null;
}

export function getLandingPagePath(path) {
  return getSlugPath(path, LANDING_PAGE_PREFIX);
}

export function getBlogPagePath(path) {
  return getSlugPath(path, BLOG_PAGE_PREFIX);
}

export function getManagedPuckPagePath(path) {
  return getLandingPagePath(path) ?? getBlogPagePath(path);
}

export function getManagedPermalink(path, slug) {
  const prefix = getLandingPagePath(path) ? LANDING_PAGE_PREFIX : getBlogPagePath(path) ? BLOG_PAGE_PREFIX : '';
  if (!prefix || typeof slug !== 'string') return null;
  const value = slug.trim().toLowerCase();
  return value.length <= LANDING_SLUG_MAX_LENGTH && landingSlugPattern.test(value) ? prefix + value : null;
}

export function getLandingPageSeo(data) {
  const props = data?.root?.props;
  return { ...props?.seo, title: props?.seo?.title || props?.pageTitle };
}

export function getPublicCmsPagePath(path) {
  return getPublicPagePath(path) ?? getManagedPuckPagePath(path);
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
