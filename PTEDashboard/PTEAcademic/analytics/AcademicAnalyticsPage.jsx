import PortalAnalyticsView from '../../shared/analytics/performance/PortalAnalyticsView';

/**
 * PTE Academic Performance Progress analytics page (/v1/analytics when Academic track
 * is active).
 */
export default function AcademicAnalyticsPage() {
  return <PortalAnalyticsView track="academic" />;
}
