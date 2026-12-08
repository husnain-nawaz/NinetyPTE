const MOCK_TESTS = '/v1/mock-test';
const CORE_MOCK_TESTS = '/v1/core/mock-test';

// Use each page's primary URL and include the dedicated Core URL where available.
export const PAGE_CATALOG = {
  public: [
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
  ],
  dashboard: [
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
        ['Strategy Videos', '/v1/youtube-videos/1', '/v1/core/youtube-videos'],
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
        ['Buy Subscription', '/v1/buy-subscription', '/v1/core/buy-subscription'],
        ['Help Desk', '/v1/help-desk', '/v1/core/help-desk'],
      ],
    },
  ],
};
