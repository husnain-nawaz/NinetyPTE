import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { iconButton } from './mockTestControls';

function rowAt(group, x, y) {
  const row = document.elementFromPoint(x, y)?.closest('[data-mock-reorder]');
  return row?.dataset.mockReorder === group ? Number(row.dataset.mockIndex) : null;
}

function clearTouch(touch) {
  clearTimeout(touch.current?.hold);
  cancelAnimationFrame(touch.current?.frame);
  touch.current = null;
}

export function useMockReorder(items, onChange, { cardList, cardsEnabled } = {}) {
  const dragged = useRef(null);
  const touch = useRef(null);
  const group = useId();
  const [dropIndex, setDropIndex] = useState(null);

  useEffect(() => {
    const list = cardList?.current;
    if (!cardsEnabled || !list) return;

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

      const main = list.closest('main');
      const scrollArea = main && main.scrollHeight > main.clientHeight && /auto|scroll/.test(getComputedStyle(main).overflowY)
        ? main : document.scrollingElement;
      const bounds = scrollArea === main ? main.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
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
      if (touch.current) dragged.current = null;
      clearTouch(touch);
    };
  }, [cardList, cardsEnabled, group]);

  function move(from, to) {
    if (from === to || from == null || to < 0 || to >= items.length) return;
    const reordered = [...items];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    onChange(reordered);
  }
  function endDrag() {
    dragged.current = null;
    setDropIndex(null);
    clearTouch(touch);
  }
  function dragProps(index) {
    return {
      draggable: true,
      onDragStart: (event) => {
        clearTouch(touch);
        dragged.current = index;
        setDropIndex(index);
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index + 1));
      },
      onDragEnd: endDrag,
    };
  }
  return {
    move,
    itemProps: (index) => ({
      'data-mock-reorder': group,
      'data-mock-index': index,
      'data-drop-target': dropIndex === index && dragged.current !== null && dragged.current !== index || undefined,
      onDragOver: (event) => {
        if (dragged.current === null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropIndex(index);
      },
      onDrop: (event) => {
        if (dragged.current === null) return;
        event.preventDefault();
        move(dragged.current, index);
        endDrag();
      },
    }),
    cardProps: (index) => ({
      ...dragProps(index),
      'data-mock-draggable': true,
      'data-mock-dragging': dragged.current === index || undefined,
      tabIndex: 0,
      'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        move(index, index + (event.key === 'ArrowUp' ? -1 : 1));
      },
      onTouchStart: (event) => {
        if (event.touches.length !== 1) { endDrag(); return; }
        if (event.target.closest('button, a')) return;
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
        const to = rowAt(group, point.clientX, point.clientY);
        if (dragged.current === index && to !== null) move(index, to);
        endDrag();
      },
      onTouchCancel: endDrag,
      onContextMenu: (event) => { if (touch.current) event.preventDefault(); },
    }),
    handleProps: (index) => ({
      ...dragProps(index),
      onPointerDown: (event) => {
        if (event.pointerType !== 'touch') return;
        event.preventDefault();
        dragged.current = index;
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event) => {
        if (event.pointerType === 'touch' && dragged.current === index) setDropIndex(rowAt(group, event.clientX, event.clientY));
      },
      onPointerUp: (event) => {
        if (event.pointerType !== 'touch' || dragged.current !== index) return;
        const to = rowAt(group, event.clientX, event.clientY);
        if (to !== null) move(index, to);
        endDrag();
      },
      onPointerCancel: endDrag,
    }),
  };
}

export function MockOrderControls({ index, length, reorder, label, disabled }) {
  return <div className="flex shrink-0 items-center gap-1">
    <span {...(!disabled && reorder.handleProps(index))} title={`Drag to move ${label}`} aria-hidden="true"
      className="grid size-9 touch-none cursor-grab place-items-center rounded-md text-slate-500 active:cursor-grabbing dark:text-zinc-400">
      <GripVertical className="size-4" />
    </span>
    {[{ Icon: ArrowUp, direction: -1, label: 'up' }, { Icon: ArrowDown, direction: 1, label: 'down' }].map(({ Icon, direction, label: directionLabel }) => (
      <button key={direction} type="button" title={`Move ${directionLabel}`} aria-label={`Move ${label} ${directionLabel}`}
        disabled={disabled || index + direction < 0 || index + direction >= length}
        className={iconButton}
        onClick={() => reorder.move(index, index + direction)}><Icon aria-hidden="true" className="size-4" /></button>
    ))}
  </div>;
}
