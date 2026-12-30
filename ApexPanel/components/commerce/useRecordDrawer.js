import { useLayoutEffect, useRef } from 'react';

export default function useRecordDrawer(onClose) {
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function close(afterClose = onClose) {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.hasAttribute('data-closing')) return;
    dialog.dataset.closing = '';
    dialog.inert = true;

    function finish() {
      if (dialogRef.current !== dialog) return;
      dialog.inert = false;
      dialog.close();
      afterClose();
    }

    const transitions = dialog.getAnimations();
    if (!transitions.length) finish();
    else void Promise.allSettled(transitions.map((transition) => transition.finished)).then(finish);
  }

  return { dialogRef, close };
}
