import assert from 'node:assert/strict';
import test from 'node:test';
import { practiceDayBounds } from './practiceSubmissionQuota.js';

test('the daily practice window resets at midnight Pakistan time', () => {
  assert.deepEqual(practiceDayBounds(new Date('2026-12-29T18:59:59.999Z')).map((time) => time.toISOString()),
    ['2026-12-28T19:00:00.000Z', '2026-12-29T19:00:00.000Z']);
  assert.deepEqual(practiceDayBounds(new Date('2026-12-29T19:00:00.000Z')).map((time) => time.toISOString()),
    ['2026-12-29T19:00:00.000Z', '2026-12-30T19:00:00.000Z']);
});
