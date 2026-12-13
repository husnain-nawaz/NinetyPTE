import { Navigate, useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../frontend/src/hooks/useStoredAuthUser';
import usePortalSession from '../frontend/src/hooks/usePortalSession';
import { canAccessSuperDashboard, getDashboardHomePath } from '../frontend/src/utils/auth';

/**
 * Refreshes the session and admits users with dashboard access.
 */
export default function SuperAdminRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();
  const checking = usePortalSession();

  if (checking) return null;
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!canAccessSuperDashboard(user)) {
    return <Navigate to={getDashboardHomePath(user)} replace />;
  }

  return children;
}
