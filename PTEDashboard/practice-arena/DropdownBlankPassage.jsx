import { ChevronDown } from 'lucide-react';
import { passageBlankIds, readDropdownQuestion } from '../../backend/modules/question-bank/dropdownBlanks.js';
import QuestionPassage from '../shared/QuestionPassage';

function countFormattedMarkers(node) {
  if (node.type === 'text') return passageBlankIds(node.text).length;
  return (node.content || []).reduce((sum, child) => sum + countFormattedMarkers(child), 0);
}

export default function DropdownBlankPassage({ question, selections, onChange, showAnswer }) {
  const { text, blanks } = readDropdownQuestion(question.contentSnippet, question.modelAnswer);
  const byId = new Map(blanks.map((blank, index) => [blank.id, { ...blank, index }]));
  // If formatting splits a marker between text nodes, use the complete passage for tokenization.
  const document = text === question.contentSnippet && question.promptDocument &&
    countFormattedMarkers(question.promptDocument) === blanks.length ? question.promptDocument : null;
  const renderText = value => value.split(/(\[\[[1-9]\d*\]\])/g).map((part, partIndex) => {
    if (partIndex % 2 === 0) return part;
    const blank = byId.get(part.slice(2, -2));
    return (
      <span key={partIndex} className="relative mx-1 inline-block max-w-full align-baseline">
        <select aria-label={`Blank ${blank.index + 1}`} disabled={showAnswer}
          value={showAnswer ? blank.answer : selections[blank.id] || ''}
          onChange={event => {
            const choice = event.target.value;
            onChange(prev => ({ ...prev, [blank.id]: choice }));
          }}
          className="reading-blank-select w-44 max-w-full cursor-pointer appearance-none rounded-none border-0 border-b border-teal-400 bg-transparent px-3 py-1.5 pr-9 text-center text-base font-medium text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:cursor-default dark:text-teal-300 sm:w-48">
          <option value="" hidden>Select Answer</option>
          {blank.options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-teal-500" />
      </span>
    );
  });
  return <QuestionPassage text={text} document={document} renderText={renderText} className="text-base leading-[2.8] sm:text-lg" />;
}
