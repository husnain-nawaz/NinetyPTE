import { createContext, useContext } from 'react';
import { createDefaultSitePromotionsConfig } from './promoPresets';

export const PromotionsContext = createContext({
  promotionsConfig: createDefaultSitePromotionsConfig(),
  promotions: [],
  promotionsAvailable: false,
  promotionsLoading: false,
  visitorCountry: null,
  regionalThemeCountry: null,
  announcementCountry: null,
  promotionsSaving: false,
  dismissedIds: {},
  dismissPromotion: () => {},
  saveWebsitePromotions: async () => {},
  refreshWebsitePromotions: async () => {},
});

export function usePromotions() {
  return useContext(PromotionsContext);
}
