import { BLOG_POSTS } from '../../frontend/src/blog/blogData.js';

export const PUBLIC_PAGE_GROUPS = [
  {
    label: 'Main website',
    pages: [
      ['Home (Landing Page)', '/'],
      ['Contact Us', '/contact-us'],
      ['About Us', '/about-us'],
      ['Pricing', '/pricing'],
      ['Book Exam', '/book-exam'],
      ['Mobile App', '/mobile-app'],
      ['Institute Software', '/business'],
      ['Events', '/events'],
      ['PTE Jobs', '/pte-jobs'],
      ['Train the Trainer', '/train-the-trainer'],
      ['Blog', '/blog'],
    ],
  },
  {
    label: 'PTE exams and preparation',
    pages: [
      ['About PTE Academic', '/about-pte'],
      ['PTE Academic UKVI', '/pte-academic-ukvi-exam'],
      ['PTE Core Exam', '/pte-core'],
      ['PTE Acceptance', '/pte-acceptance'],
      ['On Test Day', '/on-test-day'],
      ['PTE Online Course', '/pte-online-course'],
      ['PTE Preparation Materials', '/pte-material'],
      ['Mock Tests', '/mock-tests', '/pte-core-mock-tests'],
      ['Score Calculator', '/pte-score-calculator', '/pte-core-score-calculator'],
      ['Speaking Practice', '/pte-speaking-practice', '/pte-core-speaking-practice'],
      ['Writing Practice', '/pte-writing-practice', '/pte-core-writing-practice'],
      ['Reading Practice', '/pte-reading-practice', '/pte-core-reading-practice'],
      ['Listening Practice', '/pte-listening-practice', '/pte-core-listening-practice'],
    ],
  },
  {
    label: 'PTE by country',
    pages: [
      ['Australia', '/pte-for-australia'],
      ['Canada', '/pte-for-canada'],
      ['Germany', '/pte-for-germany'],
      ['Ireland', '/pte-for-ireland'],
      ['New Zealand', '/pte-for-new-zealand'],
      ['Singapore', '/pte-for-singapore'],
      ['United Kingdom', '/pte-for-uk'],
      ['United States', '/pte-for-usa'],
    ],
  },
  {
    label: 'Policies',
    pages: [
      ['Terms and Conditions', '/terms-conditions'],
      ['Privacy Policy', '/privacy-policy'],
      ['Refund Policy', '/refund-policy'],
      ['Disclaimer', '/disclaimer'],
    ],
  },
];

// Public routes that render the same page share published content.
const PUBLIC_PAGE_ALIASES = {
  '/contact-us': ['/contact'],
  '/about-us': ['/about'],
  '/book-exam': ['/pte-voucher'],
  '/mobile-app': ['/pte-practice-app', '/pte-mobile-app'],
  '/business': ['/institute-software', '/pte-for-businesses'],
  '/events': ['/webinars'],
  '/pte-jobs': ['/jobs'],
  '/train-the-trainer': ['/train-trainer'],
  '/blog': ['/blogs'],
  '/about-pte': ['/pte-academic'],
  '/pte-academic-ukvi-exam': ['/pte-academic-ukvi', '/pte-ukvi-exam', '/pte-ukvi'],
  '/pte-core': ['/pte-core-exam'],
  '/pte-acceptance': ['/who-accepts-pte', '/pte-test-centres', '/pte-acceptance-countries'],
  '/on-test-day': ['/pte-on-test-day', '/test-day-guide'],
  '/pte-online-course': ['/pte-online-coaching', '/online-course', '/online-coaching'],
  '/pte-material': ['/best-pte-practice-preparation-material', '/pte-preparation-material', '/pte-practice-material'],
  '/mock-tests': ['/pte-mock-test', '/free-mock-test', '/pte-academic-ukvi-mock-test', '/pte-academic-mock-test', '/pte-ukvi-mock-test', '/pte-full-mock-test', '/pte-sectional-mock-test'],
  '/pte-core-mock-tests': ['/pte-core-mock-test'],
  '/pte-score-calculator': ['/pte-academic-ukvi-score-calculator', '/pte-academic-score-calculator', '/score-calculator'],
  '/pte-core-score-calculator': ['/clb-score-calculator'],
  '/pte-speaking-practice': ['/pte-practice', '/pte-academic-ukvi-exam-pattern', '/pte-academic-exam-pattern', '/pte-exam-pattern'],
  '/pte-core-speaking-practice': ['/pte-core-exam-pattern'],
  '/pte-for-australia': ['/pte-australia'],
  '/pte-for-canada': ['/pte-canada'],
  '/pte-for-germany': ['/pte-germany'],
  '/pte-for-ireland': ['/pte-ireland'],
  '/pte-for-new-zealand': ['/pte-new-zealand'],
  '/pte-for-singapore': ['/pte-singapore'],
  '/pte-for-uk': ['/pte-uk'],
  '/pte-for-usa': ['/pte-usa'],
  '/terms-conditions': ['/terms'],
  '/privacy-policy': ['/privacy'],
  '/refund-policy': ['/refund-cancellation'],
  '/disclaimer': ['/v1/disclaimer'],
};

const publicPagePaths = new Map();
const publicBlogPostPaths = new Set(BLOG_POSTS.map(({ slug }) => `/blog/${slug}`));
for (const { pages } of PUBLIC_PAGE_GROUPS) {
  for (const [, path, corePath] of pages) {
    for (const canonicalPath of corePath ? [path, corePath] : [path]) {
      publicPagePaths.set(canonicalPath, canonicalPath);
      for (const alias of PUBLIC_PAGE_ALIASES[canonicalPath] || []) {
        publicPagePaths.set(alias, canonicalPath);
      }
    }
  }
}

export function getPublicPagePath(path) {
  if (typeof path !== 'string') return null;
  const normalized = path === '/' ? path : path.toLowerCase().replace(/\/+$/, '');
  return publicPagePaths.get(normalized) ?? null;
}

export function getPublicBlogPostPath(path) {
  if (typeof path !== 'string') return null;
  const normalized = path.replace(/\/+$/, '');
  return publicBlogPostPaths.has(normalized) ? normalized : null;
}
