import assert from 'node:assert/strict';
import test from 'node:test';
import { communityPageInput, communityPageResult } from './communityPages.js';
import { learningHistoryBoundaries, learningRetentionCutoff } from './learningRetention.js';

test('six calendar months clamp the original day at shorter months', () => {
  assert.equal(learningRetentionCutoff(new Date('2024-08-31T12:00:00Z')), Date.parse('2024-02-29T12:00:00Z'));
  assert.equal(learningRetentionCutoff(new Date('2025-08-31T12:00:00Z')), Date.parse('2025-02-28T12:00:00Z'));
});

test('a pending reset hides history while older records continue to expire', () => {
  const reset = { requestedAt: '2026-12-01T12:00:00Z', purgeAt: '2026-12-16T12:00:00Z', status: 'pending' };
  const beforeDeadline = new Date('2026-12-15T12:00:00Z');
  const { hiddenThrough, discardThrough } = learningHistoryBoundaries({ reset }, beforeDeadline);
  assert.equal(hiddenThrough, Date.parse(reset.requestedAt));
  assert.equal(discardThrough, learningRetentionCutoff(beforeDeadline));
  assert.equal(learningHistoryBoundaries({ reset }, new Date(reset.purgeAt)).discardThrough, hiddenThrough);
  assert.equal(learningHistoryBoundaries({ reset: null }, new Date(reset.purgeAt)).discardThrough,
    learningRetentionCutoff(new Date(reset.purgeAt)));
});

test('paid protection can extend ordinary retention, while a manual reset still expires after 15 days', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const retainUntil = '2027-08-01T00:00:00Z';
  assert.equal(learningHistoryBoundaries({ retainUntil }, now).discardThrough, 0);
  const reset = { requestedAt: '2026-12-01T12:00:00Z', purgeAt: '2026-12-16T12:00:00Z', status: 'pending' };
  const duringReset = learningHistoryBoundaries({ retainUntil, reset }, new Date('2026-12-10T12:00:00Z'));
  assert.deepEqual(duringReset, { hiddenThrough: Date.parse(reset.requestedAt), discardThrough: 0 });
  assert.equal(learningHistoryBoundaries({ retainUntil, reset }, now).discardThrough, Date.parse(reset.requestedAt));
  const later = new Date('2027-08-02T00:00:00Z');
  assert.equal(learningHistoryBoundaries({ retainUntil }, later).discardThrough, learningRetentionCutoff(later));
});

test('a community page sends five entries and stops at the 500th one', () => {
  assert.deepEqual(communityPageInput({}), { offset: 0 });
  assert.equal(communityPageInput({ offset: 500 }), null);
  assert.equal(communityPageInput({ offset: -1 }), null);
  const rows = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(communityPageResult(rows, { offset: 0 }), { items: [1, 2, 3, 4, 5], nextOffset: 5 });
  assert.deepEqual(communityPageResult(rows, { offset: 495 }), { items: [1, 2, 3, 4, 5], nextOffset: null });
});
