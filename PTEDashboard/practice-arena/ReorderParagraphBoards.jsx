import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './reorderParagraphBoards.css';
import { getParagraphLabel } from '../../backend/modules/question-bank/reorderParagraphs.js';

export default function ReorderParagraphBoards({ attempt, onChangeTarget, showAnswer, disabled, darkMode, surfaceClass, textClass }) {
  const boardRef = useRef(null);
  const pointer = useRef(null);
  const previewRef = useRef(null);
  const previousPositions = useRef(null);
  const keyboardFocus = useRef(null);
  const keyboardInstructionsId = useId();
  const [draggedId, setDraggedId] = useState(null);
  const [placement, setPlacement] = useState(null);
  const canMove = !showAnswer && !disabled;
  const { source, targetIds } = attempt;
  const cards = new Map(source.map((card, index) => [card.id, { ...card, label: getParagraphLabel(index) }]));

  useLayoutEffect(() => {
    if (keyboardFocus.current !== null) {
      const id = CSS.escape(keyboardFocus.current);
      keyboardFocus.current = null;
      boardRef.current.querySelector(`[data-reorder-card="${id}"]`)?.focus();
    }
    const positions = previousPositions.current;
    previousPositions.current = null;
    if (!positions || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const row of boardRef.current.querySelectorAll('[data-reorder-card]')) {
      const before = positions.get(row.dataset.reorderCard);
      if (!before) continue;
      const after = row.getBoundingClientRect();
      const x = before.left - after.left;
      const y = before.top - after.top;
      if (x || y) row.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
        { duration: 160, easing: 'ease-out' });
    }
  }, [targetIds]);

  const dropPosition = (element, y) => {
    const panel = element?.closest('[data-reorder-panel]');
    if (!panel || !boardRef.current?.contains(panel)) return null;
    const panelName = panel.dataset.reorderPanel;
    if (panelName === 'source') return { panel: panelName };
    const gap = element.closest('[data-drop-gap]');
    if (gap) return { panel: panelName, id: gap.dataset.anchor || undefined, after: gap.dataset.after === 'true' };
    const row = element.closest('[data-reorder-card]');
    if (!row) {
      const nextRow = [...panel.querySelectorAll('[data-reorder-card]')].find((card) => card.dataset.reorderCard !== pointer.current?.id && card.getBoundingClientRect().top > y);
      return { panel: panelName, id: nextRow?.dataset.reorderCard, after: false };
    }
    const rect = row.getBoundingClientRect();
    return {
      panel: panelName,
      id: row.dataset.reorderCard,
      after: y >= rect.top + rect.height / 2,
    };
  };

  const moveCard = (id, to) => {
    if (!canMove || !cards.has(id) || !to || to.id === id) return;
    const next = targetIds.filter((item) => item !== id);
    if (to.panel === 'target') {
      const index = next.indexOf(to.id);
      next.splice(index < 0 ? next.length : index + Number(to.after), 0, id);
    }
    onChangeTarget(next);
  };

  const moveWithKeyboard = (event, id, ids, index, isTarget) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { key } = event;
    let destination;
    if (key === (isTarget ? 'ArrowLeft' : 'ArrowRight')) {
      destination = { panel: isTarget ? 'source' : 'target' };
    } else if (isTarget && (key === 'ArrowUp' || key === 'ArrowDown')) {
      const after = key === 'ArrowDown';
      const anchor = ids[index + (after ? 1 : -1)];
      if (anchor !== undefined) destination = { panel: 'target', id: anchor, after };
    } else {
      return;
    }
    event.preventDefault();
    if (destination) {
      keyboardFocus.current = id;
      moveCard(id, destination);
    }
  };

  useEffect(() => {
    if (!draggedId || showAnswer) return;
    let frame;
    let lastTime = performance.now();
    let previousSpot;
    const track = (now) => {
      const drag = pointer.current;
      if (!drag) return;
      const { x, y, offsetX, offsetY } = drag;
      const preview = previewRef.current;
      if (preview) preview.style.transform = `translate3d(${x - offsetX}px, ${y - offsetY}px, 0)`;
      const edge = 60;
      const speed = Math.min(1, Math.max(0, (y - window.innerHeight + edge) / edge))
        - Math.min(1, Math.max(0, (edge - y) / edge));
      if (speed) window.scrollBy(0, speed * Math.min(32, now - lastTime) * 0.8);
      lastTime = now;
      const spot = dropPosition(document.elementFromPoint(x, y), y);
      if (spot?.id !== previousSpot?.id || spot?.panel !== previousSpot?.panel || spot?.after !== previousSpot?.after) {
        previousSpot = spot;
        setPlacement(spot);
      }
      frame = requestAnimationFrame(track);
    };
    frame = requestAnimationFrame(track);
    return () => cancelAnimationFrame(frame);
  }, [draggedId, showAnswer]);

  const startDrag = (event, id) => {
    if (!canMove || !event.isPrimary || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      startX: event.clientX, startY: event.clientY, offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top, panelHeight: event.currentTarget.closest('[data-reorder-panel]').offsetHeight, width: rect.width, height: rect.height, active: false };
  };

  const trackPointer = (event) => {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 4) {
      drag.active = true;
      setDraggedId(drag.id);
    }
  };

  const finishDrag = (event, commit) => {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    pointer.current = null;
    if (drag.active && commit) {
      const spot = dropPosition(document.elementFromPoint(event.clientX, event.clientY), event.clientY);
      if (spot && spot.id !== drag.id) {
        previousPositions.current = new Map(Array.from(boardRef.current.querySelectorAll('[data-reorder-card]'),
          (row) => [row.dataset.reorderCard, row.getBoundingClientRect()]));
        if (previewRef.current) previousPositions.current.set(drag.id, previewRef.current.getBoundingClientRect());
        moveCard(drag.id, spot);
      }
    }
    setDraggedId(null);
    setPlacement(null);
  };

  const cardClass = `flex rounded-xl border ${darkMode ? 'border-zinc-600 bg-zinc-800' : 'border-slate-200 bg-white'}`;
  const labelClass = 'grid w-9 shrink-0 place-items-center rounded-l-xl bg-practice-accent font-bold text-white';
  const paragraphClass = 'min-w-0 flex-1 self-center whitespace-pre-wrap wrap-break-word px-3 py-3';

  const renderPanel = (panel, ids) => {
    const isTarget = panel === 'target';
    const title = isTarget ? 'Target' : 'Source';
    const showGap = isTarget && placement?.panel === panel && draggedId && pointer.current;
    const anchorIndex = ids.indexOf(placement?.id);
    const gapOrder = anchorIndex < 0 ? ids.length * 2 : anchorIndex * 2 + (placement?.after ? 1 : -1);
    return (
      <section aria-label={title} data-reorder-panel={panel}
        style={draggedId ? { minHeight: pointer.current?.panelHeight } : undefined}
        className={`ro-panel min-w-0 overflow-hidden ${surfaceClass}`}>
        <h3 className="bg-practice-accent px-4 py-3 text-center font-semibold text-slate-950">{title}</h3>
        <div className="relative flex min-h-28 flex-col gap-2.5 p-3 sm:min-h-40">
          {showGap && <div aria-hidden="true" data-drop-gap="" data-anchor={placement.id} data-after={String(Boolean(placement.after))}
            style={{ order: gapOrder, height: pointer.current.height }} />}
          {ids.length === 0 && <p className="sr-only">
            {isTarget ? 'Drop paragraphs here' : 'All paragraphs are in Target'}
          </p>}
          {ids.map((id, index) => {
            const card = cards.get(id);
            return (
              <div key={id} data-reorder-card={id} style={{ order: index * 2 }}
                tabIndex={canMove ? 0 : undefined}
                aria-describedby={canMove ? keyboardInstructionsId : undefined}
                onKeyDown={canMove ? (event) => moveWithKeyboard(event, id, ids, index, isTarget) : undefined}
                onPointerDown={(event) => startDrag(event, id)}
                onPointerMove={trackPointer}
                onPointerUp={(event) => finishDrag(event, true)}
                onPointerCancel={(event) => finishDrag(event, false)}
                onLostPointerCapture={(event) => finishDrag(event, false)}
                className={`relative touch-none select-none ${cardClass} ${canMove ? 'cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-300' : ''} ${draggedId === id ? 'ro-lifted' : ''}`}>
                <div className={labelClass}>
                  <span>{card.label}</span>
                </div>
                <p className={paragraphClass}>{card.text}</p>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div ref={boardRef} className={`ro-boards ${textClass}`}>
      {canMove && <p id={keyboardInstructionsId} className="sr-only">
        Use the right and left arrow keys to move a focused paragraph between Source and Target. Use the up and down arrow keys to reorder it in Target.
      </p>}
      {renderPanel('source', source.map(({ id }) => id).filter((id) => !targetIds.includes(id)))}
      <div className="ro-direction" aria-hidden="true"><i /><i /><i /></div>
      {renderPanel('target', targetIds)}
      {draggedId && pointer.current && createPortal(
        <div aria-hidden="true" ref={previewRef} className={`ro-drag-preview shadow-lg ${cardClass} ${textClass}`}
          style={{ width: pointer.current.width, minHeight: pointer.current.height,
            transform: `translate3d(${pointer.current.x - pointer.current.offsetX}px, ${pointer.current.y - pointer.current.offsetY}px, 0)` }}>
          <span className={labelClass}>{cards.get(draggedId).label}</span><p className={paragraphClass}>{cards.get(draggedId).text}</p>
        </div>, document.body)}

    </div>
  );
}
