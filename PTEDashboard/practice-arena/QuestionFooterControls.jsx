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

/**
 * Shared difficulty poll, Submit/Redo/Translate/Answer action row,
 * Shuffle + Prev + Numbered Jump Pill + Next controls, and AI Scoring tip lines.
 */
export default function QuestionFooterControls({
  isDescribeImage = false,
  difficultyVote,
  onVoteDifficulty,
  isSubmitting,
  submitDisabled = false,
  submitTitle = '',
  canShowAnswer,
  answerText,
  answerQuestionText,
  answerValues,
  script,
  showAnswer,
  onSubmit,
  onRedo,
  onOpenTranslate,
  onToggleAnswer,
  onLoadSampleResponse,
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
  const scriptOpen = openPanel === 'script';
  const sampleOpen = openPanel === 'sample';

  const pageChoices = Array.from({ length: Math.min(totalCount, 20) }, (_, idx) => idx);
  const hasStructuredShortAnswer = Array.isArray(answerValues) && answerValues.length > 0;
  const hasAnswerContent = Boolean(answerText || answerQuestionText || hasStructuredShortAnswer);
  const answerButtonClasses = showAnswer
    ? 'bg-[#48ce60] text-white'
    : 'bg-white text-green-700 hover:bg-green-50';
  const actionButtonSize = isDescribeImage ? 'px-5 py-2 text-base' : 'px-5 py-1.5 text-xs';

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
    if (!sampleOpen && !sampleResponse && !sampleLoading && !sampleError) void loadSample();
  };

  return (
    <div className="space-y-4 pt-1">
      {/* Row 1: Difficulty Poll */}
      <div className={`flex flex-wrap items-center gap-2 ${isDescribeImage ? 'text-base sm:text-lg' : 'text-xs'}`}>
        <span className={`font-bold text-slate-800 ${isDescribeImage ? 'mr-3' : 'mr-1'}`}>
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
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 transition cursor-pointer ${
                isDescribeImage ? 'text-sm font-semibold sm:text-base' : 'text-[11px] font-medium'
              } ${
                active
                  ? lvl.activeClass
                  : isDescribeImage
                    ? 'border-slate-400 bg-white text-slate-600 hover:border-slate-600'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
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
        <div className={`flex flex-wrap items-center ${isDescribeImage ? 'gap-2.5 sm:gap-5' : 'gap-2.5'}`}>
          <button
            type="button"
            disabled={isSubmitting || submitDisabled}
            title={submitTitle || undefined}
            onClick={onSubmit}
            className={`inline-flex items-center gap-1.5 rounded-full font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${actionButtonSize} ${
              isSubmitting
                ? 'bg-[#e35c4b] text-white'
                : isDescribeImage
                  ? 'border border-red-400 bg-white text-red-700 hover:bg-rose-50 disabled:hover:bg-white'
                  : 'border border-[#efb1aa] bg-white text-[#e0564b] hover:bg-rose-50 disabled:hover:bg-white'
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
              onRedo();
            }}
            className={`rounded-full border bg-white hover:bg-slate-50 font-semibold text-slate-700 transition cursor-pointer ${actionButtonSize} ${
              isDescribeImage ? 'border-slate-500' : 'border-slate-300'
            }`}
          >
            Redo
          </button>

          {canShowAnswer && (
            <button
              type="button"
              onClick={onToggleAnswer}
              aria-expanded={showAnswer}
              aria-controls={hasAnswerContent && showAnswer ? 'practice-answer' : undefined}
              className={`rounded-full border border-[#48ce60] px-5 py-1.5 text-sm font-bold transition cursor-pointer ${answerButtonClasses}`}
            >
              Answer
            </button>
          )}
          {script && (
            <QuestionScriptButton
              expanded={scriptOpen}
              panelId={scriptPanelId}
              onToggle={() => setOpenPanel(scriptOpen ? null : 'script')}
            />
          )}
          {onOpenTranslate && (
            <button
              type="button"
              onClick={onOpenTranslate}
              className="rounded-full border border-[#f2be96] bg-white hover:bg-orange-50 px-5 py-1.5 text-xs font-semibold text-[#e6843c] transition cursor-pointer"
            >
              Translate
            </button>
          )}
          {onLoadSampleResponse && (
            <button
              type="button"
              onClick={toggleSample}
              aria-expanded={sampleOpen}
              aria-controls={sampleOpen ? 'practice-sample-response' : undefined}
              className={`inline-flex items-center gap-2 rounded-lg py-2 font-bold text-white transition aria-expanded:bg-teal-800 cursor-pointer ${
                isDescribeImage
                  ? 'bg-[#237b7d] px-5 text-base hover:bg-[#1a6668]'
                  : 'bg-teal-600 px-4 text-xs hover:bg-teal-700'
              }`}
            >
              <Sparkles aria-hidden="true" className="size-4" />
              AI Sample Response
            </button>
          )}
        </div>

        {/* Question Jump & Step Controls */}
        <div className="flex items-center gap-2 ml-auto relative">
          <button
            type="button"
            onClick={onShuffle}
            title="Shuffle random question"
            aria-label="Jump to random question"
            className="w-8 h-8 rounded-full bg-slate-300 dark:bg-zinc-700 hover:bg-slate-400 dark:hover:bg-zinc-600 text-white flex items-center justify-center transition cursor-pointer"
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

          <div className="inline-flex items-center rounded-full bg-[#1db3a8] p-0.5 text-xs font-bold text-white shadow-2xs relative">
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
            className="w-8 h-8 rounded-full bg-[#1db3a8] hover:bg-[#179b91] disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer"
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
          {hasStructuredShortAnswer || answerQuestionText ? (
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

      {sampleOpen && (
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
      <div className={`space-y-1.5 text-slate-500 pt-1 relative ${isDescribeImage ? 'text-sm' : 'text-[11px]'}`}>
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
      </div>
    </div>
  );
}
