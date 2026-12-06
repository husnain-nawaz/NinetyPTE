import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, GripVertical } from 'lucide-react';
import { getCorrectParagraphIds, getParagraphLabel } from '../../backend/modules/question-bank/reorderParagraphs.js';

export default function ReorderParagraphBoards({ attempt, onChangeTarget, showAnswer, darkMode }) {
  const boardRef = useRef(null);
  const dragId = useRef(null);
  const [draggedId, setDraggedId] = useState(null);
  const [placement, setPlacement] = useState(null);
  const [touchPoint, setTouchPoint] = useState(null);
  const { source, targetIds } = attempt;
  const cards = new Map(source.map((card, index) => [card.id, { ...card, label: getParagraphLabel(index) }]));

  const dropPosition = (element, y) => {
    const panel = element?.closest('[data-reorder-panel]');
    if (!panel || !boardRef.current?.contains(panel)) return null;
    const panelName = panel.dataset.reorderPanel;
    if (panelName === 'source') return { panel: panelName };
    const row = element.closest('[data-reorder-card]');
    if (!row) {
      const nextRow = [...panel.querySelectorAll('[data-reorder-card]')].find((card) => card.getBoundingClientRect().top > y);
      return { panel: panelName, id: nextRow?.dataset.reorderCard, after: false };
    }
    const rect = row.getBoundingClientRect();
    return {
      panel: panelName,
      id: row.dataset.reorderCard,
      after: y >= rect.top + rect.height / 2,
    };
  };

  useEffect(() => {
    if (!touchPoint) return;
    const edge = 64;
    const speed = touchPoint.y < edge ? -12 : touchPoint.y > window.innerHeight - edge ? 12 : 0;
    if (!speed) return;
    const timer = window.setInterval(() => {
      window.scrollBy(0, speed);
      setPlacement(dropPosition(document.elementFromPoint(touchPoint.x, touchPoint.y), touchPoint.y));
    }, 20);
    return () => window.clearInterval(timer);
  }, [touchPoint]);

  const moveCard = (id, to) => {
    if (showAnswer || !cards.has(id) || !to || to.id === id) return;
    const next = targetIds.filter((item) => item !== id);
    if (to.panel === 'target') {
      const index = next.indexOf(to.id);
      next.splice(index < 0 ? next.length : index + Number(to.after), 0, id);
    }
    onChangeTarget(next);
  };

  const startDrag = (id) => {
    dragId.current = id;
    setDraggedId(id);
  };

  const finishDrag = (to) => {
    moveCard(dragId.current, to);
    dragId.current = null;
    setDraggedId(null);
    setPlacement(null);
    setTouchPoint(null);
  };

  const actionClass = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-teal-700 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:cursor-default disabled:opacity-30 dark:text-teal-300 dark:hover:bg-zinc-700';

  const renderPanel = (panel, ids) => {
    const isTarget = panel === 'target';
    const title = isTarget ? 'Target' : 'Source';
    const highlighted = isTarget && placement?.panel === panel;
    return (
      <section aria-label={title} data-reorder-panel={panel}
        onDragOver={(event) => {
          if (!dragId.current) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setPlacement(dropPosition(event.target, event.clientY));
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setPlacement(null);
        }}
        onDrop={(event) => {
          if (!dragId.current) return;
          event.preventDefault();
          finishDrag(dropPosition(event.target, event.clientY));
        }}
        className={`min-w-0 overflow-hidden rounded-2xl border ${darkMode ? 'border-zinc-600 bg-zinc-900' : 'border-teal-200 bg-slate-50/70'}`}>
        <h3 className={`border-b px-4 py-2.5 text-sm font-bold ${darkMode ? 'border-zinc-600 bg-teal-950 text-teal-100' : 'border-teal-200 bg-teal-50 text-teal-900'}`}>{title}</h3>
        <div className={`min-h-28 space-y-2.5 p-3 sm:min-h-40 ${placement?.panel === panel ? 'bg-teal-100/50 dark:bg-teal-950/40' : ''}`}>
          {ids.length === 0 && <p className="px-2 py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
            {isTarget ? 'Drop paragraphs here' : 'All paragraphs are in Target'}
          </p>}
          {ids.map((id, index) => {
            const card = cards.get(id);
            const dropHere = highlighted && placement?.id === id && draggedId !== id;
            return (
              <div key={id} data-reorder-card={id} draggable={!showAnswer}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', card.label);
                  startDrag(id);
                }}
                onDragEnd={() => finishDrag(null)}
                className={`relative flex items-start gap-2 rounded-xl border p-2.5 ${darkMode ? 'border-zinc-600 bg-zinc-800 text-zinc-100' : 'border-slate-200 bg-white text-slate-800'} ${showAnswer ? '' : 'cursor-grab active:cursor-grabbing'} ${draggedId === id ? 'opacity-45' : ''}`}>
                {dropHere && <span aria-hidden="true" className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-teal-600 ${placement.after ? '-bottom-1.5' : '-top-1.5'}`} />}
                <div className="flex shrink-0 flex-col items-center gap-1.5">
                  <span className="grid size-7 place-items-center rounded-md bg-teal-100 text-xs font-bold text-teal-900 dark:bg-teal-900 dark:text-teal-100">{card.label}</span>
                  {!showAnswer && <span aria-hidden="true" className="touch-none select-none rounded p-1 text-slate-400"
                    onPointerDown={(event) => {
                      if (event.pointerType === 'mouse') return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      startDrag(id);
                      setTouchPoint({ x: event.clientX, y: event.clientY });
                    }}
                    onPointerMove={(event) => {
                      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                      setTouchPoint({ x: event.clientX, y: event.clientY });
                      setPlacement(dropPosition(document.elementFromPoint(event.clientX, event.clientY), event.clientY));
                    }}
                    onPointerUp={(event) => {
                      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                      finishDrag(dropPosition(document.elementFromPoint(event.clientX, event.clientY), event.clientY));
                    }}
                    onPointerCancel={() => finishDrag(null)}>
                    <GripVertical className="size-4" />
                  </span>}
                </div>
                <p className="min-w-0 flex-1 whitespace-pre-wrap py-1 text-sm leading-relaxed wrap-break-word">{card.text}</p>
                {!showAnswer && <div className="flex shrink-0 flex-col">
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
    <div ref={boardRef} className="grid gap-4 sm:grid-cols-2">
      {renderPanel('source', showAnswer ? [] : source.map(({ id }) => id).filter((id) => !targetIds.includes(id)))}
      {renderPanel('target', showAnswer ? getCorrectParagraphIds(source) : targetIds)}
      {touchPoint && draggedId && <span aria-hidden="true" className="pointer-events-none fixed z-50 grid size-9 place-items-center rounded-lg bg-teal-700 text-sm font-bold text-white shadow-lg"
        style={{ left: touchPoint.x + 8, top: touchPoint.y - 40 }}>{cards.get(draggedId).label}</span>}
    </div>
  );
}
