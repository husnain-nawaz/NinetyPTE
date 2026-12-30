import { Check, Info, X } from 'lucide-react';
import { countFormattedBlankMarkers, passageBlankIds } from '../../backend/modules/question-bank/dropdownBlanks.js';
import { PRACTICE_INPUT_PROPS } from '../../frontend/src/utils/writingAssistance.js';
import QuestionPassage from '../shared/QuestionPassage';

function normalizeBlankWord(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

/**
 * Renders Listening Fill in the Blanks with inline underline text inputs inside the passage.
 */
export default function TypedBlankPassage({ question, promptDocument, selections, onChange, showAnswer, darkMode, allowWritingAssistance = false, examLayout = false }) {
  const { text, answers = [] } = question;
  const ids = passageBlankIds(text);
  const slotById = new Map(ids.map((id, index) => [id, index]));
  const formattedPassage = promptDocument && countFormattedBlankMarkers(promptDocument) === ids.length
    ? promptDocument
    : null;

  const renderText = (value) => value.split(/(\[\[[1-9]\d*\]\])/g).map((part, partIndex) => {
    if (partIndex % 2 === 0) return part;
    const id = part.slice(2, -2);
    const slotIdx = slotById.get(id) ?? 0;
    const expected = answers[slotIdx] || '';
    const typedValue = selections[slotIdx] || '';
    const isCorrect = normalizeBlankWord(typedValue) === normalizeBlankWord(expected);
    const needsCorrection = showAnswer && !isCorrect;
    const status = isCorrect ? 'correct' : typedValue.trim() ? 'incorrect' : 'unanswered';
    const colors = examLayout ? 'border-slate-300 bg-white text-slate-900 dark:border-zinc-400 dark:bg-[#3a3a3a] dark:text-zinc-100' : !showAnswer
      ? darkMode
        ? 'border-zinc-500 text-zinc-100 focus:border-teal-400'
        : 'border-slate-500 text-slate-800 focus:border-[#1db3a8]'
      : isCorrect
        ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
        : 'border-rose-500 text-rose-600 dark:text-rose-400';

    return (
      <span key={partIndex} className="mx-1.5 inline-flex max-w-full flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="relative inline-block max-w-full">
          <input
            {...(allowWritingAssistance ? {} : PRACTICE_INPUT_PROPS)}
            type="text"
            value={typedValue}
            readOnly={showAnswer}
            aria-label={`Blank ${slotIdx + 1}${showAnswer ? `, ${status}` : ''}`}
            onChange={(event) => {
              const nextValue = event.target.value;
              onChange((prev) => ({ ...prev, [slotIdx]: nextValue }));
            }}
            className={`max-w-full rounded-none font-medium focus:outline-none ${examLayout
              ? 'w-32 h-7 px-2.5 border text-xs focus:border-[#00738e]'
              : `w-40 border-0 border-b bg-transparent py-1 text-center text-base focus-visible:border-b-2 sm:w-44 ${showAnswer ? 'px-7' : 'px-2'}`} ${colors}`}
          />
          {showAnswer && (
            <span aria-hidden="true" className={`pointer-events-none absolute left-1.5 top-1/2 grid -translate-y-1/2 ${
              isCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
            }`}>
              {isCorrect ? <Check className="size-4" /> : <X className="size-4" />}
            </span>
          )}
        </span>
        {needsCorrection && expected && (
          <span className="inline-flex max-w-full items-center gap-1 text-base text-emerald-700 dark:text-emerald-300">
            <span className="min-w-0 border-b border-emerald-500 px-1.5 py-1 font-semibold wrap-anywhere">
              <span className="sr-only">Correct answer: </span>{expected}
            </span>
            <Info aria-hidden="true" className="size-4 shrink-0" />
          </span>
        )}
      </span>
    );
  });

  return (
    <QuestionPassage
      text={text}
      document={formattedPassage}
      renderText={renderText}
      className={examLayout ? 'text-xs sm:text-[14px] leading-[2.4] text-slate-700 dark:text-zinc-200' : 'text-base leading-[2.8] sm:text-lg'}
    />
  );
}
