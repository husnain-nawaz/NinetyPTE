import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isPortalHomePath } from '../../../backend/shared/promotionRoutes.js';
import useStudentLiveData from '../../../PTEDashboard/shared/analytics/useStudentLiveData';
import { fetchAccountPromotionDiscounts, fetchSitePromotions, saveSitePromotions } from './promoApi';
import { PromotionsContext } from './promoContext';
import { promotionCheckoutUrl } from './promotionCheckoutUrl';
import { PROMOTION_GEO_CACHE_KEY, readPromotionLocation, rememberPromotionGeo } from './promotionLocation';
import {
  createDefaultSitePromotionsConfig,
  matchesPromoRoute,
  normalizePromotionsConfig,
} from './promoPresets';

const PROMO_CACHE_KEY = 'ninetypte_site_promotions_v1';
const DISMISS_SESSION_KEY = 'ninetypte_promo_dismissed_session_v1';
const DISMISS_LOCAL_KEY = 'ninetypte_promo_dismissed_local_v1';
const DEFAULT_PROMOTIONS_CONFIG = createDefaultSitePromotionsConfig();

function readCachedPromotions() {
  try {
    const raw = localStorage.getItem(PROMO_CACHE_KEY);
    return raw ? normalizePromotionsConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeCachedPromotions(config) {
  try {
    localStorage.setItem(PROMO_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota failures
  }
}

function readDismissMap(storage) {
  try {
    const raw = storage.getItem(storage === window.localStorage ? DISMISS_LOCAL_KEY : DISMISS_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadInitialDismissals() {
  if (typeof window === 'undefined') return {};
  return {
    ...readDismissMap(window.localStorage),
    ...readDismissMap(window.sessionStorage),
  };
}

/**
 * Loads, caches, synchronizes, and saves promotional banners & popup modals stored in MySQL.
 */
export default function PromotionsProvider({ children }) {
  const { pathname } = useLocation();
  const [loadedConfig, setPromotionsConfig] = useState(readCachedPromotions);
  const [initialLoadFinished, setInitialLoadFinished] = useState(false);
  const promotionsConfig = loadedConfig ?? DEFAULT_PROMOTIONS_CONFIG;
  const promotionsAvailable = loadedConfig !== null;
  const promotionsLoading = !promotionsAvailable && !initialLoadFinished;
  const [{ visitorCountry, regionalThemeCountry }, setPromotionLocation] = useState(readPromotionLocation);
  const [promotionsSaving, setPromotionsSaving] = useState(false);
  const [dismissedIds, setDismissedIds] = useState(loadInitialDismissals);
  const lastFetchedAtRef = useRef(0);
  const refreshRequestRef = useRef(null);
  const configVersionRef = useRef(0);
  const lastGeoRequestRef = useRef(0);
  const discountQuery = useMemo(() => new URLSearchParams(promotionsConfig.promotions
    .filter((promo) => promo.enabled && promo.discountId && !promo.discount?.code &&
      promo.placement !== 'right-rail-card' && !(promo.placement === 'dashboard-banner' && isPortalHomePath(pathname)) &&
      promo.audience !== 'guests' && matchesPromoRoute(promo, pathname))
    .map(({ id }) => ['id', id])).toString(), [promotionsConfig.promotions, pathname]);
  const loadDiscounts = useCallback((signal) => fetchAccountPromotionDiscounts(discountQuery, signal), [discountQuery]);
  const { data: accountDiscounts, error: discountError } = useStudentLiveData(loadDiscounts, {
    enabled: Boolean(discountQuery), refreshMs: 60_000,
  });
  const visiblePromotions = useMemo(() => {
    if (discountError || !accountDiscounts?.length) return promotionsConfig.promotions;
    const terms = new Map(accountDiscounts.map(({ id, discountId, discount }) => [id, { discountId, discount }]));
    return promotionsConfig.promotions.map((promotion) => {
      const accountTerm = terms.get(promotion.id);
      if (!accountTerm || accountTerm.discountId !== promotion.discountId) return promotion;
      const resolved = { ...promotion, discount: accountTerm.discount };
      return { ...resolved, ctaUrl: promotionCheckoutUrl(promotion.ctaUrl, resolved) };
    });
  }, [promotionsConfig.promotions, accountDiscounts, discountError]);

  const refreshWebsitePromotions = useCallback(async ({ signal, force = false } = {}) => {
    const now = Date.now();
    if (signal?.aborted || (!force && (refreshRequestRef.current || now - lastFetchedAtRef.current < 10000))) return;
    refreshRequestRef.current?.abort();
    const request = new AbortController();
    refreshRequestRef.current = request;
    const requestSignal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000), ...(signal ? [signal] : [])]);
    lastFetchedAtRef.current = now;
    const version = ++configVersionRef.current;
    const { timeZone } = readPromotionLocation();
    lastGeoRequestRef.current = version;
    try {
      const { config, visitorGeo } = await fetchSitePromotions({ signal: requestSignal });
      if (requestSignal.aborted) return;
      if (visitorGeo && version === lastGeoRequestRef.current) {
        rememberPromotionGeo(visitorGeo, timeZone, now);
        setPromotionLocation(readPromotionLocation());
      }
      if (version !== configVersionRef.current) return;
      setPromotionsConfig(config);
      writeCachedPromotions(config);
    } catch {
      // Keep cached promotions cleanly
    } finally {
      if (refreshRequestRef.current === request) refreshRequestRef.current = null;
    }
  }, []);

  useEffect(() => {
    const hasLinkedPromotions = promotionsConfig.promotions.some((promo) =>
      promo.enabled && promo.discountId && (!promo.endsAt || Date.parse(promo.endsAt) >= Date.now())
    );
    if (!hasLinkedPromotions) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshWebsitePromotions({ signal: controller.signal });
      }
    }, 60000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [promotionsConfig.promotions, refreshWebsitePromotions]);

  useEffect(() => {
    const controller = new AbortController();
    const initialRefresh = window.setTimeout(() => {
      refreshWebsitePromotions({ signal: controller.signal, force: true }).finally(() => {
        if (!controller.signal.aborted) setInitialLoadFinished(true);
      });
    }, 0);

    const connection = navigator.connection;
    let connectionType = connection?.type;
    let connectionChanged = false;
    let refreshTimer;
    const onVisible = () => {
      if (document.visibilityState === 'hidden' || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        if (document.visibilityState === 'hidden' || navigator.onLine === false) return;
        const force = connectionChanged;
        connectionChanged = false;
        setPromotionLocation(readPromotionLocation());
        refreshWebsitePromotions({ signal: controller.signal, force });
      }, 250);
    };
    const onReconnect = () => {
      connectionChanged = true;
      onVisible();
    };
    const onConnectionChange = () => {
      if (connection.type === connectionType) return;
      connectionType = connection.type;
      if (connectionType !== 'none') onReconnect();
    };
    const onStorage = (event) => {
      if (event.key === PROMOTION_GEO_CACHE_KEY) setPromotionLocation(readPromotionLocation());
      if (event.key === PROMO_CACHE_KEY && event.newValue) {
        try {
          const nextConfig = normalizePromotionsConfig(JSON.parse(event.newValue));
          configVersionRef.current += 1;
          setPromotionsConfig(nextConfig);
        } catch {
          // Ignore malformed storage payload
        }
      }
    };

    window.addEventListener('focus', onVisible);
    window.addEventListener('online', onReconnect);
    connection?.addEventListener('change', onConnectionChange);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);

    return () => {
      controller.abort();
      refreshRequestRef.current?.abort();
      window.clearTimeout(initialRefresh);
      window.clearTimeout(refreshTimer);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('online', onReconnect);
      connection?.removeEventListener('change', onConnectionChange);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshWebsitePromotions]);

  const dismissPromotion = useCallback((promo) => {
    if (!promo?.id) return;
    const stamp = promo.updatedAt || 'v1';
    const key = `${promo.id}:${stamp}`;

    setDismissedIds((prev) => ({ ...prev, [key]: true }));
    try {
      if (promo.frequency === 'once-until-updated') {
        const nextLocal = { ...readDismissMap(window.localStorage), [key]: true };
        window.localStorage.setItem(DISMISS_LOCAL_KEY, JSON.stringify(nextLocal));
      } else {
        const nextSession = { ...readDismissMap(window.sessionStorage), [key]: true };
        window.sessionStorage.setItem(DISMISS_SESSION_KEY, JSON.stringify(nextSession));
      }
    } catch {
      // Memory dismissal still hides during active visit
    }
  }, []);

  const saveWebsitePromotions = useCallback(async (nextConfig) => {
    setPromotionsSaving(true);
    try {
      const saved = await saveSitePromotions(nextConfig);
      configVersionRef.current += 1;
      lastFetchedAtRef.current = Date.now();
      setPromotionsConfig(saved);
      writeCachedPromotions(saved);
      return saved;
    } catch (error) {
      if (error.status === 409) await refreshWebsitePromotions({ force: true });
      throw error;
    } finally {
      setPromotionsSaving(false);
    }
  }, [refreshWebsitePromotions]);

  const value = useMemo(
    () => ({
      promotionsConfig,
      promotions: promotionsConfig.promotions || [],
      visiblePromotions,
      promotionsAvailable,
      promotionsLoading,
      initialPromotionsPending: !initialLoadFinished,
      visitorCountry,
      regionalThemeCountry,
      promotionsSaving,
      dismissedIds,
      dismissPromotion,
      saveWebsitePromotions,
      refreshWebsitePromotions,
    }),
    [
      promotionsConfig,
      visiblePromotions,
      promotionsAvailable,
      promotionsLoading,
      initialLoadFinished,
      visitorCountry,
      regionalThemeCountry,
      promotionsSaving,
      dismissedIds,
      dismissPromotion,
      saveWebsitePromotions,
      refreshWebsitePromotions,
    ]
  );

  return (
    <PromotionsContext.Provider value={value}>
      {children}
    </PromotionsContext.Provider>
  );
}
