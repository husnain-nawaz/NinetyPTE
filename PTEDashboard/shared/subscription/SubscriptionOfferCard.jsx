import { useEffect, useState } from 'react';
import { Gift, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { subscriptionRequest } from './subscriptionApi';

const DISPLAY_DELAY_MS = 12_000;

export default function SubscriptionOfferCard({ buyPath }) {
  const accountId = useStoredAuthUser()?.id;
  const [result, setResult] = useState(null);
  const offer = result?.accountId === accountId ? result?.offer : null;

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    let timer;
    let requested = false;
    function schedule() {
      window.clearTimeout(timer);
      if (requested || document.visibilityState !== 'visible') return;
      timer = window.setTimeout(async () => {
        requested = true;
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
          const available = await subscriptionRequest('/api/promo/coupons/offers/display', {}, signal);
          if (!controller.signal.aborted) setResult({ accountId, offer: available });
        } catch {
          if (!controller.signal.aborted) setResult(null);
        }
      }, DISPLAY_DELAY_MS);
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [accountId]);

  if (!offer) return null;

  function dismiss() {
    setResult(null);
    subscriptionRequest(`/api/promo/coupons/offers/${offer.offerId}/dismiss`, {}).catch(() => {});
  }

  return (
    <aside aria-label={offer.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <Gift aria-hidden="true" className="size-4 shrink-0 text-teal-700 dark:text-teal-300" />
      <p className="min-w-0 flex-1 basis-32 text-sm font-medium">{offer.name} <span className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">{Number(offer.discountValue)}% off eligible plans</span></p>
      <Link className="rounded-lg px-2 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950" to={`${buyPath}?offer=${offer.offerId}`} onClick={() => setResult(null)}>View offer</Link>
      <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 sm:size-9 dark:hover:bg-slate-800" aria-label="Hide this offer" title="Hide this offer" onClick={dismiss}>
        <X aria-hidden="true" className="size-4" />
      </button>
    </aside>
  );
}
