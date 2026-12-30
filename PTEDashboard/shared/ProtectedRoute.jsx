import { Fragment, useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isPortalRestricted } from '../../backend/shared/accountAccess.js';
import { useStoredAuthUser } from '../../frontend/src/hooks/useStoredAuthUser';
import usePortalSession from '../../frontend/src/hooks/usePortalSession';
import { getDashboardHomePath } from '../../frontend/src/utils/auth';
import CyanBarsLoader from './CyanBarsLoader';
import { isPortalHomePath, usePortal } from './portalContext';

export default function ProtectedRoute({ children }) {
  const location = useLocation();
  const { portalMode } = usePortal();
  const user = useStoredAuthUser();

  const checking = usePortalSession();
  const preload = children?.type?.preload;
  useEffect(() => {
    if (checking && user && preload) preload().catch(() => {});
  }, [checking, user, preload]);

  if (checking) return <CyanBarsLoader fullScreen label="Checking your session" />;
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (isPortalRestricted(user, 'student')) return <Navigate to={getDashboardHomePath(user)} replace />;
  const { reset, purgedThrough } = user.learningHistory ?? {};
  const learningKey = `${user.id}:${reset?.id ?? ''}:${reset?.status ?? ''}:${purgedThrough ?? ''}`;
  const showsOwnLoadingState = isPortalHomePath(location.pathname) || /^\/v1\/(?:core\/)?practice\//.test(location.pathname)
    || /^\/(?:(?:v1\/(?:core\/)?)?analytics|core-analytics)\/?$/i.test(location.pathname);
  const contentKey = showsOwnLoadingState ? learningKey : `${learningKey}:${portalMode}`;
  return <Fragment key={contentKey}>{children}</Fragment>;
}
