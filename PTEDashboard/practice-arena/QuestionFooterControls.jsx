import { useId, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import QuestionScriptPanel, { QuestionScriptButton } from '../shared/QuestionScriptPanel';

const DIFFICULTY_OPTIONS = [
  { id: 'Easy', activeClass: 'border-emerald-300 bg-emerald-50 text-emerald-700', dotClass: 'bg-emerald-500' },
  { id: 'Medium', activeClass: 'border-amber-300 bg-amber-50 text-amber-700', dotClass: 'bg-amber-500' },
  { id: 'Difficult', activeClass: 'border-rose-300 bg-rose-100 text-rose-700', dotClass: 'bg-rose-500' },
];

const ACTION_BUTTON_CLASS = 'inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-base';

/**
 * Shared difficulty poll, Submit/Redo/Translate/Answer action row,
 * Shuffle + Prev + Numbered Jump Pill + Next controls, and AI Scoring tip lines.
 */
export default function QuestionFooterControls({
  difficultyVote,
  onVoteDifficulty,
  isSubmitting,
  submitDisabled = false,
  submitTitle = '',
  canShowAnswer,
  showScoringTips = true,
  answerText,
  answerQuestionText,
  answerValues,
  answerOrder,
  script,
  showAnswer,
  onSubmit,
  onRedo,
  onOpenTranslate,
  onToggleAnswer,
  onLoadSampleResponse,
  essaySamples,
  onOpenPracticeHistory,
  onShuffle,
  onPrev,
  onNext,
  currentIndex,
  totalCount,
  onJumpToIndex,
}) {
  const scriptPanelId = useId();
  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const [headsetHelpOpen, setHeadsetHelpOpen] = useState(false);
  const [openPanel, setOpenPanel] = useState(null);
  const [sampleResponse, setSampleResponse] = useState('');
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState('');
  const [essayIndex, setEssayIndex] = useState(0);
  const activeEssayIndex = Math.min(essayIndex, Math.max(0, (essaySamples?.length || 0) - 1));
  const scriptOpen = openPanel === 'script';
  const sampleOpen = openPanel === 'sample';

  const pageChoices = Array.from({ length: Math.min(totalCount, 20) }, (_, idx) => idx);
  const hasStructuredShortAnswer = Array.isArray(answerValues) && answerValues.length > 0;
  const hasAnswerOrder = Boolean(answerOrder?.length);
  const hasAnswerContent = Boolean(answerText || answerQuestionText || hasStructuredShortAnswer || hasAnswerOrder);
  const answerButtonClasses = showAnswer
    ? 'border-green-700 bg-green-700 text-white hover:bg-green-800'
    : 'border-green-400 bg-white text-green-700 hover:bg-green-50';

  const loadSample = async () => {
    setSampleLoading(true);
    setSampleError('');
    try {
      setSampleResponse(await onLoadSampleResponse());
    } catch (error) {
      setSampleError(error.message);
    } finally {
      setSampleLoading(false);
    }
  };

  const toggleSample = () => {
    setOpenPanel(sampleOpen ? null : 'sample');
    if (!sampleOpen && onLoadSampleResponse && !sampleResponse && !sampleLoading && !sampleError) void loadSample();
  };

  return (
    <div className="space-y-4 pt-1">
      {/* Row 1: Difficulty Poll */}
      <div className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
        <span className="mr-3 font-bold text-slate-800">
          How difficult was this question?
        </span>
        {DIFFICULTY_OPTIONS.map((lvl) => {
          const active = difficultyVote === lvl.id;
          return (
            <button
              key={lvl.id}
              type="button"
              onClick={() => onVoteDifficulty(lvl.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-sm font-semibold transition cursor-pointer sm:text-base ${
                active
                  ? lvl.activeClass
                  : 'border-slate-400 bg-white text-slate-600 hover:border-slate-600'
              }`}
            >
              {active && <span className={`w-1.5 h-1.5 rounded-full ${lvl.dotClass}`} />}
              <span>{lvl.id}</span>
            </button>
          );
        })}
      </div>

      {/* Row 2: Action Buttons (Left) + Shuffle/Prev/Jump/Next (Right) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-5">
          <button
            type="button"
            disabled={isSubmitting || submitDisabled}
            title={submitTitle || undefined}
            onClick={onSubmit}
            className={`${ACTION_BUTTON_CLASS} ${
              isSubmitting
                ? 'border-red-700 bg-red-700 text-white'
                : 'border-red-400 bg-white text-red-700 hover:bg-rose-50 disabled:hover:bg-white'
            }`}
          >
            {isSubmitting ? (
              <>
                <span>Submitting</span>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              </>
            ) : (
              <span>Submit</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenPanel(null);
              setEssayIndex(0);
              onRedo();
            }}
            className={`${ACTION_BUTTON_CLASS} border-slate-500 bg-white text-slate-700 hover:bg-slate-50`}
          >
            Redo
          </button>

          {canShowAnswer && (
            <button
              type="button"
              onClick={onToggleAnswer}
              aria-expanded={showAnswer}
              aria-controls={hasAnswerContent && showAnswer ? 'practice-answer' : undefined}
              className={`${ACTION_BUTTON_CLASS} ${answerButtonClasses}`}
            >
              Answer
            </button>
          )}
          {onOpenPracticeHistory && (
            <button type="button" onClick={onOpenPracticeHistory} title="View your attempts for this question"
              className={`${ACTION_BUTTON_CLASS} border-orange-300 bg-white text-orange-800 hover:bg-orange-50`}>
              Practiced
            </button>
          )}
          {script && (
            <QuestionScriptButton
              className={ACTION_BUTTON_CLASS}
              expanded={scriptOpen}
              panelId={scriptPanelId}
              onToggle={() => setOpenPanel(scriptOpen ? null : 'script')}
            />
          )}
          {onOpenTranslate && (
            <button
              type="button"
              onClick={onOpenTranslate}
              className={`${ACTION_BUTTON_CLASS} border-orange-300 bg-white text-orange-800 hover:bg-orange-50`}
            >
              Translate
            </button>
          )}
          {(onLoadSampleResponse || essaySamples) && (
            <button
              type="button"
              onClick={toggleSample}
              aria-expanded={sampleOpen}
              aria-controls={sampleOpen ? 'practice-sample-response' : undefined}
              className={`${ACTION_BUTTON_CLASS} ${essaySamples
                ? 'border-teal-400 bg-white text-teal-700 hover:bg-teal-50'
                : 'border-transparent bg-[#237b7d] text-white hover:bg-[#1a6668] aria-expanded:bg-teal-800'}`}
            >
              <Sparkles aria-hidden="true" className="size-4" />
              {essaySamples ? 'Sample Response' : 'AI Sample Response'}
              {essaySamples && (
                <span aria-hidden="true" className={`inline-flex w-9 items-center rounded-full p-0.5 ${sampleOpen ? 'justify-end bg-teal-500' : 'bg-slate-300'}`}>
                  <span className="size-4 rounded-full bg-white shadow-sm" />
                </span>
              )}
            </button>
          )}
        </div>

        {/* Question Jump & Step Controls */}
        <div className="flex items-center gap-2 ml-auto relative">
          <button
            type="button"
            onClick={onShuffle}
            disabled={totalCount <= 1}
            title="Shuffle random question"
            aria-label="Jump to random question"
            className="w-8 h-8 rounded-full bg-slate-300 dark:bg-zinc-700 enabled:hover:bg-slate-400 dark:enabled:hover:bg-zinc-600 text-white flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex <= 0}
            aria-label="Previous question"
            className="w-8 h-8 rounded-full bg-slate-700 hover:bg-slate-800 disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center rounded-full bg-practice-accent p-0.5 text-xs font-bold text-white shadow-2xs relative">
            <button
              type="button"
              onClick={() => setJumpMenuOpen((prev) => !prev)}
              aria-label="Select question number"
              className="inline-flex items-center gap-1 rounded-full bg-white text-slate-700 px-2.5 py-1 text-xs font-semibold cursor-pointer"
            >
              <span>{currentIndex + 1}</span>
              <ChevronDown className="w-3 h-3 text-[#1db3a8]" />
            </button>
            <span className="px-2.5">{totalCount}</span>

            {jumpMenuOpen && (
              <div className="absolute right-0 bottom-10 z-30 w-28 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-slate-700">
                {pageChoices.map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onJumpToIndex(idx);
                      setJumpMenuOpen(false);
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-cyan-50 cursor-pointer ${
                      idx === currentIndex ? 'bg-[#ebfbfa] text-[#1db3a8] font-bold' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onNext}
            disabled={currentIndex >= totalCount - 1}
            aria-label="Next question"
            className="w-8 h-8 rounded-full bg-practice-accent hover:bg-[#179b91] disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {scriptOpen && script && <QuestionScriptPanel id={scriptPanelId} script={script} />}

      {showAnswer && hasAnswerContent && (
        <section id="practice-answer" aria-labelledby="practice-answer-title" className="rounded-2xl bg-white dark:bg-[#1a1f27] text-slate-900 dark:text-zinc-100">
          <h2 id="practice-answer-title" className="rounded-t-2xl border border-[#45d0d2] py-1.5 text-center text-base font-semibold">
            Answer
          </h2>
          {hasAnswerOrder ? (
            <ol aria-label="Correct paragraph order" className="flex flex-wrap justify-center gap-2.5 rounded-b-2xl border border-t-0 border-neutral-200 px-4 py-5 dark:border-zinc-700">
              {answerOrder.map((label) => (
                <li key={label} className="grid size-11 place-items-center rounded-lg bg-emerald-100 text-base font-bold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
                  {label}
                </li>
              ))}
            </ol>
          ) : hasStructuredShortAnswer || answerQuestionText ? (
            <div className="space-y-1.5 rounded-b-2xl border border-t-0 border-neutral-200 dark:border-zinc-700 px-4 py-4 text-sm sm:text-[15px] leading-relaxed sm:px-6">
              {answerQuestionText && (
                <p className="whitespace-pre-wrap break-words">
                  <span className="font-bold text-slate-900 dark:text-white mr-2">Question:</span>
                  <span className="text-slate-700 dark:text-zinc-200">{answerQuestionText}</span>
                </p>
              )}
              {hasStructuredShortAnswer && (
                <p className="whitespace-pre-wrap break-words">
                  <span className="font-bold text-slate-900 dark:text-white mr-2">Answer:</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {answerValues.join(' / ')}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words rounded-b-2xl border border-t-0 border-neutral-200 dark:border-zinc-700 px-4 py-5 text-base leading-relaxed sm:px-6">
              {answerText}
            </p>
          )}
        </section>
      )}

      {sampleOpen && essaySamples && (
        <section
          id="practice-sample-response"
          aria-labelledby="practice-sample-response-title"
          className="overflow-hidden rounded-2xl border border-teal-300 bg-white text-slate-900"
        >
          <header className="grid items-center gap-2 border-b border-teal-200 bg-teal-50/60 px-4 py-3 sm:grid-cols-[1fr_auto_1fr]">
            <h2 id="practice-sample-response-title" className="text-center text-lg font-semibold sm:col-start-2">Sample Response</h2>
            {essaySamples.length > 0 && (
              <div className="flex items-center justify-center gap-2 sm:justify-self-end">
                <button type="button" aria-label="Previous sample" disabled={activeEssayIndex === 0}
                  className="rounded-full bg-teal-600 p-2 text-white disabled:bg-slate-400"
                  onClick={() => setEssayIndex(activeEssayIndex - 1)}><ChevronLeft className="size-4" /></button>
                <span aria-live="polite" className="rounded-full border border-teal-400 px-4 py-1 text-teal-700">{activeEssayIndex + 1}/{essaySamples.length}</span>
                <button type="button" aria-label="Next sample" disabled={activeEssayIndex === essaySamples.length - 1}
                  className="rounded-full bg-teal-600 p-2 text-white disabled:bg-slate-400"
                  onClick={() => setEssayIndex(activeEssayIndex + 1)}><ChevronRight className="size-4" /></button>
              </div>
            )}
          </header>
          <p key={activeEssayIndex} tabIndex={0} className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap break-words px-4 py-5 leading-7 [scrollbar-color:#5cbab5_transparent] sm:px-6">
            {essaySamples[activeEssayIndex] || 'No sample responses have been added for this essay yet.'}
          </p>
        </section>
      )}

      {sampleOpen && onLoadSampleResponse && (
        <section
          id="practice-sample-response"
          aria-labelledby="practice-sample-response-title"
          className="rounded-2xl border border-[#45d0d2] bg-white text-slate-900"
        >
          <h2 id="practice-sample-response-title" className="border-b border-neutral-200 px-4 py-2 text-center font-semibold">
            AI Sample Response
          </h2>
          <div className="space-y-2 px-4 py-4 sm:px-6" aria-live="polite">
            {sampleLoading && (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                Generating sample response…
              </p>
            )}
            {sampleError && (
              <>
                <p className="text-sm text-slate-700">{sampleError}</p>
                <button type="button" onClick={loadSample} className="cursor-pointer text-sm font-semibold text-teal-700 hover:underline">
                  Try again
                </button>
              </>
            )}
            {sampleResponse && <p className="whitespace-pre-wrap break-words leading-relaxed">{sampleResponse}</p>}
          </div>
        </section>
      )}

      {/* Row 3: Scoring Info & Headset Tip */}
      {showScoringTips && !essaySamples && <div className="relative space-y-1.5 pt-1 text-sm text-slate-500">
        <p className="flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-[#38c6bd] shrink-0" />
          <span>AI Scoring is available once you submit your response.</span>
        </p>
        <p className="flex flex-wrap items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#38c6bd] shrink-0" />
          <span>Are you using headsets? Always use headsets with microphone to get an accurate AI score.</span>
          <button
            type="button"
            onClick={() => setHeadsetHelpOpen((prev) => !prev)}
            className="text-blue-600 hover:underline font-medium cursor-pointer"
          >
            Learn More
          </button>
        </p>

        {headsetHelpOpen && (
          <div className="rounded-xl border border-[#bceee9] bg-[#f1fcfb] p-3 text-slate-600 text-[11px] leading-relaxed">
            Position your boom microphone about 2 cm below your lower lip at a slight side angle to
            prevent breathing plosives and ensure crisp phoneme recognition.
          </div>
        )}
      </div>}
    </div>
  );
}
