import { APEX_PANEL_NAME, isApexPanelPath } from './apexPanel.js';

export const DEFAULT_SEO_TITLE = 'NinetyPTE - AI Powered PTE Academic & Core Practice Platform';
export const DEFAULT_SEO_DESCRIPTION = 'Master PTE Academic & Core with official exam simulation, real question bank, instant AI scoring, and full-length mock tests.';
export const DEFAULT_SOCIAL_IMAGE_PATH = '/images/ninetypte-social-card.jpg';
const DEFAULT_SOCIAL_IMAGE_ALT = 'NinetyPTE PTE Academic & Core Practice';
export const NON_PUBLIC_ROBOTS = 'noindex, nofollow';
export const SEO_SCHEMA_TYPES = ['none', 'WebPage', 'AboutPage', 'ContactPage', 'Article', 'BlogPosting', 'custom'];
export const IMAGE_PREVIEW_SIZES = ['none', 'standard', 'large'];
export const SEO_JSON_LD_LIMIT = 16000;
export const MAX_FOCUS_KEYWORDS = 5;
export const SEO_INTENTS = ['informational', 'navigational', 'transactional', 'commercial-investigation'];
export const SEO_ANALYSIS_LIMITS = {
  secondaryKeyphrases: 720, contentCategory: 80, language: 20,
  authorName: 120, authorBio: 500, authorJobTitle: 120, authorTopics: 360,
  authorUrl: 2048, reviewerName: 120, reviewerCredentials: 240, reviewerUrl: 2048,
  correctionPolicyUrl: 2048, privacyPolicyUrl: 2048,
};
export const SEO_ANALYSIS_FLAGS = ['isPillarContent', 'isSponsored', 'hasAffiliateLinks'];

export const SEO_LIMITS = {
  title: 160,
  description: 320,
  focusKeyphrase: 160,
  canonicalUrl: 2048,
  socialTitle: 160,
  socialDescription: 320,
  socialImage: 2048,
  socialImageAlt: 300,
  twitterTitle: 160,
  twitterDescription: 320,
  twitterImage: 2048,
  twitterImageAlt: 300,
};

const URL_FIELDS = new Set(['canonicalUrl', 'socialImage', 'twitterImage']);
const FLAGS = ['noIndex', 'noFollow', 'noSnippet', 'excludeFromSitemap'];

export function getFocusKeywords(seo) {
  const keywords = new Map();
  for (const value of [seo?.focusKeyphrase, seo?.analysis?.secondaryKeyphrases]) {
    if (typeof value !== 'string') continue;
    for (const phrase of value.split(',')) {
      const keyword = phrase.trim().replace(/\s+/g, ' ');
      const key = keyword.toLowerCase();
      if (key && !keywords.has(key)) keywords.set(key, keyword);
    }
  }
  return [...keywords.values()];
}

export function focusKeywordPatch(seo, [focusKeyphrase = '', ...secondaryKeyphrases]) {
  return { focusKeyphrase, analysis: { ...seo?.analysis, secondaryKeyphrases: secondaryKeyphrases.join(', ') } };
}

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

function normalizeSeoAnalysis(input) {
  if (input == null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) return null;
  const analysis = {};
  for (const [field, limit] of Object.entries(SEO_ANALYSIS_LIMITS)) {
    const value = input[field];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' || value.length > limit) return null;
    const cleaned = value.trim().replace(/\s+/g, ' ');
    if (!cleaned) continue;
    if (field.endsWith('Url') && !isSeoUrl(cleaned)) return null;
    if (field === 'language' && !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(cleaned)) return null;
    analysis[field] = cleaned;
  }
  for (const field of ['publishedOn', 'updatedOn']) {
    const value = input[field];
    if (value == null || value === '') continue;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
    analysis[field] = value;
  }
  if (input.expectedIntent) {
    if (!SEO_INTENTS.includes(input.expectedIntent)) return null;
    analysis.expectedIntent = input.expectedIntent;
  }
  for (const field of SEO_ANALYSIS_FLAGS) {
    if (input[field] != null && typeof input[field] !== 'boolean') return null;
    if (input[field]) analysis[field] = true;
  }
  return analysis;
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
  for (const flag of FLAGS) {
    if (input[flag] != null && typeof input[flag] !== 'boolean') return null;
    if (input[flag]) seo[flag] = true;
  }
  if (input.imagePreview) {
    if (!IMAGE_PREVIEW_SIZES.includes(input.imagePreview)) return null;
    seo.imagePreview = input.imagePreview;
  }
  if (input.schemaType) {
    if (!SEO_SCHEMA_TYPES.includes(input.schemaType)) return null;
    seo.schemaType = input.schemaType;
  }
  if (seo.schemaType === 'custom') {
    if (typeof input.schemaJson !== 'string' || input.schemaJson.length > SEO_JSON_LD_LIMIT) return null;
    const json = input.schemaJson.trim();
    try {
      const data = JSON.parse(json);
      if (!['https://schema.org', 'https://schema.org/', 'http://schema.org', 'http://schema.org/'].includes(data?.['@context'])) return null;
      const hasType = (item) => {
        const value = item?.['@type'];
        const types = Array.isArray(value) ? value : [value];
        return types.length > 0 && types.every((type) => typeof type === 'string' && Boolean(type.trim()));
      };
      if (!hasType(data) && !(Array.isArray(data['@graph']) && data['@graph'].length && data['@graph'].every(hasType))) return null;
    } catch {
      return null;
    }
    seo.schemaJson = json;
  }
  const analysis = normalizeSeoAnalysis(input.analysis);
  if (!analysis) return null;
  if (Object.keys(analysis).length) seo.analysis = analysis;
  return seo;
}

function structuredData({ type, canonical, title, description, image }) {
  const article = type === 'Article' || type === 'BlogPosting';
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': type,
    url: canonical,
    ...(article ? { headline: title, mainEntityOfPage: canonical } : { name: title }),
    description,
    ...(image ? { image } : {}),
  });
}

export function resolvePageHead({ path, origin, seo = {}, missing = false, blockSearchIndexing = false }) {
  const apexPanel = isApexPanelPath(path);
  const title = apexPanel ? APEX_PANEL_NAME : seo.title || DEFAULT_SEO_TITLE;
  const description = seo.description || DEFAULT_SEO_DESCRIPTION;
  const robots = !path || apexPanel || blockSearchIndexing ? NON_PUBLIC_ROBOTS : [
    seo.noIndex || missing ? 'noindex' : 'index',
    seo.noFollow ? 'nofollow' : 'follow',
    seo.noSnippet && 'nosnippet',
    seo.imagePreview && `max-image-preview:${seo.imagePreview}`,
  ].filter(Boolean).join(',');
  const robotsTag = ['meta', { name: 'robots', content: robots }];
  if (!path || apexPanel) return { title, description, robots, tags: [robotsTag] };

  const canonical = new URL(seo.canonicalUrl || path, origin);
  canonical.hash = '';
  const pageImage = seo.socialImage ? new URL(seo.socialImage, origin).href : '';
  const image = pageImage || (missing ? '' : new URL(DEFAULT_SOCIAL_IMAGE_PATH, origin).href);
  const alt = image && (pageImage ? seo.socialImageAlt || '' : DEFAULT_SOCIAL_IMAGE_ALT);
  const social = { title: seo.socialTitle || title, description: seo.socialDescription || description, image, alt };
  const twitter = {
    title: seo.twitterTitle || social.title,
    description: seo.twitterDescription || social.description,
    image: seo.twitterImage ? new URL(seo.twitterImage, origin).href : image,
    alt: seo.twitterImageAlt || (seo.twitterImage ? '' : alt),
  };
  const schemaType = seo.schemaType || (path.startsWith('/blog/') ? 'BlogPosting' : 'WebPage');
  const schema = missing || schemaType === 'none' ? '' : schemaType === 'custom' ? seo.schemaJson
    : structuredData({ type: schemaType, canonical: canonical.href, title, description, image: pageImage });
  const tags = [
    ['link', { rel: 'canonical', href: canonical.href }],
    robotsTag,
    ['meta', { property: 'og:type', content: path.startsWith('/blog/') ? 'article' : 'website' }],
    ['meta', { property: 'og:site_name', content: 'NinetyPTE' }],
    ['meta', { property: 'og:url', content: canonical.href }],
    ['meta', { property: 'og:title', content: social.title }],
    ['meta', { property: 'og:description', content: social.description }],
    ['meta', { name: 'twitter:card', content: twitter.image ? 'summary_large_image' : 'summary' }],
    ['meta', { name: 'twitter:title', content: twitter.title }],
    ['meta', { name: 'twitter:description', content: twitter.description }],
  ];
  if (image) tags.push(['meta', { property: 'og:image', content: image }]);
  if (alt) tags.push(['meta', { property: 'og:image:alt', content: alt }]);
  if (twitter.image) tags.push(['meta', { name: 'twitter:image', content: twitter.image }]);
  if (twitter.image && twitter.alt) tags.push(['meta', { name: 'twitter:image:alt', content: twitter.alt }]);
  if (schema) tags.push(['script', { type: 'application/ld+json' }, schema]);
  return { title, description, canonicalUrl: canonical.href, robots, social, twitter, schema, tags };
}
