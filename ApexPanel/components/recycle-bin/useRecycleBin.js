import { useEffect, useState } from 'react';

export default function useRecycleBin(open, { read, restore, purge }, onChanged) {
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
    requestRestore: (item) => setTarget({ item, action: 'restore' }),
    requestPurge: (item) => setTarget({ item, action: 'purge' }),
    closeConfirmation: () => setTarget(null),
    confirmAction: async () => {
      const { item, action } = target;
      await (action === 'restore' ? restore : purge)(item.id);
      setResult((previous) => previous?.items
        ? { ...previous, items: previous.items.filter(({ id }) => id !== item.id) }
        : previous);
      await onChanged?.(item, action);
    },
  };
}
