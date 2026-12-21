import { BLOG_PAGE_PREFIX, LEGACY_PUCK_REVISION } from './cmsPages.js';
import { BLOG_CATEGORIES, BLOG_POSTS } from './publicBlogData.js';

export const BLOG_POST_CATEGORIES = BLOG_CATEGORIES.slice(1);
export const DEFAULT_BLOG_CATEGORY = 'PTE Academic / UKVI';
export const BLOG_AUTHOR_LIMIT = 80;
export const BLOG_EXCERPT_LIMIT = 320;

const legacyPosts = new Map(BLOG_POSTS.map((post) => [`${BLOG_PAGE_PREFIX}${post.slug}`, post]));
const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escapeText = (text) => text.replace(/[&<>]/g, (character) => htmlEntities[character]);

export function getLegacyBlogPost(path) {
  return legacyPosts.get(path) ?? null;
}

export function getLegacyBlogDraft(path) {
  const post = getLegacyBlogPost(path);
  if (!post) return null;
  return {
    revision: LEGACY_PUCK_REVISION,
    root: { props: {
      pageTitle: post.title,
      blogExcerpt: post.excerpt,
      blogAuthor: post.author,
      blogCategory: post.primaryCategory,
      seo: { title: post.title, description: post.excerpt },
    } },
    content: post.sections.map(({ heading, body, bullets }, index) => ({
      type: 'RichText',
      props: {
        id: `blog-body-${index + 1}`,
        html: `<h2>${escapeText(heading)}</h2><p>${escapeText(body)}</p>${bullets?.length ? `<ul>${bullets.map((bullet) => `<li>${escapeText(bullet)}</li>`).join('')}</ul>` : ''}`,
        align: 'left',
      },
    })),
  };
}

export function getBlogPageStatus(path, data, now = Date.now()) {
  if (getLegacyBlogPost(path)) return 'published';
  if (data?.publicationStatus === 'draft' || !data?.content?.length) return 'draft';
  return Date.parse(data.publishedAt) > now ? 'scheduled' : 'published';
}

export function getBlogPageSummary(path, data, now = Date.now()) {
  const legacy = getLegacyBlogPost(path);
  const props = data?.root?.props;
  return {
    path,
    slug: path.slice(BLOG_PAGE_PREFIX.length),
    pageTitle: props?.pageTitle || legacy?.title || '',
    excerpt: props?.blogExcerpt ?? legacy?.excerpt ?? props?.seo?.description ?? '',
    author: (props?.blogAuthor ?? legacy?.author) || 'NinetyPTE',
    category: props?.blogCategory || legacy?.primaryCategory || DEFAULT_BLOG_CATEGORY,
    coverUrl: props?.blogCover || '',
    publishedAt: data?.publishedAt || null,
    status: getBlogPageStatus(path, data, now),
  };
}

export function getBlogPageSeo(path, data) {
  const { pageTitle, excerpt, coverUrl } = getBlogPageSummary(path, data);
  const seo = data?.root?.props?.seo;
  return { ...seo, title: seo?.title || pageTitle, description: seo?.description || excerpt, socialImage: seo?.socialImage || coverUrl };
}
