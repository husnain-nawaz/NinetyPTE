import { ACCOUNT_RESTRICTED_PATH, isPortalRestricted } from './accountAccess.js';
import { APEX_PANEL_PATH } from './apexPanel.js';

export const DASHBOARD_PERMISSIONS = [
  { id: 'overview', label: 'Overview', group: 'Dashboard', description: 'See dashboard summaries and shortcuts.', view: 'overview' },
  { id: 'support', label: 'Tawk Support workspace', group: 'Support', description: 'Open the Tawk inbox and work on assigned chats and tickets.', view: 'support', builtInOnly: true },
  { id: 'contact-us', label: 'Contact Us inbox', group: 'Support', description: 'Review website inquiries, update status and internal notes, and use the Recycle Bin.', view: 'contact-us' },
  { id: 'contact-us.purge', label: 'Permanently delete contact inquiries', group: 'Support', requires: 'contact-us', description: 'Permanently remove messages from the Contact Us Recycle Bin.' },
  { id: 'users', label: 'Users', group: 'Accounts', description: 'Search current accounts and review profiles and learning history.', view: 'users' },
  { id: 'users.billing', label: 'User billing history', group: 'Accounts', requires: 'users', description: 'View user subscriptions, payments, and voucher codes from their profiles.' },
  { id: 'users.learning-content', label: 'User learning content', group: 'Accounts', requires: 'users', description: 'Review private responses, notes, recordings, and detailed feedback.' },
  { id: 'users.learning-recovery', label: 'Manage profile and learning recovery', group: 'Accounts', requires: 'users', view: 'recovery', description: 'Review deleted profiles, learning resets, and Support referrals. Restore or decline eligible recovery requests.' },
  { id: 'users.support', label: 'Student support records', group: 'Accounts', requires: 'users', description: 'Review student portal tickets, issue reports, and notifications. Update ticket status.' },
  { id: 'users.mock-review', label: 'Review Mock Tests', group: 'Learning tools', requires: 'users', description: 'Review Academic and Core mock sessions, saved answers, scores, feedback, and issue reports from user profiles.' },
  { id: 'payments', label: 'View Payments', group: 'Commerce', description: 'View transaction details, reports, and archived transactions.', view: 'payments' },
  { id: 'payments.confirm', label: 'Confirm payments', group: 'Commerce', requires: 'payments', description: 'Confirm received payments for subscriptions, Pearson requests, and mock packs. Confirmation applies any eligible referral reward.' },
  { id: 'referrals', label: 'View Referrals', group: 'Commerce', description: 'Review referral links, invited accounts, confirmed purchases, and reward days.', view: 'referrals' },
  { id: 'vouchers', label: 'View all vouchers', group: 'Commerce', description: 'View Pearson orders, supplier inventory, and mock voucher allocations.', view: 'vouchers' },
  { id: 'vouchers.manage', label: 'Manage Pearson vouchers with full voucher view', group: 'Commerce', requires: 'vouchers', description: 'Issue Pearson booking codes, edit eligible orders, and add supplier inventory.' },
  { id: 'vouchers.pearson', label: 'View Pearson vouchers', group: 'Commerce', description: 'View paid requests, issued Pearson booking codes, archived orders, and supplier inventory.' },
  { id: 'vouchers.pearson.manage', label: 'Manage Pearson vouchers', group: 'Commerce', requires: 'vouchers.pearson', description: 'Find students, issue Pearson booking codes, edit eligible orders, and add supplier inventory.' },
  { id: 'vouchers.mock', label: 'View mock vouchers', group: 'Commerce', description: 'Review mock voucher allocations, packages, status, and usage.' },
  { id: 'discounts', label: 'View Discounts', group: 'Commerce', description: 'View current and archived coupon codes and usage.', view: 'discounts' },
  { id: 'discounts.manage', label: 'Create and edit discounts', group: 'Commerce', requires: 'discounts', description: 'Create and edit coupons and pause or enable them.' },
  { id: 'discounts.redeem', label: 'Record discount redemptions', group: 'Commerce', requires: 'discounts', description: 'Record confirmed coupon uses and void incorrect records with a reason.' },
  { id: 'pages', label: 'Pages', group: 'Website content', description: 'Create landing pages, change their settings, and edit public website pages in Puck.', view: 'pages' },
  { id: 'blog', label: 'Blog', group: 'Website content', description: 'Create, edit, schedule, publish, and remove blog posts.', view: 'blog' },
  { id: 'puck-editor', label: 'Puck Editor', group: 'Website content', description: 'Open the editor to edit, publish, or clear public and landing pages.', view: 'puck-editor' },
  { id: 'file-manager', label: 'File Manager', group: 'Website content', description: 'Browse, upload, and download shared dashboard media.', view: 'file-manager' },
  { id: 'file-manager.delete', label: 'Delete media', group: 'Website content', requires: 'file-manager', description: 'Move shared media to the Recycle Bin, restore it, or permanently delete it.' },
  { id: 'promotions', label: 'Promotions', group: 'Marketing and SEO', description: 'Manage promotional modals, banners, and announcements.', view: 'promotions' },
  { id: 'sidebar-banners', label: 'SideBar Banners', group: 'Marketing and SEO', description: 'Arrange videos, promotions, and custom banners on student dashboards.', view: 'sidebar-banners' },
  { id: 'dashboard-content', label: 'Videos and community links', group: 'Learning tools', description: 'Manage video guides and student community links.', view: 'dashboard-content' },
  { id: 'power-seo', label: 'Power SEO', group: 'Marketing and SEO', description: 'Preview public pages and review search, social, and audit results.', view: 'power-seo' },
  { id: 'power-seo.edit', label: 'Edit SEO settings', group: 'Marketing and SEO', requires: 'power-seo', description: 'Edit page SEO and manage website redirects.' },
  { id: 'questions', label: 'Practice Question Bank', group: 'Learning tools', description: 'Create drafts, publish and edit Academic and Core questions, link Academic questions to Core, and upload or generate question media.', view: 'questions' },
  { id: 'questions.delete', label: 'Delete and unlink questions', group: 'Learning tools', requires: 'questions', description: 'Unlink shared questions and delete, restore, or permanently remove saved questions.' },
  { id: 'mock-tests', label: 'Manage Mock Tests', group: 'Learning tools', description: 'Build drafts, preview questions, publish tests, and manage student catalog order.', view: 'mock-tests' },
  { id: 'mock-tests.author', label: 'Author mock drafts', group: 'Learning tools', description: 'Generate, assemble, edit, and preview drafts using eligible Question Bank questions.' },
  { id: 'mock-tests.publish', label: 'Publish and reorder mocks', group: 'Learning tools', description: 'Preview saved drafts, publish or unpublish them, and change their student catalog order.' },
  { id: 'ai-scoring', label: 'AI Scoring', group: 'Learning tools', description: 'Change AI scoring settings and run scoring tests.', view: 'ai-scoring' },
  { id: 'notifications', label: 'Notifications', group: 'Dashboard', description: 'View dashboard activity and admin audit events in the notification menu.' },
];

const permissionsById = new Map(DASHBOARD_PERMISSIONS.map((permission) => [permission.id, permission]));

export function isCustomRolePermission(permission) {
  const definition = permissionsById.get(permission);
  return Boolean(definition && !definition.builtInOnly);
}

export function hasDashboardPermission(user, permission) {
  if (user?.role === 'superadmin') return true;
  if (isPortalRestricted(user, 'dashboard')) return false;
  const permissions = user?.dashboardPermissions;
  const definition = permissionsById.get(permission);
  return Boolean(definition && Array.isArray(permissions) && permissions.includes(permission) &&
    (!definition.requires || permissions.includes(definition.requires)));
}

export function hasDashboardAccess(user) {
  return user?.role === 'superadmin' || DASHBOARD_PERMISSIONS.some(({ id }) => hasDashboardPermission(user, id));
}

export const MOCK_CATALOG_PERMISSIONS = {
  view: ['mock-tests', 'mock-tests.author', 'mock-tests.publish'],
  author: ['mock-tests', 'mock-tests.author'],
  publish: ['mock-tests', 'mock-tests.publish'],
};

export function hasMockCatalogPermission(user, action) {
  return MOCK_CATALOG_PERMISSIONS[action].some((permission) => hasDashboardPermission(user, permission));
}

export const VOUCHER_PERMISSIONS = {
  pearson: ['vouchers', 'vouchers.pearson'],
  managePearson: ['vouchers.manage', 'vouchers.pearson.manage'],
  mock: ['vouchers', 'vouchers.mock'],
};

export function hasVoucherPermission(user, action) {
  return VOUCHER_PERMISSIONS[action].some(permission => hasDashboardPermission(user, permission));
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
