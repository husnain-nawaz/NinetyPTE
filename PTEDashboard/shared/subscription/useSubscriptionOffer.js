import { useEffect, useState } from 'react';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser.js';
import { subscriptionRequest } from './subscriptionApi.js';

export default function useSubscriptionOffer(requestedOffer = null) {
  const accountId = useStoredAuthUser()?.id;
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    const key = { accountId, requestedOffer, attempt };
    const path = requestedOffer ? `/api/promo/coupons/offers/${encodeURIComponent(requestedOffer)}` : '/api/promo/coupons/offers/available';
    subscriptionRequest(path, requestedOffer ? undefined : {}, controller.signal)
      .then((offer) => {
        if (!controller.signal.aborted) setResult({ ...key, offer });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ ...key, error: error.message });
      });
    return () => controller.abort();
  }, [accountId, requestedOffer, attempt]);

  const current = accountId && result?.accountId === accountId && result.requestedOffer === requestedOffer && result.attempt === attempt ? result : null;
  return { offer: current?.offer ?? null, pending: Boolean(accountId && !current), error: current?.error ?? '', retry: () => setAttempt((value) => value + 1) };
}
