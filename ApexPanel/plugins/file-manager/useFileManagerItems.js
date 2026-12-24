import { useEffect, useState } from 'react';

export const FILE_ITEM = '.wx-cards .wx-item[data-id], .wx-list .wx-row[data-id]';

export default function useFileManagerItems(filesRef, enabled) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!enabled) return;
    const explorer = filesRef.current;
    // The file manager owns its cards and virtualized rows. Follow the actual rendered items.
    function readItems() {
      const next = [...explorer.querySelectorAll(FILE_ITEM)].flatMap((item) => {
        const itemId = item.dataset.id;
        const target = item.matches('.wx-row') ? item.querySelector('.wx-name-cell') : item;
        return target ? [{ itemId, target }] : [];
      });
      setItems((previous) => previous.length === next.length && previous.every(({ itemId, target }, index) =>
        itemId === next[index].itemId && target === next[index].target) ? previous : next);
    }
    const observer = new MutationObserver(readItems);
    observer.observe(explorer, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-id'] });
    readItems();
    return () => observer.disconnect();
  }, [filesRef, enabled]);

  return enabled ? items : [];
}
