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
    description: 'Review Academic and Core mock sessions, saved answers, scores, feedback, and issue reports under Users → Learning.',
    permissions: ['users', 'users.mock-review'],
  },
  {
    key: 'learning-reviewer', name: 'Learning Reviewer',
    description: 'Review learner histories, private responses, recordings, notes, and scoring feedback.',
    permissions: ['users', 'users.learning-content'],
  },
  {
    key: 'finance-viewer', name: 'Finance Viewer',
    description: 'Review commerce records, payment reports, and billing history on user profiles.',
    permissions: ['users', 'users.billing', 'payments', 'vouchers', 'discounts'],
  },
  {
    key: 'question-editor', name: 'Question Editor',
    description: 'Create and update Practice Question Bank questions and review question coverage charts.',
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
