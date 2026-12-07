import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../hooks/useStoredAuthUser';
import { usePromotions } from './promoContext';
import { matchesPromoAudience, matchesPromoRoute } from './promoPresets';
import { DashboardPromoBanner, RightRailPromoCard } from './PromoRenderer';

/**
 * Renders active Super Admin promotional banners or right-rail cards inside the Student Dashboard.
 */
export default function DashboardPromoSlot({ placement = 'dashboard-banner' }) {
  const { pathname } = useLocation();
  const currentUser = useStoredAuthUser();
  const { promotions, dismissedIds, dismissPromotion } = usePromotions();
  const [hiddenMap, setHiddenMap] = useState({});

  const matchingPromos = useMemo(() => {
    return [...(promotions || [])]
      .filter((promo) => promo.enabled && promo.placement === placement)
      .filter((promo) => matchesPromoAudience(promo, currentUser))
      .filter((promo) => matchesPromoRoute(promo, pathname))
      .filter((promo) => {
        if (hiddenMap[promo.id]) return false;
        const key = `${promo.id}:${promo.updatedAt || 'v1'}`;
        return promo.frequency === 'always-per-load' || !dismissedIds[key];
      })
      .sort((a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99));
  }, [promotions, placement, currentUser, pathname, hiddenMap, dismissedIds]);

  if (!matchingPromos.length) return null;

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
          <DashboardPromoBanner
            key={promo.id}
            promo={promo}
            onDismiss={() => handleDismiss(promo)}
          />
        )
      )}
    </div>
  );
}
