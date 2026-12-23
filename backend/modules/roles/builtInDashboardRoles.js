export const BUILT_IN_DASHBOARD_ROLES = [
  {
    key: 'support-agent', name: 'Support Agent',
    description: 'Find accounts, review reports and notifications, and manage support ticket status.',
    permissions: ['users', 'users.support'],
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
];
