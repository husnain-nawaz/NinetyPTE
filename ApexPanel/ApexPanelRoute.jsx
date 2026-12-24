import { Navigate, useLocation } from 'react-router-dom';
import { CyanBarsLoader } from '../PTEDashboard/shared/CyanBarsLoader';
import { useStoredAuthUser } from '../frontend/src/hooks/useStoredAuthUser';
import usePortalSession from '../frontend/src/hooks/usePortalSession';
import { canAccessApexPanel, getDashboardHomePath } from '../frontend/src/utils/auth';

/**
 * Refreshes the session and admits users with dashboard access.
 */
export default function ApexPanelRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();
  const checking = usePortalSession();

  if (checking) {
    return new URLSearchParams(location.search).get('view') === 'puck-editor'
      ? null : <CyanBarsLoader fullScreen label="Checking ApexPanel access" className="apexpanel-route-loader" />;
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!canAccessApexPanel(user)) {
    return <Navigate to={getDashboardHomePath(user)} replace />;
  }

  return children;
}
