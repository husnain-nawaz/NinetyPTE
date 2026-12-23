import { useEffect, useState } from 'react';

export default function useRecycleBin(open, { read, restore }, onRestored) {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [target, setTarget] = useState(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    read({ signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setResult({ items, revision });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error: error.message || 'Could not load deleted records.', revision });
    });
    return () => controller.abort();
  }, [open, read, revision]);

  const current = result?.revision === revision ? result : null;
  return {
    items: current?.items || [],
    loading: open && !current,
    error: current?.error,
    reload: () => setRevision((value) => value + 1),
    target,
    requestRestore: setTarget,
    cancelRestore: () => setTarget(null),
    confirmRestore: async () => {
      const restored = await restore(target.id);
      setResult((previous) => ({ ...previous, items: previous.items.filter(({ id }) => id !== target.id) }));
      await onRestored?.(target, restored);
    },
  };
}
