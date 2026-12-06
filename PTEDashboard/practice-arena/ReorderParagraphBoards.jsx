import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './reorderParagraphBoards.css';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { getCorrectParagraphIds, getParagraphLabel } from '../../backend/modules/question-bank/reorderParagraphs.js';

export default function ReorderParagraphBoards({ attempt, onChangeTarget, showAnswer, darkMode, surfaceClass, textClass }) {
  const boardRef = useRef(null);
  const pointer = useRef(null);
  const previewRef = useRef(null);
  const previousPositions = useRef(null);
  const [draggedId, setDraggedId] = useState(null);
  const [placement, setPlacement] = useState(null);
  const { source, targetIds } = attempt;
  const cards = new Map(source.map((card, index) => [card.id, { ...card, label: getParagraphLabel(index) }]));

  useLayoutEffect(() => {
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
    if (showAnswer || !cards.has(id) || !to || to.id === id) return;
    const next = targetIds.filter((item) => item !== id);
    if (to.panel === 'target') {
      const index = next.indexOf(to.id);
      next.splice(index < 0 ? next.length : index + Number(to.after), 0, id);
    }
    onChangeTarget(next);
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
    if (showAnswer || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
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

  const actionClass = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-teal-700 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:cursor-default disabled:opacity-30 dark:text-teal-300 dark:hover:bg-zinc-700';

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
                onPointerDown={(event) => startDrag(event, id)}
                onPointerMove={trackPointer}
                onPointerUp={(event) => finishDrag(event, true)}
                onPointerCancel={(event) => finishDrag(event, false)}
                onLostPointerCapture={(event) => finishDrag(event, false)}
                className={`relative touch-none select-none ${cardClass} ${showAnswer ? '' : 'cursor-grab active:cursor-grabbing'} ${draggedId === id ? 'ro-lifted' : ''}`}>
                <div className={labelClass}>
                  <span>{card.label}</span>
                </div>
                <p className={paragraphClass}>{card.text}</p>
                {!showAnswer && <div className={`ro-card-actions ${darkMode ? 'bg-zinc-800' : 'bg-white'}`}>
                  <button type="button" className={actionClass} aria-label={`Move paragraph ${card.label} to ${isTarget ? 'Source' : 'Target'}`}
                    onClick={() => moveCard(id, { panel: isTarget ? 'source' : 'target' })}>
                    {isTarget ? <ArrowLeft className="size-4" /> : <ArrowRight className="size-4" />}
                  </button>
                  {isTarget && <>
                    <button type="button" className={actionClass} disabled={index === 0} aria-label={`Move paragraph ${card.label} up`}
                      onClick={() => moveCard(id, { panel, id: ids[index - 1], after: false })}><ArrowUp className="size-4" /></button>
                    <button type="button" className={actionClass} disabled={index === ids.length - 1} aria-label={`Move paragraph ${card.label} down`}
                      onClick={() => moveCard(id, { panel, id: ids[index + 1], after: true })}><ArrowDown className="size-4" /></button>
                  </>}
                </div>}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div ref={boardRef} className={`ro-boards ${textClass}`}>
      {renderPanel('source', showAnswer ? [] : source.map(({ id }) => id).filter((id) => !targetIds.includes(id)))}
      <div className="ro-direction" aria-hidden="true"><i /><i /><i /></div>
      {renderPanel('target', showAnswer ? getCorrectParagraphIds(source) : targetIds)}
      {draggedId && pointer.current && createPortal(
        <div aria-hidden="true" ref={previewRef} className={`ro-drag-preview shadow-lg ${cardClass} ${textClass}`}
          style={{ width: pointer.current.width, minHeight: pointer.current.height,
            transform: `translate3d(${pointer.current.x - pointer.current.offsetX}px, ${pointer.current.y - pointer.current.offsetY}px, 0)` }}>
          <span className={labelClass}>{cards.get(draggedId).label}</span><p className={paragraphClass}>{cards.get(draggedId).text}</p>
        </div>, document.body)}

    </div>
  );
}
