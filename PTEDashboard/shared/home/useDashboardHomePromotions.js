import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { normalizePromotionsConfig } from '../../../frontend/src/promotions/promoPresets';
import { promotionCheckoutUrl } from '../../../frontend/src/promotions/promotionCheckoutUrl';
import { subscriptionRequest } from '../subscription/subscriptionApi';

const initialLayout = { banners: [], reminder: null };

export default function useDashboardHomePromotions() {
  const { pathname } = useLocation();
  const accountId = useStoredAuthUser()?.id;
  const [result, setResult] = useState(null);
  const current = result?.accountId === accountId && result?.pathname === pathname ? result : null;

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    let requested = false;
    async function load() {
      if (requested || document.hidden) return;
      requested = true;
      let layout = initialLayout;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
        const { banners, reminder } = await subscriptionRequest('/api/promo/coupons/offers/dashboard-home', { pathname }, signal);
        layout = {
          banners: normalizePromotionsConfig({ promotions: banners }).promotions.map((promo) => ({
            ...promo, ctaUrl: promotionCheckoutUrl(promo.ctaUrl, promo),
          })),
          reminder,
        };
      } catch {
        // Let the dashboard load if the offer service is unavailable.
      }
      if (!controller.signal.aborted) setResult({ accountId, pathname, layout });
    }
    void load();
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', load);
    };
  }, [accountId, pathname]);

  return { ...(current?.layout ?? initialLayout), pending: Boolean(accountId && !current) };
}
