import assert from 'node:assert/strict';
import test from 'node:test';
import { DASHBOARD_PERMISSIONS, hasDashboardPermission, hasMockCatalogPermission } from '../../shared/dashboardPermissions.js';
import { BUILT_IN_DASHBOARD_ROLES } from './builtInDashboardRoles.js';

const member = (key) => ({ role: 'student', dashboardPermissions: BUILT_IN_DASHBOARD_ROLES.find((role) => role.key === key).permissions });

test('permanent roles use registered permissions and include any required permission', () => {
  const definitions = new Map(DASHBOARD_PERMISSIONS.map((permission) => [permission.id, permission]));
  const keys = new Set();
  for (const { key, permissions } of BUILT_IN_DASHBOARD_ROLES) {
    assert(!keys.has(key));
    keys.add(key);
    for (const permission of permissions) {
      const definition = definitions.get(permission);
      assert(definition, `${key} requires an unknown permission: ${permission}`);
      if (definition.requires) assert(permissions.includes(definition.requires));
    }
  }
});

test('mock author, publisher and student attempt reviewer have separate access', () => {
  const author = member('mock-test-author');
  const publisher = member('mock-test-publisher');
  const reviewer = member('mock-test-reviewer');
  const legacyManager = { role: 'student', dashboardPermissions: ['mock-tests'] };
  for (const action of ['view', 'author', 'publish']) {
    assert.equal(hasMockCatalogPermission(author, action), action !== 'publish');
    assert.equal(hasMockCatalogPermission(publisher, action), action !== 'author');
    assert.equal(hasMockCatalogPermission(reviewer, action), false);
    assert.equal(hasMockCatalogPermission(legacyManager, action), true);
    assert.equal(hasMockCatalogPermission({ role: 'superadmin' }, action), true);
  }
  assert(hasDashboardPermission(reviewer, 'users.mock-review'));
  assert(!hasDashboardPermission(author, 'questions'));
  assert(!hasDashboardPermission(author, 'users.mock-review'));
  assert(!hasDashboardPermission(publisher, 'users.mock-review'));
  assert(!hasMockCatalogPermission({ ...publisher, access: { dashboard: { restricted: true } } }, 'publish'));
});

test('commerce operators have actions for their own feature and finance viewers have read access', () => {
  const finance = member('finance-viewer');
  const discounts = member('discount-operator');
  const vouchers = member('voucher-operator');
  assert(hasDashboardPermission(finance, 'users.billing'));
  assert(!hasDashboardPermission(finance, 'discounts.redeem'));
  assert(!hasDashboardPermission(finance, 'vouchers.manage'));
  assert(hasDashboardPermission(discounts, 'discounts.redeem'));
  assert(!hasDashboardPermission(discounts, 'users.billing'));
  assert(!hasDashboardPermission(discounts, 'vouchers.manage'));
  assert(hasDashboardPermission(vouchers, 'vouchers.manage'));
  assert(!hasDashboardPermission(vouchers, 'discounts.manage'));
  assert(!hasDashboardPermission(vouchers, 'payments'));
});
