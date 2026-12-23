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
import { FloatingPromoCard, PopupPromoModal } from './PromoRenderer';

function isPromoHidden(promo, dismissedIds) {
  if (!promo?.id) return true;
  if (promo.frequency === 'always-per-load') return Boolean(dismissedIds[`session:${promo.id}`]);
  const key = `${promo.id}:${promo.updatedAt || 'v1'}`;
  return Boolean(dismissedIds[key]);
}

/**
 * Globally mounts inside AppContent to display targeted center popup modals and floating
 * promotional cards anywhere on the website (all pages or specific Super Admin routes).
 */
export default function PromoOverlayRenderer() {
  const { pathname } = useLocation();
  const currentUser = useStoredAuthUser();
  const { promotions, visitorCountry, dismissedIds, dismissPromotion } = usePromotions();
  const [locallyHiddenIds, setLocallyHiddenIds] = useState({});
  const [readyDelayIds, setReadyDelayIds] = useState({});
  const [clockDate, setClockDate] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setClockDate(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  const matchingOverlays = useMemo(() => {
    return [...(promotions || [])]
      .filter((promo) => promo.enabled)
      .filter((promo) => promo.placement === 'popup-modal' || promo.placement === 'floating-card')
      .filter((promo) => matchesPromoAudience(promo, currentUser))
      .filter((promo) => matchesPromoCountry(promo, visitorCountry))
      .filter((promo) => matchesPromoSchedule(promo, clockDate))
      .filter((promo) => matchesPromoDiscount(promo, clockDate))
      .filter((promo) => matchesPromoRoute(promo, pathname))
      .sort((a, b) => (Number(a.priority) || 99) - (Number(b.priority) || 99));
  }, [promotions, visitorCountry, currentUser, pathname, clockDate]);

  const visible = (promo) => !locallyHiddenIds[promo.id] && !isPromoHidden(promo, dismissedIds);
  const activePopup = preferRegionalPromotions(matchingOverlays.filter((promo) => promo.placement === 'popup-modal')).find(visible);
  const activeFloating = preferRegionalPromotions(matchingOverlays.filter((promo) => promo.placement === 'floating-card')).find(visible);

  useEffect(() => {
    const timers = [];
    for (const promo of [activePopup, activeFloating].filter(Boolean)) {
      const delayMs = (Number(promo.delaySeconds) || 0) * 1000;
      const delayKey = `${promo.id}:${pathname}`;
      if (delayMs <= 0) {
        timers.push(setTimeout(() => setReadyDelayIds((prev) => ({ ...prev, [delayKey]: true })), 0));
      } else {
        timers.push(
          setTimeout(() => setReadyDelayIds((prev) => ({ ...prev, [delayKey]: true })), delayMs)
        );
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [activePopup, activeFloating, pathname]);

  const handleClose = (promo) => {
    if (!promo) return;
    setLocallyHiddenIds((prev) => ({ ...prev, [promo.id]: true }));
    if (promo.frequency !== 'always-per-load') {
      dismissPromotion(promo);
    }
  };

  const popupReady = activePopup && readyDelayIds[`${activePopup.id}:${pathname}`];
  const floatingReady = activeFloating && readyDelayIds[`${activeFloating.id}:${pathname}`];

  return (
    <>
      {floatingReady && (
        <FloatingPromoCard
          promo={activeFloating}
          onDismiss={() => handleClose(activeFloating)}
        />
      )}
      {popupReady && (
        <PopupPromoModal
          promo={activePopup}
          onClose={() => handleClose(activePopup)}
        />
      )}
    </>
  );
}
