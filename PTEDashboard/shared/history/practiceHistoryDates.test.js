import assert from 'node:assert/strict';
import test from 'node:test';
import { getPracticeHistoryOverview } from './practiceHistoryData.js';
import { getPracticeHistoryBounds, PRACTICE_HISTORY_PERIODS, readPracticeHistorySelection } from './practiceHistoryDates.js';

const today = '2026-12-27';
const select = (query = '') => readPracticeHistorySelection(new URLSearchParams(query), today);

test('practice history opens on the latest saved day and lists Custom below the 60-day option', () => {
  const attempts = [
    { track: 'academic', createdAt: new Date(2026, 11, 7, 12), skill: 'speaking', taskSlug: 'read-aloud' },
    { track: 'academic', createdAt: new Date(2026, 11, 24, 12), skill: 'writing', taskSlug: 'write-essay' },
    { track: 'core', createdAt: new Date(2026, 11, 25, 12), skill: 'speaking', taskSlug: 'read-aloud' },
  ];
  assert.equal(select().period.id, 'latest');
  assert.deepEqual(getPracticeHistoryOverview('academic', attempts).dateDays.map(({ id }) => id), ['2026-12-24', '2026-12-07']);
  assert.deepEqual(PRACTICE_HISTORY_PERIODS.slice(-2).map(({ id }) => id), ['60d', 'custom']);
});

test('custom bounds include the full final day and honor the local timezone', () => {
  const single = select('period=custom&from=2026-10-15');
  assert.equal(single.period.id, 'custom');
  assert.deepEqual(getPracticeHistoryBounds(single, today), {
    createdFrom: new Date(2026, 9, 15).toISOString(), createdBefore: new Date(2026, 9, 16).toISOString(),
  });

  const range = select('period=custom&from=2026-11-01&through=2026-11-02');
  assert.deepEqual(getPracticeHistoryBounds(range, today), {
    createdFrom: new Date(2026, 10, 1).toISOString(), createdBefore: new Date(2026, 10, 3).toISOString(),
  });
});

test('recent periods include today and malformed or future custom ranges use the latest saved day', () => {
  assert.deepEqual(getPracticeHistoryBounds(select('period=60d'), today), {
    createdFrom: new Date(2026, 9, 29).toISOString(), createdBefore: new Date(2026, 11, 28).toISOString(),
  });
  assert.equal(select('period=custom&from=2026-12-24&through=2026-12-23').period.id, 'latest');
  assert.equal(select('period=custom&from=2026-12-24&through=2026-12-28').period.id, 'latest');
  assert.equal(select('period=custom&from=2026-02-31').period.id, 'latest');
});
