export const TAWK_SUPPORT_ROLE_KEY = 'tawk-support-agent';

export const BUILT_IN_DASHBOARD_ROLES = [
  {
    key: TAWK_SUPPORT_ROLE_KEY, name: 'Tawk Support Agent',
    description: 'Open Support and the Tawk inbox, and work on assigned chats and tickets.',
    permissions: ['support'],
  },
  {
    key: 'support-agent', name: 'Student Support Reviewer', previousName: 'Support Agent',
    description: 'Review student portal tickets, issue reports, notifications, and referrals from user profiles, and update ticket status.',
    permissions: ['users', 'users.support'],
  },
  {
    key: 'mock-test-reviewer', name: 'Mock Test Reviewer',
    description: 'Review student mock sessions, saved answers, scores, feedback, and issue reports under Users → Learning.',
    permissions: ['users', 'users.mock-review'],
  },
  {
    key: 'mock-test-author', name: 'Mock Test Author',
    description: 'Build and edit Full, Sectional, and Timed Sectional drafts for both tracks. Preview eligible questions and the assembled test.',
    permissions: ['mock-tests.author'],
  },
  {
    key: 'mock-test-publisher', name: 'Mock Test Publisher',
    description: 'Review saved mock previews, publish or unpublish them, and set the student catalog order.',
    permissions: ['mock-tests.publish'],
  },
  {
    key: 'learning-reviewer', name: 'Learning Reviewer',
    description: 'Review learner histories, private responses, recordings, notes, and scoring feedback.',
    permissions: ['users', 'users.learning-content'],
  },
  {
    key: 'finance-viewer', name: 'Finance Viewer',
    description: 'Review payments, voucher orders, discounts, redemptions, and subscription and mock pack purchase records.',
    permissions: ['users', 'users.billing', 'payments', 'vouchers', 'discounts'],
  },
  {
    key: 'voucher-operator', name: 'Voucher Operator',
    description: 'View voucher orders, issue vouchers, and edit eligible orders.',
    permissions: ['vouchers', 'vouchers.manage'],
  },
  {
    key: 'discount-operator', name: 'Discount Operator',
    description: 'Manage discount codes and record or void confirmed redemptions.',
    permissions: ['discounts', 'discounts.manage', 'discounts.redeem'],
  },
  {
    key: 'question-editor', name: 'Question Editor',
    description: 'Create and update Academic and Core practice questions, link shared questions, generate audio, and review question coverage.',
    permissions: ['questions', 'charts'],
  },
  {
    key: 'content-editor', name: 'Content Editor',
    description: 'Maintain public pages, landing pages, and blog posts and use the shared media library.',
    permissions: ['pages', 'blog', 'file-manager'],
  },
  {
    key: 'marketing-editor', name: 'Marketing Editor',
    description: 'Manage site promotions and review SEO previews and audit results.',
    permissions: ['promotions', 'power-seo'],
  },
  {
    key: 'seo-editor', name: 'SEO Editor',
    description: 'Manage search and social metadata, focus keywords, and redirects in Power SEO.',
    permissions: ['power-seo', 'power-seo.edit'],
  },
];
