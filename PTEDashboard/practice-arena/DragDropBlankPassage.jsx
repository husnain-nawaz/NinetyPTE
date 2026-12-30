import { Fragment, useId, useRef, useState } from 'react';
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

export default function DragDropBlankPassage({ question, promptDocument, selections, onChange, showAnswer, passageClass, stableOrder = false, examLayout = false }) {
  const { text, answers, choices } = question;
  const passageId = useId();
  const helpId = useId();
  const exerciseRef = useRef(null);
  const pointer = useRef(null);
  const ignoreClick = useRef(false);
  const [wordBank] = useState(() => stableOrder ? choices : shuffleChoices(choices));
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [drag, setDrag] = useState(null);

  const ids = passageBlankIds(text);
  const slots = new Map(ids.map((id, index) => [id, index]));
  const longestWord = choices.reduce((length, word) => Math.max(length, word.length), 0);
  const blankWidth = `clamp(7rem, calc(${longestWord}ch + 3.5rem), 16rem)`;
  const formattedPassage = promptDocument && countFormattedBlankMarkers(promptDocument) === ids.length ? promptDocument : null;
  const used = new Map();
  for (const word of Object.values(selections)) used.set(word, (used.get(word) || 0) + 1);
  const availableWords = wordBank.flatMap((word, index) => {
    if (!used.get(word)) return [{ word, index }];
    used.set(word, used.get(word) - 1);
    return [];
  });

  const placeWord = ({ word, from }, to) => {
    onChange((previous) => transferWord(previous, wordBank, { word, from }, to));
  };

  const dropTarget = (event) => {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-blank-drop]');
    return target && exerciseRef.current?.contains(target) ? target.dataset.blankDrop : null;
  };

  const startDrag = (event, word, from = null, choiceIndex = null) => {
    ignoreClick.current = false;
    if (!word || !event.isPrimary || event.button !== 0 || pointer.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { word, from, choiceIndex, id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  };

  const moveDrag = (event) => {
    const current = pointer.current;
    if (current?.id !== event.pointerId) return;
    if (!current.active) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5) return;
      current.active = true;
      setSelectedChoice(null);
    }
    setDrag({ word: current.word, from: current.from, choiceIndex: current.choiceIndex, x: event.clientX, y: event.clientY, target: dropTarget(event) });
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

  const dragHandlers = (word, from, choiceIndex) => ({
    onPointerDown: (event) => startDrag(event, word, from, choiceIndex),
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
    const showCorrection = showAnswer && !isCorrect;
    const correctionId = `${passageId}-answer-${slot}`;
    const surface = showAnswer
      ? isCorrect ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
        : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200'
      : examLayout ? 'border-slate-400 bg-white text-slate-900 dark:border-zinc-400 dark:bg-[#3a3a3a] dark:text-white'
        : 'border-slate-300 bg-slate-100 text-teal-900 hover:border-teal-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-teal-100';

    return (
      <Fragment key={index}>
        <button type="button" aria-label={label} aria-describedby={showCorrection ? correctionId : undefined} data-blank-drop={slot}
          {...dragHandlers(word, slot)} onClick={(event) => activateBlank(event, slot, word)}
          className={`relative mx-1 inline-flex w-[var(--blank-width)] max-w-full items-center justify-center border align-middle ${examLayout
            ? 'h-7 px-3 text-xs font-medium' : 'h-9 rounded-lg px-7 text-sm font-semibold'} ${surface} ${word ? 'touch-none cursor-grab select-none active:cursor-grabbing' : 'cursor-pointer'} ${drag?.target === String(slot) ? 'ring-2 ring-teal-500' : ''} focus-visible:outline-2 focus-visible:outline-teal-600`}>
          {showAnswer && (isCorrect
            ? <Check aria-hidden="true" className="absolute left-2 top-1/2 size-4 -translate-y-1/2" />
            : <X aria-hidden="true" className="absolute left-2 top-1/2 size-4 -translate-y-1/2" />)}
          <span className={`min-w-0 truncate ${drag?.from === slot ? 'opacity-0' : ''}`} title={word}>{word}</span>
        </button>
        {showCorrection && <span id={correctionId} className="mr-1 inline-block max-w-full border-b border-emerald-500 px-1 align-middle text-sm font-semibold leading-normal wrap-anywhere text-emerald-700 dark:text-emerald-300">
          <span className="sr-only">Correct answer: </span>{answers[slot]}
        </span>}
      </Fragment>
    );
  });

  return (
    <div ref={exerciseRef} className="min-w-0 space-y-4" style={{ '--blank-width': blankWidth }}>
      {examLayout ? <QuestionPassage text={text} document={formattedPassage} renderText={renderText}
        className="text-xs sm:text-[14px] leading-[2.4] text-slate-700 dark:text-zinc-200" /> : (
        <ResizableWritingBox className={passageClass} fieldId={passageId} label="question passage" minHeight={125} initialMaxHeight={560}>
        <div id={passageId} role="region" aria-label="Question passage" aria-describedby={helpId} tabIndex={0}
          className="min-h-0 flex-auto overflow-auto px-4 py-3 focus:outline-hidden sm:px-5">
          <QuestionPassage text={text} document={formattedPassage} renderText={renderText} className="text-base leading-[2.6] sm:text-lg" />
        </div>
        </ResizableWritingBox>
      )}
      <p id={helpId} className="sr-only">Drag a word into a blank or select a word and then a blank. Return a placed word by selecting its blank again or dragging it back to the word bank.</p>
      <div role="group" aria-label="Word bank" aria-describedby={helpId} data-blank-drop="bank"
        className={`${examLayout ? 'max-w-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 shadow-xs bg-[#424242] dark:bg-white'
          : 'flex min-h-16 flex-wrap content-center items-center gap-2.5 rounded-xl border border-teal-200 bg-white px-4 py-3 dark:border-teal-800 dark:bg-zinc-900'} ${drag?.target === 'bank' ? 'ring-2 ring-teal-500' : ''}`}>
        {availableWords.map(({ word, index }) => (
          <button key={index} type="button" aria-pressed={selectedChoice === index}
            {...dragHandlers(word, null, index)} onClick={(event) => {
              if (event.detail && ignoreClick.current) return;
              setSelectedChoice((current) => current === index ? null : index);
            }}
            className={`${examLayout ? 'min-w-0 break-words px-3 py-1.5 text-xs font-medium text-center shadow-2xs bg-white text-slate-800 hover:bg-slate-100 dark:bg-[#424242] dark:text-white dark:hover:bg-[#525252]'
              : `${wordClass} border-teal-500/70 bg-teal-50/60 text-teal-800 hover:border-teal-700 dark:border-teal-600 dark:bg-teal-950 dark:text-teal-100`} touch-none cursor-grab select-none aria-pressed:bg-teal-700 aria-pressed:text-white active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-teal-600 ${drag?.choiceIndex === index ? 'opacity-0' : ''}`}>
            {word}
          </button>
        ))}
      </div>
      {drag && createPortal(
        <span data-practice-word-drag-preview aria-hidden="true"
          className={`${wordClass} pointer-events-none fixed z-60 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-1/2 border-theme-primary-hover bg-theme-primary text-theme-on-primary shadow-lg wrap-anywhere`}
          style={{ left: drag.x, top: drag.y }}>
          {drag.word}
        </span>, document.body,
      )}
    </div>
  );
}
