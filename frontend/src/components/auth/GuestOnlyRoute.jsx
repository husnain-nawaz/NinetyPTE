import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { CyanBarsLoader } from '../../../../PTEDashboard/shared/CyanBarsLoader';
import { useStoredAuthUser } from '../../hooks/useStoredAuthUser';
import { resolvePostAuthDestination, restoreOrVerifySession } from '../../utils/auth';

/**
 * Blocks authenticated users from accessing guest-only auth routes (/login, /signin, /signup, /register),
 * verifying cookie-backed sessions, cross-tab login events, and browser bfcache restores.
 */
export default function GuestOnlyRoute({ children }) {
  const location = useLocation();
  const user = useStoredAuthUser();
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    if (user) return undefined;

    let active = true;
    const verifySession = (force = false) => {
      restoreOrVerifySession({ force }).then((resolvedUser) => {
        if (active && !resolvedUser) {
          setSessionChecked(true);
        }
      });
    };

    verifySession(true);

    const handleResumeCheck = () => {
      if (document.visibilityState === 'hidden') return;
      verifySession(true);
    };

    window.addEventListener('pageshow', handleResumeCheck);
    window.addEventListener('popstate', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    document.addEventListener('visibilitychange', handleResumeCheck);

    return () => {
      active = false;
      window.removeEventListener('pageshow', handleResumeCheck);
      window.removeEventListener('popstate', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      document.removeEventListener('visibilitychange', handleResumeCheck);
    };
  }, [user, location.key]);

  if (user) {
    const destination = resolvePostAuthDestination(user, location.state?.from);
    return <Navigate to={destination} replace />;
  }

  if (!sessionChecked) {
    return <CyanBarsLoader fullScreen />;
  }

  return children;
}
