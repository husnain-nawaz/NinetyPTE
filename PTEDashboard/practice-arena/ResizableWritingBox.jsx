import { useEffect, useRef, useState } from 'react';
import { Menu } from 'lucide-react';

const MAX_HEIGHT = 960;
const KEYBOARD_STEP = 24;

export default function ResizableWritingBox({
  children,
  className,
  fieldId,
  label,
  minHeight,
  initialMaxHeight,
  disabled,
}) {
  const boxRef = useRef(null);
  const dragRef = useRef(null);
  const [height, setHeight] = useState();
  const [measuredHeight, setMeasuredHeight] = useState(minHeight);

  useEffect(() => {
    const box = boxRef.current;
    const observer = new ResizeObserver(() => setMeasuredHeight(box.offsetHeight));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const resize = (nextHeight) => {
    setHeight(Math.min(MAX_HEIGHT, Math.max(minHeight, nextHeight)));
  };

  const startDrag = (event) => {
    if (event.button !== 0 || dragRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, y: event.clientY, height: boxRef.current.offsetHeight };
  };

  const handleDrag = (event) => {
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) resize(drag.height + event.clientY - drag.y);
  };

  const endDrag = (event) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const handleKeyDown = (event) => {
    const currentHeight = boxRef.current.offsetHeight;
    const keyHeights = {
      ArrowDown: currentHeight + KEYBOARD_STEP,
      ArrowUp: currentHeight - KEYBOARD_STEP,
      Home: minHeight,
      End: MAX_HEIGHT,
    };
    if (!Object.hasOwn(keyHeights, event.key)) return;
    event.preventDefault();
    resize(keyHeights[event.key]);
  };

  return (
    <div className="relative min-w-0">
      <div
        ref={boxRef}
        className={`relative flex min-w-0 flex-col overflow-hidden ${className}`}
        style={{ height, minHeight, maxHeight: height == null ? initialMaxHeight : MAX_HEIGHT }}
      >
        {children}
      </div>
      {!disabled && (
        <div
          role="separator"
          tabIndex={0}
          aria-label={`Resize ${label}`}
          aria-controls={fieldId}
          aria-orientation="horizontal"
          aria-valuemin={minHeight}
          aria-valuemax={MAX_HEIGHT}
          aria-valuenow={measuredHeight}
          title={`Drag to resize ${label} or use the Up and Down arrow keys`}
          onPointerDown={startDrag}
          onPointerMove={handleDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={handleKeyDown}
          className="absolute bottom-0 left-1/2 z-10 flex h-6 w-8 -translate-x-1/2 translate-y-1/2 touch-none cursor-row-resize select-none items-center justify-center rounded-md text-slate-500 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-slate-400 dark:hover:text-teal-300"
        >
          <Menu aria-hidden="true" className="h-4 w-5 rounded-sm bg-white px-0.5 dark:bg-zinc-900" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
