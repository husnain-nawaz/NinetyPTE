import { useId } from 'react';
import QuestionPassage from '../../shared/QuestionPassage';
import { READING_MCQ_PASSAGES } from './readingExamBank';

/**
 * Pearson two-column Reading MCQ stage (Single & Multiple Answers) with yellow
 * highlight bars on selected items in Light and Dark mode.
 */
export default function PearsonMcqStage({
  instruction,
  questionIndex,
  question,
  singleChoice = false,
  selectedChoices = [],
  onChangeSelectedChoices,
  darkMode = false,
  disabled = false,
}) {
  const bankItem = question ? null : READING_MCQ_PASSAGES[questionIndex % READING_MCQ_PASSAGES.length];
  const stem = question ? question.stem : singleChoice ? bankItem.singleQuestion : bankItem.question;
  const options = question ? question.options : singleChoice ? bankItem.singleOptions : bankItem.multiOptions;

  return (
    <div className="max-w-6xl space-y-6">
      <p className={`text-xs sm:text-[13px] font-bold leading-relaxed ${darkMode ? 'text-white' : 'text-slate-900'}`}>
        {instruction}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div
          className={`md:col-span-6 text-xs sm:text-[13px] leading-relaxed ${
            darkMode ? 'text-zinc-200' : 'text-slate-700'
          }`}
        >
          {question ? <QuestionPassage text={question.passage} document={question.promptDocument} /> : bankItem.passage}
        </div>

        <div className="md:col-span-6 space-y-4">
          <p className={`text-xs sm:text-[13px] font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {stem}
          </p>

          <ExamChoiceList options={options} singleChoice={singleChoice} selectedChoices={selectedChoices}
            onChangeSelectedChoices={onChangeSelectedChoices} darkMode={darkMode} disabled={disabled} />
        </div>
      </div>
    </div>
  );
}

export function ExamChoiceList({ options, singleChoice, selectedChoices, onChangeSelectedChoices, darkMode, disabled }) {
  const group = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2.5">
      {options.map(({ id, label }) => {
        const checked = selectedChoices.includes(id);
        const tone = checked ? 'bg-[#fde047] text-slate-900'
          : darkMode ? 'text-zinc-200 hover:text-white' : 'text-slate-700 hover:text-slate-900';
        return (
          <label key={id} className={`flex items-center gap-2.5 px-2 py-1 text-xs sm:text-[13px] cursor-pointer transition w-fit max-w-full ${tone}`}>
            <input type={singleChoice ? 'radio' : 'checkbox'} name={singleChoice ? group : undefined} checked={checked}
              onChange={() => onChangeSelectedChoices(singleChoice ? [id] : checked ? selectedChoices.filter((value) => value !== id) : [...selectedChoices, id])}
              className="accent-[#00738e] cursor-pointer shrink-0" />
            <span>{label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
