export function isDashboardSubscriptionActive(subscription, now = Date.now()) {
  return subscription?.status === 'active' && Date.parse(subscription.expiresAt) > now &&
    (!subscription.startsAt || Date.parse(subscription.startsAt) <= now);
}
