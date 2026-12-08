const MOCK_TESTS = '/v1/mock-test';
const CORE_MOCK_TESTS = '/v1/core/mock-test';

// Use each page's primary URL and include the dedicated Core URL where available.
export const DASHBOARD_PAGE_GROUPS = [
  {
    label: 'Student portal',
    pages: [
      ['Dashboard Home', '/dashboard', '/v1/core/dashboard'],
      ['Analytics', '/v1/analytics', '/v1/core/analytics'],
      ['Question Weightage', '/v1/question-weightage'],
      ['PTE Core Exam Pattern', '/v1/core/exam-pattern'],
      ['Compatibility Check', '/v1/compatibility', '/v1/core/compatibility'],
    ],
  },
  {
    label: 'Practice and study tools',
    pages: [
      ['Speaking Practice', '/v1/practice/speaking/read-aloud', '/v1/core/practice/speaking/read-aloud'],
      ['Writing Practice', '/v1/practice/writing/summarize-written-text', '/v1/core/practice/writing/summarize-written-text'],
      ['Reading Practice', '/v1/practice/reading/reading-writing-fill-in-the-blanks', '/v1/core/practice/reading/reading-writing-fill-in-the-blanks'],
      ['Listening Practice', '/v1/practice/listening/write-from-dictation', '/v1/core/practice/listening/write-from-dictation'],
      ['Question Search', '/v1/search', '/v1/core/search'],
      ['Practice History', '/v1/practice-history', '/v1/core/practice-history'],
      ['Section Practice History', '/v1/section-practice-history', '/v1/core/section-practice-history'],
      ['Strategy Videos', '/v1/youtube-videos', '/v1/core/youtube-videos'],
      ['Vocabulary Bank', '/v1/vocab-bank', '/v1/core/vocab-bank'],
      ['Grammar', '/v1/grammar', '/v1/core/grammar'],
      ['Predictions', '/v1/prediction', '/v1/core/prediction'],
      ['Templates', '/v1/templates', '/v1/core/templates'],
    ],
  },
  {
    label: 'Mock tests',
    pages: [
      ['Full Mock Tests', `${MOCK_TESTS}/mock-test-list`, `${CORE_MOCK_TESTS}/mock-test-list`],
      ['Sectional Mock Tests', `${MOCK_TESTS}/mock-test-list/sectional-mock-test`, `${CORE_MOCK_TESTS}/mock-test-list/sectional-mock-test`],
      ['Timed Section Mock Tests', `${MOCK_TESTS}/mock-test-list/timed-section-mock-test/timed-section-mock-test-list`, `${CORE_MOCK_TESTS}/mock-test-list/timed-section-mock-test/timed-section-mock-test-list`],
      ['Mock Test Results', `${MOCK_TESTS}/mock-test-result-list`, `${CORE_MOCK_TESTS}/mock-test-result-list`],
      ['Mock Test Score', `${MOCK_TESTS}/mock-test-result-list/view-score`, `${CORE_MOCK_TESTS}/mock-test-result-list/view-score`],
      ['Mock Test Analytics', `${MOCK_TESTS}/mock-test-result-list/full-test-analytics`, `${CORE_MOCK_TESTS}/mock-test-result-list/full-test-analytics`],
      ['Mock Test AI Feedback', `${MOCK_TESTS}/mock-test-result-list/ai-feedback`, `${CORE_MOCK_TESTS}/mock-test-result-list/ai-feedback`],
      ['Score History', `${MOCK_TESTS}/score-history`, `${CORE_MOCK_TESTS}/score-history`],
      ['Score Feedback', '/v1/score-feedback', '/v1/core/score-feedback'],
    ],
  },
  {
    label: 'Account and support',
    pages: [
      ['Profile Details', '/v1/profile/my-profile'],
      ['Notifications', '/v1/profile/notification'],
      ['Plan Information', '/v1/profile/plan-info'],
      ['Payment History', '/v1/profile/payment-history'],
      ['Share and Earn', '/v1/profile/share-and-earn'],
      ['Settings', '/v1/profile/settings'],
      ['Reset Profile', '/v1/profile/reset'],
      ['Delete Profile', '/v1/profile/delete'],
      ['Buy Subscription', '/v1/buy-subscription', '/v1/core/buy-subscription'],
      ['Help Desk', '/v1/help-desk', '/v1/core/help-desk'],
    ],
  },
];

const DASHBOARD_ALIASES = {
  '/dashboard': ['/v1/dashboard', '/pte-dashboard'],
  '/v1/core/dashboard': ['/core-dashboard'],
  '/v1/analytics': ['/analytics'],
  '/v1/core/analytics': ['/core-analytics'],
  '/v1/question-weightage': ['/question-weightage'],
  '/v1/core/exam-pattern': ['/v1/exam-pattern', '/exam-pattern', '/core-exam-pattern'],
  '/v1/practice-history': ['/practice-history'],
  '/v1/section-practice-history': ['/section-practice-history'],
  '/v1/youtube-videos': ['/youtube-videos'],
  '/v1/core/youtube-videos': ['/core-youtube-videos'],
  '/v1/vocab-bank': ['/vocab-bank'],
  '/v1/core/vocab-bank': ['/core-vocab-bank'],
  '/v1/grammar': ['/grammar'],
  '/v1/core/grammar': ['/core-grammar'],
  '/v1/prediction': ['/v1/predictions', '/prediction', '/predictions'],
  '/v1/core/prediction': ['/v1/core/predictions', '/core-prediction'],
  '/v1/templates': ['/templates'],
  '/v1/core/templates': ['/core-templates'],
  '/v1/profile/my-profile': ['/v1/profile', '/profile'],
  '/v1/buy-subscription': ['/v1/buy/subscription', '/buy-subscription'],
  '/v1/core/buy-subscription': ['/v1/core/buy/subscription'],
  '/v1/help-desk': ['/v1/contact'],
  '/v1/core/help-desk': ['/v1/core/contact'],
};

const dashboardPaths = new Map();
const practicePaths = new Map();
for (const { pages } of DASHBOARD_PAGE_GROUPS) {
  for (const [, path, corePath] of pages) {
    for (const canonical of corePath ? [path, corePath] : [path]) {
      dashboardPaths.set(canonical, canonical);
      for (const alias of DASHBOARD_ALIASES[canonical] || []) dashboardPaths.set(alias, canonical);
      if (canonical.startsWith('/v1/profile/')) dashboardPaths.set(canonical.slice(3), canonical);
      if (canonical.includes('/practice/')) practicePaths.set(canonical.slice(0, canonical.lastIndexOf('/')), canonical);
    }
  }
}

export function getDashboardPagePath(path) {
  if (typeof path !== 'string') return null;
  const normalized = path.toLowerCase().replace(/\/+$/, '');
  const canonical = dashboardPaths.get(normalized);
  if (canonical) return canonical;

  const practice = normalized.match(/^(\/v1\/(?:core\/)?practice\/[a-z]+)(?:\/[a-z0-9-]+)?$/);
  if (practice) return practicePaths.get(practice[1]) ?? null;

  const videos = normalized.match(/^(\/(?:v1\/(?:core\/)?)?youtube-videos)\/\d+$/);
  if (videos) return dashboardPaths.get(videos[1]) ?? null;

  const attempt = normalized.match(/^(\/v1\/(?:core\/)?mock-test\/mock-test-result-list\/(?:view-score|full-test-analytics|ai-feedback))\/[^/]+$/);
  return attempt ? dashboardPaths.get(attempt[1]) ?? null : null;
}
