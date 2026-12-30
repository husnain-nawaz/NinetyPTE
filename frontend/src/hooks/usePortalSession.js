import { useEffect, useState } from 'react';
import { restoreOrVerifySession } from '../utils/auth';

export default function usePortalSession() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    function refresh() {
      restoreOrVerifySession().catch(() => null).finally(() => {
        if (active) setChecking(false);
      });
    }
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refresh();
    }
    refresh();
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const timer = window.setInterval(refreshWhenVisible, 30_000);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.clearInterval(timer);
    };
  }, []);

  return checking;
}
