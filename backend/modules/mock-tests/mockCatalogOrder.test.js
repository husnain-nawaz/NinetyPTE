import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMockCatalogPosition, mergeMockCatalogOrder, sameMockCatalogOrder } from '../../shared/mockCatalogOrder.js';

test('new unranked drafts follow saved positions in both the staff list and database order', () => {
  const rows = [{ id: 'draft', displayOrder: 0 }, { id: 'third', display_order: 3 },
    { id: 'first', displayOrder: 1 }, { id: 'later draft', display_order: 0 }];
  assert.deepEqual(rows.sort(compareMockCatalogPosition).map(({ id }) => id), ['first', 'third', 'draft', 'later draft']);
});

test('reordering filtered mocks preserves the slots for hidden mocks', () => {
  assert.deepEqual(mergeMockCatalogOrder(['a', 'b', 'c', 'd'], ['d', 'b', 'a']), ['d', 'b', 'c', 'a']);
  assert.equal(mergeMockCatalogOrder(['a', 'b', 'c'], ['c', 'c']), null);
  assert.equal(mergeMockCatalogOrder(['a', 'b', 'c'], ['z', 'a']), null);
  assert.ok(sameMockCatalogOrder(['a', 'b'], ['a', 'b']));
  assert.equal(sameMockCatalogOrder(['a', 'b'], ['b', 'a']), false);
  assert.equal(sameMockCatalogOrder(['a', 'b'], ['a', 'b', 'c']), false);
});
