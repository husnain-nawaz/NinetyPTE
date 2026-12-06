import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { countFormattedBlankMarkers, passageBlankIds } from '../../backend/modules/question-bank/dropdownBlanks.js';
import QuestionPassage from '../shared/QuestionPassage';
import ResizableWritingBox from './ResizableWritingBox';

const wordClass = 'rounded-lg border px-3 py-1.5 text-sm font-semibold';

function shuffleChoices(choices) {
  const shuffled = [...choices];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function transferWord(previous, wordBank, { word, from }, to) {
  if (from === to) return previous;
  if (from != null && previous[from] !== word) return previous;
  if (from == null) {
    const supplied = wordBank.filter((value) => value === word).length;
    const placed = Object.values(previous).filter((value) => value === word).length;
    if (placed >= supplied) return previous;
  }

  const next = { ...previous };
  if (from != null) {
    if (to != null && previous[to]) next[from] = previous[to];
    else delete next[from];
  }
  if (to != null) next[to] = word;
  return next;
}

export default function DragDropBlankPassage({ question, promptDocument, selections, onChange, showAnswer, passageClass }) {
  const { text, answers, choices } = question;
  const passageId = useId();
  const helpId = useId();
  const exerciseRef = useRef(null);
  const pointer = useRef(null);
  const ignoreClick = useRef(false);
  const [wordBank] = useState(() => shuffleChoices(choices));
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [drag, setDrag] = useState(null);

  const ids = passageBlankIds(text);
  const slots = new Map(ids.map((id, index) => [id, index]));
  const formattedPassage = promptDocument && countFormattedBlankMarkers(promptDocument) === ids.length ? promptDocument : null;
  const used = new Map();
  for (const word of Object.values(selections)) used.set(word, (used.get(word) || 0) + 1);
  const availableWords = wordBank.flatMap((word, index) => {
    if (!used.get(word)) return [{ word, index }];
    used.set(word, used.get(word) - 1);
    return [];
  });

  const placeWord = ({ word, from }, to) => {
    if (!showAnswer) onChange((previous) => transferWord(previous, wordBank, { word, from }, to));
  };

  const dropTarget = (event) => {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-blank-drop]');
    return target && exerciseRef.current?.contains(target) ? target.dataset.blankDrop : null;
  };

  const startDrag = (event, word, from = null) => {
    ignoreClick.current = false;
    if (showAnswer || !word || !event.isPrimary || event.button !== 0 || pointer.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { word, from, id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  };

  const moveDrag = (event) => {
    const current = pointer.current;
    if (current?.id !== event.pointerId) return;
    if (!current.active) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5) return;
      current.active = true;
      setSelectedChoice(null);
    }
    setDrag({ word: current.word, x: event.clientX, y: event.clientY, target: dropTarget(event) });
  };

  const endDrag = (event, commit) => {
    const current = pointer.current;
    if (current?.id !== event.pointerId) return;
    pointer.current = null;
    if (!current.active) return;
    ignoreClick.current = true;
    setDrag(null);
    const to = commit ? dropTarget(event) : null;
    if (to !== null) placeWord(current, to === 'bank' ? null : Number(to));
  };

  const dragHandlers = (word, from) => ({
    onPointerDown: (event) => startDrag(event, word, from),
    onPointerMove: moveDrag,
    onPointerUp: (event) => endDrag(event, true),
    onPointerCancel: (event) => endDrag(event, false),
    onLostPointerCapture: (event) => endDrag(event, false),
  });

  const activateBlank = (event, index, word) => {
    if (event.detail && ignoreClick.current) return;
    const choice = availableWords.find(({ index }) => index === selectedChoice);
    if (choice) placeWord({ word: choice.word, from: null }, index);
    else if (word) placeWord({ word, from: index }, null);
    setSelectedChoice(null);
  };

  const renderText = (value) => value.split(/(\[\[[1-9]\d*\]\])/g).map((part, index) => {
    if (index % 2 === 0) return part;
    const slot = slots.get(part.slice(2, -2));
    const word = selections[slot];
    const isCorrect = word === answers[slot];
    const status = isCorrect ? 'correct' : word ? 'incorrect' : 'unanswered';
    const label = `Blank ${slot + 1}${word ? `, ${word}` : ', empty'}${showAnswer ? `, ${status}` : ''}`;
    const surface = showAnswer
      ? isCorrect ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
        : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200'
      : 'border-slate-300 bg-slate-100 text-teal-900 hover:border-teal-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-teal-100';

    return (
      <span key={index} className="mx-1 inline-flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 align-baseline leading-normal">
        <button type="button" disabled={showAnswer} aria-label={label} data-blank-drop={slot}
          {...dragHandlers(word, slot)} onClick={(event) => activateBlank(event, slot, word)}
          className={`${wordClass} inline-flex min-h-8 min-w-28 max-w-full items-center justify-center gap-1.5 wrap-anywhere ${surface} ${word && !showAnswer ? 'touch-none cursor-grab select-none active:cursor-grabbing' : ''} ${drag?.target === String(slot) ? 'ring-2 ring-teal-500' : ''} focus-visible:outline-2 focus-visible:outline-teal-600`}>
          {showAnswer && (isCorrect ? <Check aria-hidden="true" className="size-4 shrink-0" /> : <X aria-hidden="true" className="size-4 shrink-0" />)}
          {word}
        </button>
        {showAnswer && !isCorrect && <span className="border-b border-emerald-500 px-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <span className="sr-only">Correct answer: </span>{answers[slot]}
        </span>}
      </span>
    );
  });

  return (
    <div ref={exerciseRef} className="min-w-0 space-y-4">
      <ResizableWritingBox className={passageClass} fieldId={passageId} label="question passage" minHeight={125} initialMaxHeight={560}>
        <div id={passageId} role="region" aria-label="Question passage" aria-describedby={helpId} tabIndex={0}
          className="min-h-0 flex-auto overflow-auto px-4 py-3 focus:outline-hidden sm:px-5">
          <QuestionPassage text={text} document={formattedPassage} renderText={renderText} className="text-base leading-[2.6] sm:text-lg" />
        </div>
      </ResizableWritingBox>
      <p id={helpId} className="sr-only">Drag a word into a blank or select a word and then a blank. Return a placed word by selecting its blank again or dragging it back to the word bank.</p>
      <div role="group" aria-label="Word bank" aria-describedby={helpId} data-blank-drop="bank"
        className={`flex min-h-16 flex-wrap content-center items-center gap-2.5 rounded-xl border border-teal-200 bg-white px-4 py-3 dark:border-teal-800 dark:bg-zinc-900 ${drag?.target === 'bank' ? 'ring-2 ring-teal-500' : ''}`}>
        {availableWords.map(({ word, index }) => (
          <button key={index} type="button" disabled={showAnswer} aria-pressed={selectedChoice === index}
            {...dragHandlers(word)} onClick={(event) => {
              if (event.detail && ignoreClick.current) return;
              setSelectedChoice((current) => current === index ? null : index);
            }}
            className={`${wordClass} border-teal-500/70 bg-teal-50/60 text-teal-800 aria-pressed:bg-teal-700 aria-pressed:text-white dark:border-teal-600 dark:bg-teal-950 dark:text-teal-100 ${showAnswer ? '' : 'touch-none cursor-grab select-none hover:border-teal-700 active:cursor-grabbing'} focus-visible:outline-2 focus-visible:outline-teal-600`}>
            {word}
          </button>
        ))}
      </div>
      {drag && !showAnswer && createPortal(
        <span aria-hidden="true" className={`${wordClass} pointer-events-none fixed z-60 border-teal-600 bg-teal-700 text-white shadow-lg`}
          style={{ left: drag.x + 10, top: drag.y + 10 }}>
          {drag.word}
        </span>, document.body,
      )}
    </div>
  );
}
