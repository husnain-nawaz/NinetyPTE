import { useEffect, useState } from 'react';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser.js';
import { subscriptionRequest } from './subscriptionApi.js';

export default function useSubscriptionOffer(requestedOffer = null, promotionId = null) {
  const accountId = useStoredAuthUser()?.id;
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    const key = { accountId, requestedOffer, promotionId, attempt };
    const query = promotionId ? `?${new URLSearchParams({ promotion: promotionId })}` : '';
    const path = requestedOffer ? `/api/promo/coupons/offers/${encodeURIComponent(requestedOffer)}${query}` : '/api/promo/coupons/offers/available';
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
    subscriptionRequest(path, requestedOffer ? undefined : {}, signal)
      .then((offer) => {
        if (!controller.signal.aborted) setResult({ ...key, offer });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ ...key, error: error.message });
      });
    return () => controller.abort();
  }, [accountId, requestedOffer, promotionId, attempt]);

  const current = accountId && result?.accountId === accountId && result.requestedOffer === requestedOffer &&
    result.promotionId === promotionId && result.attempt === attempt ? result : null;
  return { offer: current?.offer ?? null, pending: Boolean(accountId && !current), error: current?.error ?? '', retry: () => setAttempt((value) => value + 1) };
}
