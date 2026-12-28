import DashboardHomeShell from '../../shared/home/DashboardHomeShell';
import { CORE_HOME_DATA } from './coreHomeData';

/**
 * NinetyPTE PTE Core Student Portal Home Page (/v1/core/dashboard, /core-dashboard,
 * or /dashboard when PTE Core is selected in the header track switcher).
 */
export default function CoreDashboardPage() {
  return <DashboardHomeShell track="core" data={CORE_HOME_DATA} />;
}
