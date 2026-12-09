import { useEffect, useState } from 'react';
import { getLegacyBlogPost } from '../../../backend/shared/blogPages.js';
import { BLOG_POSTS } from '../../../backend/shared/publicBlogData.js';
import { fetchPublishedBlogPages } from '../../../SuperDashboard/plugins/puck/puckPageApi';

const DEFAULT_COVER = {
  bg: 'from-[#dff4fc] via-[#effaff] to-[#cfeffc]',
  accentBadge: 'bg-[#00a8bd] text-white',
  headlineColor: 'text-[#0f3554]',
  patternColor: '#00a8bd',
};
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function formatBlogPost({ path, slug, pageTitle, excerpt, author, category, coverUrl, publishedAt }) {
  const legacy = getLegacyBlogPost(path);
  return {
    ...legacy,
    id: legacy?.id ?? slug,
    slug,
    title: pageTitle,
    excerpt,
    author,
    authorInitial: author.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
    date: legacy?.date || (publishedAt ? dateFormat.format(new Date(publishedAt)) : ''),
    categories: legacy?.primaryCategory === category ? legacy.categories : [category],
    primaryCategory: category,
    coverUrl,
    coverTheme: { ...(legacy?.coverTheme || DEFAULT_COVER), tagText: legacy?.coverTheme.tagText || category },
    bannerTitle: legacy?.bannerTitle || pageTitle,
    bannerSub: legacy?.bannerSub || excerpt,
  };
}

export function countBlogCategories(posts) {
  const counts = { 'All Articles': posts.length };
  for (const post of posts) {
    for (const category of post.categories) counts[category] = (counts[category] || 0) + 1;
  }
  return counts;
}

export default function useBlogPosts() {
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublishedBlogPages(controller.signal).then((published) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(published)) {
        setPosts(BLOG_POSTS);
        return;
      }
      const overrides = new Map(published.map((post) => [post.slug, formatBlogPost(post)]));
      const newPosts = published.filter(({ path }) => !getLegacyBlogPost(path))
        .sort((left, right) => (right.publishedAt || '').localeCompare(left.publishedAt || ''))
        .map(({ slug }) => overrides.get(slug));
      setPosts([...newPosts, ...BLOG_POSTS.map((post) => overrides.get(post.slug) ?? post)]);
    }).catch(() => {
      if (!controller.signal.aborted) setPosts(BLOG_POSTS);
    });
    return () => controller.abort();
  }, []);

  return { posts: posts ?? BLOG_POSTS, loading: posts === null };
}
