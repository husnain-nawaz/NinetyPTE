export const DAY_MS = 86_400_000;
export const SIGNUP_REFERRAL_PREFIX = 'NPTER';

export const REFERRAL_PLAN_DAYS = Object.freeze({
  plan_10d: 3,
  plan_30d: 7,
  plan_60d: 14,
  plan_90d: 21,
});

export function normalizeReferralCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^NPTE[A-Z0-9]{4,28}$/.test(code) ? code : null;
}

const timestamp = (value) => value == null ? NaN : new Date(value).getTime();
const iso = (value) => new Date(value).toISOString();
const daysLeft = (milliseconds) => Math.ceil(milliseconds / DAY_MS);

function mergePeriods(periods) {
  const merged = [];
  for (const period of [...periods].sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1);
    if (previous && previous.end >= period.start) previous.end = Math.max(previous.end, period.end);
    else merged.push({ ...period });
  }
  return merged;
}

function subscriptionPeriods(terms, now) {
  return terms.filter(({ status }) => status === 'active' || status === 'expired').map((term) => ({
    term,
    start: timestamp(term.startsAt),
    end: term.status === 'expired' ? Math.min(now, timestamp(term.expiresAt)) : timestamp(term.expiresAt),
  })).filter(({ start, end }) => end > start);
}

// Keep paid terms in their own schedule. Earned time is used only in gaps between them.
export function nextSubscriptionStart(terms, now, duration) {
  let startAt = now;
  for (const { start, end } of mergePeriods(subscriptionPeriods(terms, now))) {
    if (start >= startAt + duration) break;
    startAt = Math.max(startAt, end);
  }
  return startAt;
}

export function calculatePremiumAccess(terms, rewards, now = Date.now()) {
  const paid = subscriptionPeriods(terms, now);
  const paidPeriods = mergePeriods(paid);
  const activePaid = paid.filter(({ start, end }) => start <= now && end > now).sort((a, b) => b.end - a.end)[0];
  const earned = rewards.filter(({ awardedAt, days }) => timestamp(awardedAt) <= now && Number(days) > 0)
    .sort((a, b) => timestamp(a.awardedAt) - timestamp(b.awardedAt) || a.paymentId - b.paymentId);
  const referralPeriods = [];
  let cursor = -Infinity;
  let paidIndex = 0;
  let totalDays = 0;
  let remainingMs = 0;

  const timeline = earned.map((reward) => {
    const days = Number(reward.days);
    totalDays += days;
    let duration = days * DAY_MS;
    let firstStart;
    let remaining = 0;
    let usingNow = false;
    cursor = Math.max(cursor, timestamp(reward.awardedAt));

    while (duration > 0) {
      const nextPaid = paidPeriods[paidIndex];
      if (nextPaid && nextPaid.start <= cursor) {
        cursor = Math.max(cursor, nextPaid.end);
        paidIndex++;
        continue;
      }

      const end = Math.min(cursor + duration, nextPaid?.start ?? Infinity);
      firstStart ??= cursor;
      referralPeriods.push({ start: cursor, end });
      usingNow ||= cursor <= now && end > now;
      remaining += Math.max(0, end - Math.max(cursor, now));
      duration -= end - cursor;
      cursor = end;
    }

    remainingMs += remaining;
    return { ...reward, days, startsAt: iso(firstStart), expiresAt: iso(cursor), daysRemaining: daysLeft(remaining),
      status: usingNow ? 'active' : remaining ? 'queued' : 'expired' };
  });

  const activeReferral = referralPeriods.find(({ start, end }) => start <= now && end > now);
  const accessPeriod = mergePeriods([...paidPeriods, ...referralPeriods]).find(({ start, end }) => start <= now && end > now);
  const subscription = accessPeriod ? {
    ...(activePaid?.term ?? { planCode: 'referral_premium' }),
    source: activePaid ? (activePaid.term.amountPaid != null && Number(activePaid.term.amountPaid) === 0 ? 'complimentary' : 'paid') : 'referral',
    status: 'active', startsAt: iso(accessPeriod.start), expiresAt: iso(accessPeriod.end),
  } : null;

  return { subscription, paidSubscription: activePaid?.term ?? null, timeline,
    referral: { totalDays, daysRemaining: daysLeft(remainingMs), lastAddedDays: timeline.at(-1)?.days ?? 0,
      lastAddedAt: timeline.at(-1)?.awardedAt ?? null, expiresAt: timeline.at(-1)?.expiresAt ?? null,
      status: activeReferral ? 'active' : remainingMs ? 'queued' : timeline.length ? 'expired' : 'none' } };
}
