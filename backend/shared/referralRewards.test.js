import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePremiumAccess, DAY_MS, nextSubscriptionStart, normalizeReferralCode, REFERRAL_PLAN_DAYS } from './referralRewards.js';

const start = Date.UTC(2026, 0, 1);
const day = (offset) => start + offset * DAY_MS;
const isoDay = (offset) => new Date(day(offset)).toISOString();
const reward = (paymentId, days, awarded) => ({ paymentId, days, awardedAt: isoDay(awarded) });
const plan = (starts, expires, status = 'active') => ({ planCode: 'plan_10d', status, startsAt: isoDay(starts), expiresAt: isoDay(expires) });

test('usable referral days extend active access and stop at the exact end of the last award', () => {
  const rewards = [reward(1, 3, 0), reward(2, 7, 2)];
  const active = calculatePremiumAccess([], rewards, day(4));
  assert.equal(active.subscription.source, 'referral');
  assert.equal(active.subscription.expiresAt, isoDay(10));
  assert.equal(active.referral.totalDays, 10);
  assert.equal(active.referral.daysRemaining, 6);
  assert.equal(active.timeline[0].status, 'expired');
  assert.equal(calculatePremiumAccess([], rewards, day(10) - 1).referral.daysRemaining, 1);
  const expired = calculatePremiumAccess([], rewards, day(10));
  assert.equal(expired.subscription, null);
  assert.equal(expired.referral.daysRemaining, 0);
  assert.equal(expired.referral.status, 'expired');
});

test('paid coverage pauses both active and queued referral rewards without losing any remaining time', () => {
  const terms = [plan(1, 5), plan(4, 8)];
  const rewards = [reward(1, 3, 0), reward(2, 7, 2)];
  const paid = calculatePremiumAccess(terms, rewards, day(4));
  assert.equal(paid.subscription.source, 'paid');
  assert.equal(paid.subscription.expiresAt, isoDay(17));
  assert.equal(paid.referral.status, 'queued');
  assert.equal(paid.referral.daysRemaining, 9);
  assert.deepEqual(paid.timeline.map(({ startsAt, status }) => [startsAt, status]), [[isoDay(0), 'queued'], [isoDay(10), 'queued']]);
  assert.equal(calculatePremiumAccess(terms, rewards, day(8)).subscription.source, 'referral');
});

test('an award after a coverage gap starts on its own award date', () => {
  const earlier = reward(1, 3, 0);
  const later = reward(2, 7, 6);
  assert.equal(calculatePremiumAccess([], [earlier, later], day(5)).subscription, null);
  const active = calculatePremiumAccess([], [earlier, later], day(6));
  assert.equal(active.subscription.startsAt, isoDay(6));
  assert.equal(active.subscription.expiresAt, isoDay(13));
  assert.equal(active.referral.lastAddedDays, 7);
});

test('new paid terms avoid overlaps, including a previously scheduled plan', () => {
  assert.equal(nextSubscriptionStart([plan(0, 3), plan(3, 7)], day(1), 10 * DAY_MS), day(7));
  assert.equal(nextSubscriptionStart([plan(10, 15)], day(1), 3 * DAY_MS), day(1));
  assert.equal(nextSubscriptionStart([plan(10, 15)], day(1), 10 * DAY_MS), day(15));
  assert.equal(nextSubscriptionStart([plan(0, 5, 'cancelled')], day(1), 10 * DAY_MS), day(1));
});

test('the smallest paid plan awards three days and mock packs are excluded', () => {
  assert.deepEqual(Object.values(REFERRAL_PLAN_DAYS), [3, 7, 14, 21]);
  assert.equal(REFERRAL_PLAN_DAYS['mock-1'], undefined);
  assert.equal(normalizeReferralCode('  npte1a2bc '), 'NPTE1A2BC');
  assert.equal(normalizeReferralCode('NPTE1234?'), null);
});
