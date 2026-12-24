import { useCallback, useEffect, useState } from 'react';

export default function useSuccessNotice() {
  const [notice, setNotice] = useState(null);
  const setMessage = useCallback((message) => {
    setNotice(message ? { message } : null);
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice((current) => (current === notice ? null : current));
    }, 5_000);

    return () => window.clearTimeout(timer);
  }, [notice]);

  return [notice?.message ?? '', setMessage];
}
