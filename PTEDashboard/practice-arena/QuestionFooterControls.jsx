import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import AiSampleResponseModal from './AiSampleResponseModal';
import { fetchPracticeSampleResponse } from './services/aiScoringApi';
import QuestionScriptPanel, { QuestionScriptButton, QuestionScriptWords } from '../shared/QuestionScriptPanel';

const DIFFICULTY_OPTIONS = [
  { id: 'Easy', activeClass: 'border-emerald-300 bg-emerald-50 text-emerald-700', dotClass: 'bg-emerald-500' },
  { id: 'Medium', activeClass: 'border-amber-300 bg-amber-50 text-amber-700', dotClass: 'bg-amber-500' },
  { id: 'Difficult', activeClass: 'border-rose-300 bg-rose-100 text-rose-700', dotClass: 'bg-rose-500' },
];

const ACTION_BUTTON_CLASS = 'inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-base';
const PRIMARY_ACTION_CLASS = 'border-theme-primary bg-theme-primary text-theme-on-primary enabled:hover:bg-theme-primary-hover enabled:hover:text-theme-on-primary-hover dark:disabled:border-theme-primary/40 dark:disabled:bg-theme-primary/20 dark:disabled:text-theme-dark-accent dark:disabled:opacity-100';
const OUTLINED_ACTION_CLASS = 'border-theme-primary/55 bg-white text-theme-secondary hover:bg-theme-accent-soft dark:bg-theme-primary/12 dark:text-theme-dark-accent dark:hover:bg-theme-primary/20';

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
  aiSample,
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
  const [scriptOpen, setScriptOpen] = useState(false);
  const [aiSampleOpen, setAiSampleOpen] = useState(false);
  const [aiSampleResult, setAiSampleResult] = useState(null);
  const sampleRequestRef = useRef(null);

  useEffect(() => () => sampleRequestRef.current?.abort(), []);

  const loadAiSample = async () => {
    if (!aiSample?.evaluationId || !aiSample.studentResponse || sampleRequestRef.current) return;
    const controller = new AbortController();
    sampleRequestRef.current = controller;
    setAiSampleResult(null);
    try {
      const { track, skill, taskSlug, questionId, evaluationId } = aiSample;
      const sample = await fetchPracticeSampleResponse({ track, skill, taskSlug, questionId, evaluationId, signal: controller.signal });
      if (!controller.signal.aborted) setAiSampleResult({ sample });
    } catch (error) {
      if (!controller.signal.aborted) setAiSampleResult({ error: error.message });
    } finally {
      if (sampleRequestRef.current === controller) sampleRequestRef.current = null;
    }
  };

  const openAiSample = () => {
    setAiSampleOpen(true);
    if (!aiSampleResult) void loadAiSample();
  };

  const pageChoices = Array.from({ length: Math.min(totalCount, 20) }, (_, idx) => idx);
  const hasStructuredShortAnswer = Array.isArray(answerValues) && answerValues.length > 0;
  const hasAnswerOrder = Boolean(answerOrder?.length);
  const hasAnswerContent = Boolean(answerText || answerQuestionText || hasStructuredShortAnswer || hasAnswerOrder);
  const answerButtonClasses = showAnswer
    ? PRIMARY_ACTION_CLASS
    : OUTLINED_ACTION_CLASS;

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
            className={`${ACTION_BUTTON_CLASS} ${PRIMARY_ACTION_CLASS}`}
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
              setScriptOpen(false);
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
              onToggle={() => setScriptOpen((open) => !open)}
            />
          )}
          {onOpenTranslate && (
            <button
              type="button"
              onClick={onOpenTranslate}
              className={`${ACTION_BUTTON_CLASS} ${OUTLINED_ACTION_CLASS}`}
            >
              Translate
            </button>
          )}
          {aiSample && (
            <button
              type="button"
              onClick={openAiSample}
              aria-haspopup="dialog"
              disabled={isSubmitting}
              className={`${ACTION_BUTTON_CLASS} ${PRIMARY_ACTION_CLASS}`}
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
            disabled={totalCount <= 1}
            title="Shuffle random question"
            aria-label="Jump to random question"
            className="w-8 h-8 rounded-full bg-theme-accent-soft text-theme-secondary dark:bg-theme-primary/15 dark:text-theme-dark-accent enabled:hover:bg-theme-primary/25 flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex <= 0}
            aria-label="Previous question"
            className="w-8 h-8 rounded-full bg-theme-secondary text-theme-on-secondary hover:bg-theme-secondary-hover hover:text-theme-on-secondary-hover disabled:opacity-40 flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center rounded-full bg-theme-primary p-0.5 text-xs font-bold text-theme-on-primary shadow-2xs relative">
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
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-theme-accent-soft dark:hover:bg-theme-primary/15 cursor-pointer ${
                      idx === currentIndex ? 'bg-theme-accent-soft text-theme-secondary font-bold dark:bg-theme-primary/15 dark:text-theme-dark-accent' : ''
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
            className="w-8 h-8 rounded-full bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-40 flex items-center justify-center transition cursor-pointer"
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
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold text-slate-900 dark:text-white">Question:</span>
                  <QuestionScriptWords script={{ text: answerQuestionText }} className="min-w-0 text-slate-700 dark:text-zinc-200" />
                </div>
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
            <QuestionScriptWords script={{ text: answerText }}
              className="rounded-b-2xl border border-t-0 border-neutral-200 px-4 py-5 text-base leading-relaxed sm:px-6 dark:border-zinc-700" />
          )}
        </section>
      )}

      {aiSampleOpen && aiSample && (
        <AiSampleResponseModal
          {...aiSample}
          result={aiSampleResult}
          onRetry={loadAiSample}
          onClose={() => setAiSampleOpen(false)}
        />
      )}

      {/* Row 3: Scoring Info & Headset Tip */}
      {showScoringTips && <div className="relative space-y-1.5 pt-1 text-sm text-slate-500">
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
