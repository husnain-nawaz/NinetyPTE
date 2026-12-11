import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../frontend/src/hooks/useStoredAuthUser';
import { canAccessSuperDashboard, restoreOrVerifySession } from '../frontend/src/utils/auth';

/**
 * Refreshes the session and admits users with dashboard access.
 */
export default function SuperAdminRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      restoreOrVerifySession().finally(() => {
        if (active) setChecking(false);
      });
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, []);

  if (checking) return <p role="status" className="p-6 text-sm">Checking dashboard access…</p>;
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!canAccessSuperDashboard(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
