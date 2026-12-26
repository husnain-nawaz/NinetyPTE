import { useRef } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { iconButton } from './mockTestControls';

export function useMockReorder(items, onChange) {
  const dragged = useRef(null);
  function move(from, to) {
    if (from === to || from == null || to < 0 || to >= items.length) return;
    const reordered = [...items];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    onChange(reordered);
  }
  return {
    move,
    itemProps: (index) => ({
      onDragOver: (event) => { if (dragged.current !== null) event.preventDefault(); },
      onDrop: (event) => {
        event.preventDefault();
        move(dragged.current, index);
        dragged.current = null;
      },
    }),
    handleProps: (index) => ({
      draggable: true,
      onDragStart: (event) => {
        dragged.current = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index + 1));
      },
      onDragEnd: () => { dragged.current = null; },
    }),
  };
}

export function MockOrderControls({ index, length, reorder, label, disabled }) {
  return <div className="flex shrink-0 items-center gap-1">
    <span {...(!disabled && reorder.handleProps(index))} title={`Drag to move ${label}`} aria-hidden="true"
      className="hidden size-9 cursor-grab place-items-center text-slate-500 active:cursor-grabbing sm:grid">
      <GripVertical className="size-4" />
    </span>
    {[{ Icon: ArrowUp, direction: -1, label: 'up' }, { Icon: ArrowDown, direction: 1, label: 'down' }].map(({ Icon, direction, label: directionLabel }) => (
      <button key={direction} type="button" title={`Move ${directionLabel}`} aria-label={`Move ${label} ${directionLabel}`}
        disabled={disabled || index + direction < 0 || index + direction >= length}
        className={iconButton} onClick={() => reorder.move(index, index + direction)}><Icon aria-hidden="true" className="size-4" /></button>
    ))}
  </div>;
}
