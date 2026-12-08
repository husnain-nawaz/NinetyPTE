export const DEFAULT_SEO_TITLE = 'NinetyPTE - AI Powered PTE Academic & Core Practice Platform';
export const DEFAULT_SEO_DESCRIPTION = 'Master PTE Academic & Core with official exam simulation, real question bank, instant AI scoring, and full-length mock tests.';
export const NON_PUBLIC_ROBOTS = 'noindex, nofollow';

export const SEO_LIMITS = {
  title: 160,
  description: 320,
  focusKeyphrase: 160,
  canonicalUrl: 2048,
  socialTitle: 160,
  socialDescription: 320,
  socialImage: 2048,
};

const URL_FIELDS = new Set(['canonicalUrl', 'socialImage']);

function isSeoUrl(value) {
  const hasControlCharacter = [...value].some((character) => character < ' ' || character.charCodeAt(0) === 127);
  if (/[\s\\]/.test(value) || hasControlCharacter) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

export function normalizePageSeo(input) {
  if (input == null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) return null;

  const seo = {};
  for (const [field, limit] of Object.entries(SEO_LIMITS)) {
    const raw = input[field];
    if (raw == null || raw === '') continue;
    if (typeof raw !== 'string' || raw.length > limit) return null;
    const value = raw.trim();
    if (!value) continue;
    if (URL_FIELDS.has(field) && !isSeoUrl(value)) return null;
    seo[field] = URL_FIELDS.has(field) ? value : value.replace(/\s+/g, ' ');
  }
  if (input.noIndex != null && typeof input.noIndex !== 'boolean') return null;
  if (input.noIndex) seo.noIndex = true;
  return seo;
}

export function resolvePageHead({ path, origin, seo = {}, missing = false }) {
  const title = seo.title || DEFAULT_SEO_TITLE;
  const description = seo.description || DEFAULT_SEO_DESCRIPTION;
  const robots = !path ? NON_PUBLIC_ROBOTS : seo.noIndex || missing ? 'noindex,follow' : 'index,follow';
  const robotsTag = ['meta', { name: 'robots', content: robots }];
  if (!path) return { title, description, robots, tags: [robotsTag] };

  const canonical = new URL(seo.canonicalUrl || path, origin);
  canonical.hash = '';
  const image = seo.socialImage ? new URL(seo.socialImage, origin).href : '';
  const socialTitle = seo.socialTitle || title;
  const socialDescription = seo.socialDescription || description;
  const tags = [
    ['link', { rel: 'canonical', href: canonical.href }],
    robotsTag,
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:url', content: canonical.href }],
    ['meta', { property: 'og:title', content: socialTitle }],
    ['meta', { property: 'og:description', content: socialDescription }],
    ['meta', { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' }],
    ['meta', { name: 'twitter:title', content: socialTitle }],
    ['meta', { name: 'twitter:description', content: socialDescription }],
  ];
  if (image) {
    tags.push(['meta', { property: 'og:image', content: image }], ['meta', { name: 'twitter:image', content: image }]);
  }
  return { title, description, canonicalUrl: canonical.href, robots, tags };
}
