import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';

const hasFiles = (event) => event.dataTransfer.types.includes('Files');

export function useFileDrop(onFiles, disabled = false) {
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const handlers = onFiles ? {
    onDragEnterCapture(event) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOverCapture(event) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    },
    onDragLeaveCapture(event) {
      if (!hasFiles(event)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setDragging(false);
    },
    onDropCapture(event) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer.files);
      if (!disabled && files.length) onFiles(files);
    },
  } : {};
  return { dragging: dragging && !disabled, handlers };
}

export function FileDropOverlay({ label }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-1 z-30 grid place-items-center rounded-xl border-2 border-dashed border-teal-500 bg-teal-50/90 text-teal-900 dark:border-teal-400 dark:bg-teal-950/95 dark:text-teal-100">
      <div className="flex items-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-bold shadow-lg dark:bg-zinc-900">
        <Upload className="size-5" />
        {label}
      </div>
    </div>
  );
}
