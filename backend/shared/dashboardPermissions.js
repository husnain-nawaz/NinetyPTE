import { ACCOUNT_RESTRICTED_PATH, isPortalRestricted } from './accountAccess.js';
import { APEX_PANEL_PATH } from './apexPanel.js';

export const DASHBOARD_PERMISSIONS = [
  { id: 'overview', label: 'Overview', description: 'See dashboard summaries and shortcuts.', view: 'overview' },
  { id: 'users', label: 'Users', description: 'View and search registered accounts.', view: 'users' },
  { id: 'users.billing', label: 'User billing history', description: 'View user plans, payments, and vouchers. Requires Users access.' },
  { id: 'users.learning-content', label: 'User learning content', description: 'Review saved responses, notes, recordings, and detailed feedback. Requires Users access.' },
  { id: 'users.support', label: 'User support', description: 'Review user reports and notifications and manage ticket status. Requires Users access.' },
  { id: 'pages', label: 'Pages', description: 'Create landing pages, change their settings, and edit public website pages in Puck.', view: 'pages' },
  { id: 'blog', label: 'Blog', description: 'Create, edit, schedule, publish, and remove blog posts.', view: 'blog' },
  { id: 'ai-scoring', label: 'AI Scoring', description: 'Change AI scoring settings and run scoring tests.', view: 'ai-scoring' },
  { id: 'promotions', label: 'Promotions', description: 'Manage promotional modals, banners, and announcements.', view: 'promotions' },
  { id: 'puck-editor', label: 'Puck Editor', description: 'Open the editor to edit, publish, or clear public and landing pages.', view: 'puck-editor' },
  { id: 'file-manager', label: 'File Manager', description: 'Browse and upload shared dashboard media.', view: 'file-manager' },
  { id: 'file-manager.delete', label: 'Delete media', description: 'Remove shared media. Requires File Manager access.' },
  { id: 'charts', label: 'Charts', description: 'View question bank charts.', view: 'charts' },
  { id: 'power-seo', label: 'Power SEO', description: 'Preview public pages and review search, social, and audit results.', view: 'power-seo' },
  { id: 'power-seo.edit', label: 'Edit SEO settings', description: 'Edit page SEO and manage website redirects. Requires Power SEO access.' },
  { id: 'questions', label: 'Practice Question Bank', description: 'Browse, create, and edit questions and generate question audio.', view: 'questions' },
  { id: 'questions.delete', label: 'Delete questions', description: 'Remove saved questions. Requires Practice Question Bank access.' },
  { id: 'notifications', label: 'Notifications', description: 'View dashboard activity and admin audit events.' },
];

const permissionIds = new Set(DASHBOARD_PERMISSIONS.map(({ id }) => id));
const prerequisites = {
  'users.billing': 'users', 'users.learning-content': 'users', 'users.support': 'users',
  'file-manager.delete': 'file-manager', 'questions.delete': 'questions', 'power-seo.edit': 'power-seo',
};

export function isDashboardPermission(permission) {
  return permissionIds.has(permission);
}

export function hasDashboardPermission(user, permission) {
  if (user?.role === 'superadmin') return true;
  if (isPortalRestricted(user, 'dashboard')) return false;
  const permissions = user?.dashboardPermissions;
  return Boolean(permissionIds.has(permission) && Array.isArray(permissions) && permissions.includes(permission) &&
    (!prerequisites[permission] || permissions.includes(prerequisites[permission])));
}

export function hasDashboardAccess(user) {
  return user?.role === 'superadmin' || DASHBOARD_PERMISSIONS.some(({ id }) => hasDashboardPermission(user, id));
}

export function getPortalHomePath(user) {
  if (hasDashboardAccess(user)) return APEX_PANEL_PATH;
  return isPortalRestricted(user, 'student') ? ACCOUNT_RESTRICTED_PATH : '/dashboard';
}

export function canEditDashboardPage(user, isBlog) {
  return isBlog ? hasDashboardPermission(user, 'blog') : (
    hasDashboardPermission(user, 'pages') || hasDashboardPermission(user, 'puck-editor')
  );
}
