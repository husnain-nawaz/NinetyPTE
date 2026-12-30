export const TAWK_SUPPORT_ROLE_KEY = 'tawk-support-agent';

export const BUILT_IN_DASHBOARD_ROLES = [
  {
    key: TAWK_SUPPORT_ROLE_KEY, name: 'Tawk Support Agent',
    description: 'Open Support and the Tawk inbox, and work on assigned chats and tickets.',
    permissions: ['support'],
  },
  {
    key: 'support-agent', name: 'Student Support Reviewer', previousName: 'Support Agent',
    description: 'Review student portal tickets, issue reports, and notifications from user profiles, and update ticket status.',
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
    key: 'learning-recovery-operator', name: 'Learning Recovery Operator',
    description: 'Review deleted profiles, learning resets, and Support referrals. Process eligible recovery decisions.',
    permissions: ['users', 'users.learning-recovery'],
  },
  {
    key: 'finance-viewer', name: 'Finance Viewer',
    description: 'Review payment history, subscriptions, Pearson and mock vouchers, discounts, and redemptions.',
    permissions: ['users', 'users.billing', 'payments', 'vouchers', 'discounts'],
  },
  {
    key: 'payment-verifier', name: 'Payment Verifier',
    description: 'Review and confirm received payments for subscriptions, Pearson requests, and mock packs.',
    permissions: ['payments', 'payments.confirm'],
  },
  {
    key: 'voucher-operator', name: 'Voucher Operator',
    description: 'Review both voucher types. Issue Pearson booking codes, edit Pearson orders, and manage supplier inventory.',
    permissions: ['vouchers', 'vouchers.manage'],
  },
  {
    key: 'pearson-voucher-operator', name: 'Pearson Voucher Operator',
    description: 'Manage Pearson exam requests, booking codes, and supplier inventory.',
    permissions: ['vouchers.pearson', 'vouchers.pearson.manage'],
  },
  {
    key: 'mock-voucher-reviewer', name: 'Mock Voucher Reviewer',
    description: 'Review mock voucher allocations, package details, and usage.',
    permissions: ['vouchers.mock'],
  },
  {
    key: 'discount-operator', name: 'Discount Operator',
    description: 'Manage discount codes and record or void confirmed redemptions.',
    permissions: ['discounts', 'discounts.manage', 'discounts.redeem'],
  },
  {
    key: 'question-editor', name: 'Question Editor',
    description: 'Draft, edit, publish, or unpublish Academic and Core practice questions, link Academic questions to Core, and manage question media.',
    permissions: ['questions'],
  },
  {
    key: 'student-dashboard-editor', name: 'Student Dashboard Editor',
    description: 'Manage student video guides, community links, and rotating sidebar banners.',
    permissions: ['dashboard-content', 'sidebar-banners'],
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
