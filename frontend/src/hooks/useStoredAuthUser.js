import { useSyncExternalStore } from 'react';
import { getAuthSnapshot, subscribeToAuthStore } from '../utils/auth';

/**
 * React hook subscribing synchronously to same-tab, cross-tab, and bfcache auth changes.
 */
export function useStoredAuthUser() {
  return useSyncExternalStore(subscribeToAuthStore, getAuthSnapshot, () => null);
}

export default useStoredAuthUser;
