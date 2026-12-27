import { useEffect } from 'react';
import PortalAnalyticsView from '../../shared/analytics/performance/PortalAnalyticsView';
import { usePortal } from '../../shared/portalContext';

/**
 * PTE Core Performance Progress analytics page (/v1/analytics when PTE Core track
 * is active, or /v1/core/analytics directly).
 */
export default function CoreAnalyticsPage() {
  const { setPortalMode } = usePortal();

  useEffect(() => {
    setPortalMode('core');
  }, [setPortalMode]);

  return <PortalAnalyticsView track="core" />;
}
