import { Check, ChevronDown, Info, X } from 'lucide-react';
import { countFormattedBlankMarkers, readDropdownQuestion } from '../../backend/modules/question-bank/dropdownBlanks.js';
import QuestionPassage from '../shared/QuestionPassage';

export default function DropdownBlankPassage({ question, selections, onChange, showAnswer, examLayout = false }) {
  const { text, blanks } = readDropdownQuestion(question.contentSnippet, question.modelAnswer);
  const byId = new Map(blanks.map((blank, index) => [blank.id, { ...blank, index }]));
  // If formatting splits a marker between text nodes, use the complete passage for tokenization.
  const document = text === question.contentSnippet && question.promptDocument &&
    countFormattedBlankMarkers(question.promptDocument) === blanks.length ? question.promptDocument : null;
  const renderText = value => value.split(/(\[\[[1-9]\d*\]\])/g).map((part, partIndex) => {
    if (partIndex % 2 === 0) return part;
    const blank = byId.get(part.slice(2, -2));
    const selected = selections[blank.id] || '';
    const isCorrect = selected === blank.answer;
    const needsCorrection = showAnswer && !isCorrect;
    const status = isCorrect ? 'Correct' : selected ? 'Incorrect' : 'Unanswered';
    const colors = examLayout ? 'border-slate-300 text-slate-800 dark:border-zinc-500 dark:text-zinc-100' : !showAnswer
      ? 'border-teal-400 text-teal-700 dark:text-teal-300'
      : isCorrect
        ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
        : 'border-rose-500 text-rose-700 dark:text-rose-300';

    return (
      <span key={partIndex} className="mx-1 inline-flex max-w-full flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={`relative inline-block max-w-full ${colors}`}>
          <select aria-label={`Blank ${blank.index + 1}${showAnswer ? `, ${status.toLowerCase()}` : ''}`}
            value={selected}
            onChange={event => {
              const choice = event.target.value;
              onChange(prev => ({ ...prev, [blank.id]: choice }));
            }}
            className={`reading-blank-select max-w-full cursor-pointer appearance-none border-inherit font-medium text-inherit focus-visible:outline-2 focus-visible:outline-teal-600 ${examLayout
              ? 'w-[145px] rounded-xs border bg-white py-1 pl-3 pr-8 text-xs dark:bg-[#3a3a3a]'
              : 'w-44 justify-center rounded-none border-0 border-b bg-transparent px-9 py-1.5 text-center text-base sm:w-48'}`}>
            <option value="" hidden>{examLayout ? 'Select...' : 'Select Answer'}</option>
            {blank.options.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2" />
          {showAnswer && (
            <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 grid -translate-y-1/2">
              {isCorrect ? <Check className="size-4" /> : <X className="size-4" />}
            </span>
          )}
        </span>
        {needsCorrection && (
          <span className="inline-flex max-w-full items-center gap-1.5 text-base text-emerald-700 dark:text-emerald-300">
            <span className="min-w-0 border-b border-emerald-500 px-1 py-1.5 font-semibold wrap-anywhere">
              <span className="sr-only">Correct answer: </span>{blank.answer}
            </span>
            <Info aria-hidden="true" className="size-4 shrink-0" />
          </span>
        )}
      </span>
    );
  });
  return <QuestionPassage text={text} document={document} renderText={renderText}
    className={examLayout ? 'text-xs sm:text-[14px] leading-[2.3] text-slate-700 dark:text-zinc-200' : 'text-base leading-[2.8] sm:text-lg'} />;
}
