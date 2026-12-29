import { createContext, useContext } from 'react';
import { createDefaultSitePromotionsConfig } from './promoPresets';

export const PromotionsContext = createContext({
  promotionsConfig: createDefaultSitePromotionsConfig(),
  promotions: [],
  visiblePromotions: [],
  promotionsAvailable: false,
  promotionsLoading: false,
  initialPromotionsPending: false,
  visitorCountry: null,
  regionalThemeCountry: null,
  promotionsSaving: false,
  dismissedIds: {},
  dismissPromotion: () => {},
  saveWebsitePromotions: async () => {},
  refreshWebsitePromotions: async () => {},
});

export function usePromotions() {
  return useContext(PromotionsContext);
}
