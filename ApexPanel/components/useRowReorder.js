import { useEffect, useId, useRef, useState } from 'react';

function rowAt(group, x, y) {
  const row = document.elementFromPoint(x, y)?.closest('[data-row-reorder]');
  return row?.dataset.rowReorder === group ? Number(row.dataset.rowIndex) : null;
}

function clearTouch(touch) {
  clearTimeout(touch.current?.hold);
  cancelAnimationFrame(touch.current?.frame);
  touch.current = null;
}

function scrollParent(list) {
  for (let parent = list.parentElement; parent; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return document.scrollingElement;
}

function isRowAction(target) {
  return Boolean(target.closest('button, a:not([data-row-drag-origin])'));
}

export function useRowReorder(items, onChange, { listRef, enabled, canDrop, scope } = {}) {
  const dragged = useRef(null);
  const actionStart = useRef(false);
  const touch = useRef(null);
  const group = useId();
  const [dropIndex, setDropIndex] = useState(null);

  useEffect(() => {
    const list = listRef?.current;
    if (!enabled || !list) return;

    function followTouch(event) {
      const active = touch.current;
      const point = event.touches[0];
      if (!active || point?.identifier !== active.identifier) return;
      if (dragged.current === null) {
        if (Math.hypot(point.clientX - active.x, point.clientY - active.y) > 8) clearTouch(touch);
        return;
      }

      event.preventDefault();
      active.x = point.clientX;
      active.y = point.clientY;
      setDropIndex(rowAt(group, active.x, active.y));

      const scrollArea = active.scrollArea ??= scrollParent(list);
      const bounds = !scrollArea || scrollArea === document.scrollingElement
        ? { top: 0, bottom: window.innerHeight } : scrollArea.getBoundingClientRect();
      const top = Math.max(0, bounds.top);
      const bottom = Math.min(window.innerHeight, bounds.bottom);
      const step = active.y < top + 48 ? -8 : active.y > bottom - 48 ? 8 : 0;
      cancelAnimationFrame(active.frame);
      if (!step || !scrollArea) return;

      function scroll() {
        const before = scrollArea.scrollTop;
        scrollArea.scrollTop += step;
        if (before === scrollArea.scrollTop) return;
        setDropIndex(rowAt(group, active.x, active.y));
        active.frame = requestAnimationFrame(scroll);
      }
      active.frame = requestAnimationFrame(scroll);
    }

    list.addEventListener('touchmove', followTouch, { passive: false });
    return () => {
      list.removeEventListener('touchmove', followTouch);
      dragged.current = null;
      clearTouch(touch);
    };
  }, [listRef, enabled, group, scope]);

  const canMove = (from, to) => Number.isInteger(from) && Number.isInteger(to) &&
    from >= 0 && from < items.length && to >= 0 && to < items.length && from !== to && (!canDrop || canDrop(items[from], items[to]));
  function move(from, to) {
    if (!canMove(from, to)) return false;
    const reordered = [...items];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    onChange(reordered);
    return true;
  }
  function endDrag() {
    dragged.current = null;
    setDropIndex(null);
    clearTouch(touch);
  }
  return (index) => {
    if (!enabled) return {};
    return {
      'data-row-reorder': group,
      'data-row-index': index,
      'data-drop-target': dropIndex === index && canMove(dragged.current, index) || undefined,
      onDragOver: (event) => {
        if (dragged.current === null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = dragged.current === index || canMove(dragged.current, index) ? 'move' : 'none';
        setDropIndex(index);
      },
      onDrop: (event) => {
        if (dragged.current === null) return;
        event.preventDefault();
        move(dragged.current, index);
        endDrag();
      },
      draggable: true,
      onPointerDown: (event) => { actionStart.current = isRowAction(event.target); },
      onDragStart: (event) => {
        if (actionStart.current || isRowAction(event.target)) { event.preventDefault(); return; }
        clearTouch(touch);
        dragged.current = index;
        setDropIndex(index);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index + 1));
      },
      onDragEnd: endDrag,
      'data-row-draggable': true,
      'data-row-dragging': dragged.current === index || undefined,
      tabIndex: 0,
      'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
      onKeyDown: (event) => {
        const row = event.currentTarget;
        if (event.target !== row || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        if (move(index, index + (event.key === 'ArrowUp' ? -1 : 1))) {
          requestAnimationFrame(() => {
            if (row.isConnected && document.activeElement === document.body) row.focus({ preventScroll: true });
          });
        }
      },
      onTouchStart: (event) => {
        if (event.touches.length !== 1) { endDrag(); return; }
        if (isRowAction(event.target)) return;
        const { identifier, clientX, clientY } = event.touches[0];
        touch.current = {
          identifier, x: clientX, y: clientY,
          hold: setTimeout(() => {
            dragged.current = index;
            setDropIndex(index);
          }, 250),
        };
      },
      onTouchEnd: (event) => {
        const active = touch.current;
        if (!active) return;
        const point = Array.from(event.changedTouches).find(({ identifier }) => identifier === active.identifier);
        if (!point) return;
        if (dragged.current === index) {
          event.preventDefault();
          move(index, rowAt(group, point.clientX, point.clientY));
        }
        endDrag();
      },
      onTouchCancel: endDrag,
      onContextMenu: (event) => { if (touch.current) event.preventDefault(); },
    };
  };
}
