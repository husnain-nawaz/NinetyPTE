import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useStoredAuthUser } from '../../frontend/src/hooks/useStoredAuthUser';
import { restoreOrVerifySession } from '../../frontend/src/utils/auth';

export default function ProtectedRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();

  useEffect(() => {
    if (!user) return;
    restoreOrVerifySession();
  }, [user]);

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
