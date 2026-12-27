export const LEARNING_RETENTION_MONTHS = 6;
export const LEARNING_RESET_GRACE_DAYS = 15;

export function learningRetentionCutoff(now = new Date()) {
  const cutoff = new Date(now);
  const day = cutoff.getUTCDate();
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - LEARNING_RETENTION_MONTHS);
  const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0)).getUTCDate();
  cutoff.setUTCDate(Math.min(day, lastDay));
  return cutoff.getTime();
}

export function learningHistoryBoundaries(history, now = new Date()) {
  const { reset, purgedThrough, retainUntil, retentionUnknown } = history ?? {};
  const hiddenThrough = Date.parse(reset?.requestedAt) || 0;
  const expiredReset = reset && reset.status !== 'restoring' && Date.parse(reset.purgeAt) <= now.getTime();
  const graceActive = reset && !expiredReset;
  const paidProtection = retentionUnknown || Date.parse(retainUntil) > now.getTime();
  return {
    hiddenThrough,
    discardThrough: Math.max(
      graceActive || paidProtection ? 0 : learningRetentionCutoff(now),
      Date.parse(purgedThrough) || 0,
      expiredReset ? hiddenThrough : 0,
    ),
  };
}
