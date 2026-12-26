import { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { iconButton } from './mockTestControls';

export function useMockReorder(items, onChange) {
  const dragged = useRef(null);
  const group = useId();
  const [dropIndex, setDropIndex] = useState(null);
  function move(from, to) {
    if (from === to || from == null || to < 0 || to >= items.length) return;
    const reordered = [...items];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    onChange(reordered);
  }
  function endDrag() {
    dragged.current = null;
    setDropIndex(null);
  }
  function dropTarget(event) {
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-mock-reorder]');
    return row?.dataset.mockReorder === group ? Number(row.dataset.mockIndex) : null;
  }
  return {
    move,
    itemProps: (index) => ({
      'data-mock-reorder': group,
      'data-mock-index': index,
      'data-drop-target': dropIndex === index && dragged.current !== index || undefined,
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
    handleProps: (index) => ({
      draggable: true,
      onDragStart: (event) => {
        dragged.current = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index + 1));
      },
      onDragEnd: endDrag,
      onPointerDown: (event) => {
        if (event.pointerType !== 'touch') return;
        event.preventDefault();
        dragged.current = index;
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event) => {
        if (event.pointerType === 'touch' && dragged.current === index) setDropIndex(dropTarget(event));
      },
      onPointerUp: (event) => {
        if (event.pointerType !== 'touch' || dragged.current !== index) return;
        const to = dropTarget(event);
        if (to !== null) move(index, to);
        endDrag();
      },
      onPointerCancel: endDrag,
    }),
  };
}

export function MockOrderControls({ index, length, reorder, label, disabled, compact = false }) {
  return <div className="flex shrink-0 items-center gap-1">
    <span {...(!disabled && reorder.handleProps(index))} title={`Drag to move ${label}`} aria-hidden="true"
      className="grid size-9 touch-none cursor-grab place-items-center rounded-md text-slate-500 active:cursor-grabbing dark:text-zinc-400">
      <GripVertical className="size-4" />
    </span>
    {[{ Icon: ArrowUp, direction: -1, label: 'up' }, { Icon: ArrowDown, direction: 1, label: 'down' }].map(({ Icon, direction, label: directionLabel }) => (
      <button key={direction} type="button" title={`Move ${directionLabel}`} aria-label={`Move ${label} ${directionLabel}`}
        disabled={disabled || index + direction < 0 || index + direction >= length}
        className={compact ? `${iconButton} sm:size-8 sm:rounded-lg` : iconButton}
        onClick={() => reorder.move(index, index + direction)}><Icon aria-hidden="true" className="size-4" /></button>
    ))}
  </div>;
}
