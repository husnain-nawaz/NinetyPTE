import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../frontend/src/hooks/useStoredAuthUser';
import { isSuperAdmin, restoreOrVerifySession } from '../frontend/src/utils/auth';

/**
 * Route guard ensuring only the verified Super Admin account
 * can access SuperDashboard routes.
 */
export default function SuperAdminRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();

  useEffect(() => {
    if (!user) return;
    restoreOrVerifySession();
  }, [user]);

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isSuperAdmin(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
