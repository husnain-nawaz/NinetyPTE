import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser';
import { usePromotions } from './promoContext';
import {
  matchesPromoAudience,
  matchesPromoCountry,
  matchesPromoDiscount,
  matchesPromoRoute,
  matchesPromoSchedule,
  preferRegionalPromotions,
} from './promoPresets';
import { DashboardPromoBanner, RightRailPromoCard } from './PromoRenderer';
import TopAnnouncementBar from './TopAnnouncementBar';

/**
 * Renders active promotional banners or right-rail cards from ApexPanel in the Student Dashboard.
 */
export default function DashboardPromoSlot({ placement = 'dashboard-banner', fallback = null, excludedIds }) {
  const { pathname } = useLocation();
  const currentUser = useStoredAuthUser();
  const { promotions, visitorCountry, dismissedIds, dismissPromotion } = usePromotions();
  const [hiddenMap, setHiddenMap] = useState({});
  const [clockDate, setClockDate] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setClockDate(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  const matchingPromos = useMemo(() => {
    const eligible = [...(promotions || [])]
      .filter((promo) => promo.enabled && promo.placement === placement)
      .filter((promo) => !excludedIds?.includes(promo.id))
      .filter((promo) => matchesPromoAudience(promo, currentUser))
      .filter((promo) => matchesPromoCountry(promo, visitorCountry))
      .filter((promo) => matchesPromoSchedule(promo, clockDate))
      .filter((promo) => matchesPromoDiscount(promo, clockDate))
      .filter((promo) => matchesPromoRoute(promo, pathname));
    return preferRegionalPromotions(eligible)
      .filter((promo) => {
        if (placement === 'dashboard-banner') return true;
        if (hiddenMap[promo.id]) return false;
        const key = `${promo.id}:${promo.updatedAt || 'v1'}`;
        return promo.frequency === 'always-per-load' || !dismissedIds[key];
      })
      .sort((a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99));
  }, [promotions, visitorCountry, placement, excludedIds, currentUser, pathname, hiddenMap, dismissedIds, clockDate]);

  if (!matchingPromos.length) return fallback;

  if (placement === 'top-bar') {
    return <TopAnnouncementBar promo={matchingPromos[0]} />;
  }

  const handleDismiss = (promo) => {
    setHiddenMap((prev) => ({ ...prev, [promo.id]: true }));
    if (promo.frequency !== 'always-per-load') {
      dismissPromotion(promo);
    }
  };

  return (
    <div className="space-y-4">
      {matchingPromos.map((promo) =>
        placement === 'right-rail-card' ? (
          <RightRailPromoCard
            key={promo.id}
            promo={promo}
            onDismiss={() => handleDismiss(promo)}
          />
        ) : (
          <DashboardPromoBanner key={promo.id} promo={promo} />
        )
      )}
    </div>
  );
}
