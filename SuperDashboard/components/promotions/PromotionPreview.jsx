import { useEffect, useRef } from 'react';
import {
  DashboardPromoBanner,
  FloatingPromoCard,
  PopupPromoModal,
  RightRailPromoCard,
} from '../../../frontend/src/promotions';
import TopAnnouncementBar from '../../../frontend/src/promotions/TopAnnouncementBar';

export default function PromotionPreview({ promo, onClose }) {
  const overlayRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const isPopup = promo.placement === 'popup-modal';
  const isFloating = promo.placement === 'floating-card';

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!isPopup && !isFloating) return;
    const trigger = document.activeElement;
    overlayRef.current?.querySelector('button')?.focus();
    const dismiss = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', dismiss);
    return () => {
      window.removeEventListener('keydown', dismiss);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [isPopup, isFloating]);

  if (isPopup || isFloating) {
    return (
      <div ref={overlayRef}>
        {isPopup
          ? <PopupPromoModal promo={promo} isPreview onClose={onClose} />
          : <FloatingPromoCard promo={{ ...promo, dismissible: true }} isPreview onDismiss={onClose} />}
      </div>
    );
  }

  if (promo.placement === 'top-bar') {
    return <div className="overflow-hidden rounded-lg"><TopAnnouncementBar promo={promo} isPreview /></div>;
  }

  if (promo.placement === 'right-rail-card') {
    return <div className="max-w-sm"><RightRailPromoCard promo={promo} isPreview /></div>;
  }

  return <DashboardPromoBanner promo={promo} isPreview />;
}
