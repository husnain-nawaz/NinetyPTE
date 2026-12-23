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
} from './promoPresets';
import { DashboardPromoBanner, RightRailPromoCard } from './PromoRenderer';
import TopAnnouncementBar from './TopAnnouncementBar';

/**
 * Renders active Super Admin promotional banners or right-rail cards inside the Student Dashboard.
 */
export default function DashboardPromoSlot({ placement = 'dashboard-banner' }) {
  const { pathname } = useLocation();
  const currentUser = useStoredAuthUser();
  const { promotions, visitorCountry, announcementCountry, dismissedIds, dismissPromotion } = usePromotions();
  const country = placement === 'top-bar' ? announcementCountry : visitorCountry;
  const [hiddenMap, setHiddenMap] = useState({});
  const [clockDate, setClockDate] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setClockDate(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  const matchingPromos = useMemo(() => {
    return [...(promotions || [])]
      .filter((promo) => promo.enabled && promo.placement === placement)
      .filter((promo) => matchesPromoAudience(promo, currentUser))
      .filter((promo) => matchesPromoCountry(promo, country))
      .filter((promo) => matchesPromoSchedule(promo, clockDate))
      .filter((promo) => matchesPromoDiscount(promo, clockDate))
      .filter((promo) => matchesPromoRoute(promo, pathname))
      .filter((promo) => {
        if (hiddenMap[promo.id]) return false;
        const key = `${promo.id}:${promo.updatedAt || 'v1'}`;
        return promo.frequency === 'always-per-load' || !dismissedIds[key];
      })
      .sort((a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99));
  }, [promotions, country, placement, currentUser, pathname, hiddenMap, dismissedIds, clockDate]);

  if (!matchingPromos.length) return null;

  if (placement === 'top-bar') {
    const promo = matchingPromos.find((item) => item.countryScope === 'specific') || matchingPromos[0];
    return <TopAnnouncementBar promo={promo} />;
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
