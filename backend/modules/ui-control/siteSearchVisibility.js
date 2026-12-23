import { SITE_SEARCH_VISIBILITY_CONTROL } from '../../shared/siteSearchVisibility.js';
import { findUiControlByKey } from './uiControl.model.js';

const CACHE_TTL_MS = 30_000;
let cached;

export function getSiteSearchIndexingBlocked() {
  const now = Date.now();
  if (cached?.expiresAt > now) return cached.value;

  const value = findUiControlByKey(SITE_SEARCH_VISIBILITY_CONTROL)
    .then((control) => control?.isEnabled === true)
    .catch((error) => {
      if (cached?.value === value) cached = undefined;
      throw error;
    });

  cached = { value, expiresAt: now + CACHE_TTL_MS };
  return value;
}

export function invalidateSiteSearchVisibility() {
  cached = undefined;
}
