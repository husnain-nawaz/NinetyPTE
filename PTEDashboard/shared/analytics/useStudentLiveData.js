import { useCallback, useEffect, useRef, useState } from 'react';
import { useStoredAuthUser } from '../../../frontend/src/hooks/useStoredAuthUser';
import { getLearningHistoryViewKey } from '../../../frontend/src/utils/auth';
import { LEARNING_ACTIVITY_EVENT } from './learningActivity';

export default function useStudentLiveData(load, { enabled = true, refreshMs = 30_000, timeoutMs = 15_000 } = {}) {
  const user = useStoredAuthUser();
  const scope = user?.id == null ? '' : getLearningHistoryViewKey(user);
  const [result, setResult] = useState(null);
  const reload = useRef(null);

  useEffect(() => {
    if (!enabled || !scope) return;
    const controller = new AbortController();
    let inFlight = false;
    let refreshQueued = false;

    async function refresh(queue = false) {
      if (document.hidden || controller.signal.aborted) return;
      if (inFlight) {
        refreshQueued ||= queue;
        return;
      }
      inFlight = true;
      setResult((previous) => previous?.load === load && previous.scope === scope && previous.error && !previous.data ? null : previous);
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs)]);
      try {
        const data = await load(signal);
        if (!controller.signal.aborted) setResult({ load, scope, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult((previous) => ({ load, scope, error,
          data: previous?.load === load && previous.scope === scope && ![401, 403, 404].includes(error.status) ? previous.data : undefined }));
      } finally {
        inFlight = false;
        if (refreshQueued) {
          refreshQueued = false;
          void refresh();
        }
      }
    }

    const refreshVisible = () => void refresh();
    const onActivity = () => void refresh(true);
    const onStorage = (event) => { if (event.key === LEARNING_ACTIVITY_EVENT) onActivity(); };
    reload.current = onActivity;
    refreshVisible();
    const timer = refreshMs ? window.setInterval(refreshVisible, refreshMs) : undefined;
    window.addEventListener('focus', refreshVisible);
    window.addEventListener(LEARNING_ACTIVITY_EVENT, onActivity);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      reload.current = null;
      window.removeEventListener('focus', refreshVisible);
      window.removeEventListener(LEARNING_ACTIVITY_EVENT, onActivity);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [load, scope, enabled, refreshMs, timeoutMs]);

  const refresh = useCallback(() => reload.current?.(), []);
  const current = enabled && result?.load === load && result?.scope === scope ? result : null;
  return { data: current?.data, error: current?.error, pending: enabled && Boolean(scope) && !current, refresh };
}
