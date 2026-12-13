import { useEffect, useState } from 'react';
import { restoreOrVerifySession } from '../utils/auth';

export default function usePortalSession() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    function refresh() {
      if (document.visibilityState !== 'visible') return;
      restoreOrVerifySession().catch(() => null).finally(() => {
        if (active) setChecking(false);
      });
    }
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

  return checking;
}
