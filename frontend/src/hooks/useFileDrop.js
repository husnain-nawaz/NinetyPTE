import { useRef, useState } from 'react';

const hasFiles = (event) => Array.from(event.dataTransfer.types).includes('Files');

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
