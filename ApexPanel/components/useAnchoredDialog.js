import { useLayoutEffect } from 'react';

export default function useAnchoredDialog(dialogRef, triggerRef, { alignStart, focusSelector }) {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;

    function position() {
      const anchor = trigger.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const anchorLeft = alignStart ? anchor.left : anchor.right - dialog.offsetWidth;
      const left = Math.min(anchorLeft, window.innerWidth - dialog.offsetWidth - margin);
      const below = anchor.bottom + gap;
      const above = anchor.top - gap - dialog.offsetHeight;
      const bottomLimit = window.innerHeight - dialog.offsetHeight - margin;
      dialog.style.left = `${Math.max(margin, left)}px`;
      dialog.style.top = `${Math.max(margin, Math.min(bottomLimit, below <= bottomLimit ? below : above))}px`;
    }

    dialog.showModal();
    position();
    dialog.querySelector(focusSelector)?.focus({ preventScroll: true });
    window.addEventListener('resize', position);
    const observer = new ResizeObserver(position);
    observer.observe(dialog);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      dialog.close();
      trigger.focus({ preventScroll: true });
    };
  }, [alignStart, dialogRef, focusSelector, triggerRef]);
}
