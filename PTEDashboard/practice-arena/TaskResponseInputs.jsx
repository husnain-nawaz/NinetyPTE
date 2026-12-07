import { useEffect, useId, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { readDragDropQuestion } from '../../backend/modules/question-bank/dragDropBlanks.js';
import { getListeningChoiceStem, isListeningMultipleChoice, isReadingChoice } from '../../backend/modules/question-bank/mcqOptions.js';
import { REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import QuestionPassage from '../shared/QuestionPassage';
import { formatMMSS } from '../shared/formatMMSS';
import QuestionDifficultyBadge from './QuestionDifficultyBadge';
import AudioPromptPlayer from './AudioPromptPlayer';
import ResizableWritingBox from './ResizableWritingBox';
import DropdownBlankPassage from './DropdownBlankPassage';
import DragDropBlankPassage from './DragDropBlankPassage';
import MultipleChoiceOptions from './MultipleChoiceOptions';
import ReorderParagraphBoards from './ReorderParagraphBoards';
import {
  loadProfileVolumePct,
  resolveQuestionPromptAudioUrl,
  saveProfileVolumePct,
} from './services/pronunciation';

function formatRemainingHMS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = String(Math.floor(safe / 3600)).padStart(2, '0');
  const mins = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${hrs} : ${mins} : ${secs} sec`;
}

function PracticeTimer({ startedAtRef, countdownSeconds }) {
  const [seconds, setSeconds] = useState(countdownSeconds || 0);
  useEffect(() => {
    const timer = setInterval(() => {
      const start = startedAtRef.current?.time;
      if (start == null) return;
      const elapsed = Math.floor((performance.now() - start) / 1000);
      const next = countdownSeconds ? Math.max(0, countdownSeconds - elapsed) : elapsed;
      setSeconds(next);
      if (countdownSeconds && !next) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [startedAtRef, countdownSeconds]);
  return (
    <span>
      {countdownSeconds ? 'Remaining Time' : 'Time'}{' '}
      <span className="tabular-nums text-[#1db3a8]">
        {countdownSeconds ? formatRemainingHMS(seconds) : formatMMSS(seconds)}
      </span>
    </span>
  );
}

/**
 * Shared response widgets for non-speaking practice tasks (Writing editor, Reading MCQ,
 * Re-order Paragraphs, Dropdown Blanks, Drag & Drop Blanks, Typed Blanks, and Highlight Incorrect Words).
 */
export default function TaskResponseInputs({
  attemptNumber = 0,
  startedAtRef,
  onStartAttempt,
  questionActive = true,
  practicedCount = 0,
  taskMeta,
  activeQuestion,
  showAnswer,
  responseText,
  onChangeResponseText,
  blankSelections,
  onChangeBlankSelections,
  selectedChoices,
  onChangeSelectedChoices,
  reorderAttempt,
  onChangeReorderTarget,
  highlightedWords,
  onChangeHighlightedWords,
  darkMode = false,
  volumePct: controlledVolumePct,
  onVolumeChange: onControlledVolumeChange,
  isQuestionReady = true,
  restrictionReason = '',
}) {
  const [fallbackVolumePct, setFallbackVolumePct] = useState(loadProfileVolumePct);
  const isWriting = taskMeta.skill === 'writing';
  const isWriteEssay = taskMeta.slug === 'write-essay';
  const isSpokenSummary = taskMeta.hasSpokenSummaryEditor;
  const [audioPrepSecondsLeft, setAudioPrepSecondsLeft] = useState(0);
  const [hasStartedPrompt, setHasStartedPrompt] = useState(false);
  const [needsManualPlay, setNeedsManualPlay] = useState(false);
  const usesResponseEditor = isWriting || isSpokenSummary;
  const isReorder = taskMeta.slug === REORDER_TASK;
  const isDragDrop = taskMeta.hasDragDropBlanks;
  const readingChoice = isReadingChoice(taskMeta.skill, taskMeta.slug);
  const listeningMultipleChoice = isListeningMultipleChoice(taskMeta.skill, taskMeta.slug);
  const resizePassage = isWriting || taskMeta.hasDropdownBlanks || readingChoice || isDragDrop;
  const showPracticeStatus = isWriting || isSpokenSummary || taskMeta.hasDropdownBlanks || readingChoice || listeningMultipleChoice || isReorder || isDragDrop;
  const promptId = useId();
  const responseId = useId();
  const editorRef = useRef(null);
  const [clipboardMessage, setClipboardMessage] = useState('');
  const handleClipboard = async (action) => {
    const editor = editorRef.current;
    if (!editor) return;
    const { selectionStart: start, selectionEnd: end, value } = editor;
    setClipboardMessage('');
    try {
      if (action === 'Paste') {
        const text = await navigator.clipboard.readText();
        if (editor !== editorRef.current || editor.value !== value || !text) return;
        editor.setRangeText(text, start, end, 'end');
      } else {
        const text = start === end ? value : value.slice(start, end);
        if (!text) return;
        await navigator.clipboard.writeText(text);
        if (action === 'Copy' || editor !== editorRef.current || editor.value !== value) return;
        editor.setRangeText('', start === end ? 0 : start, start === end ? value.length : end, 'end');
      }
      onChangeResponseText(editor.value);
      editor.focus();
    } catch {
      setClipboardMessage(`Use your keyboard shortcut for ${action.toLowerCase()}.`);
    }
  };
  const promptVolumePct = controlledVolumePct ?? fallbackVolumePct;
  const handleVolumeChange = (nextVal) => {
    const safe = saveProfileVolumePct(nextVal);
    if (onControlledVolumeChange) {
      onControlledVolumeChange(safe);
    } else {
      setFallbackVolumePct(safe);
    }
  };
  const customAnswer = activeQuestion?.modelAnswer || {};
  const resolvedListeningAudio = taskMeta.hasAudioPrompt
    ? resolveQuestionPromptAudioUrl(activeQuestion, taskMeta)
    : '';
  const effectiveMcqOptions = Array.isArray(customAnswer.mcqOptions)
    ? customAnswer.mcqOptions
    : listeningMultipleChoice ? undefined : taskMeta.mcqOptions;
  const choiceInstruction = taskMeta.singleChoice ? 'Select the correct answer' : 'Select all correct answers';
  const choiceStem = listeningMultipleChoice
    ? getListeningChoiceStem(customAnswer, activeQuestion.contentSnippet) || choiceInstruction
    : customAnswer.stem || (readingChoice ? choiceInstruction : '');
  const dragDrop = isDragDrop && isQuestionReady ? readDragDropQuestion(activeQuestion.contentSnippet || '', customAnswer) : null;
  const effectiveTypedBlanks =
    (Array.isArray(customAnswer.answers) && Array.isArray(taskMeta.typedBlanksAnswers)
      ? customAnswer.answers
      : null) ||
    customAnswer.typedBlanksAnswers ||
    taskMeta.typedBlanksAnswers;
  const effectiveHIW = customAnswer.highlightIncorrectWords || taskMeta.highlightIncorrectWords;

  const cardShellClass = darkMode
    ? 'rounded-2xl border border-zinc-600 bg-[#2a2a2a] p-5 sm:p-6 shadow-2xs space-y-5'
    : 'rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs space-y-5';

  const wellSurfaceClass = `rounded-xl border ${darkMode ? 'border-zinc-600 bg-[#232323]' : 'border-slate-200 bg-slate-50/70'}`;
  const wellBoxClass = `${wellSurfaceClass} p-4`;

  const headingAccentClass = darkMode ? 'font-semibold text-sky-300' : 'font-semibold text-[#0c4a7e]';
  const bodyTextClass = darkMode
    ? 'text-sm sm:text-[15px] leading-relaxed text-zinc-100'
    : 'text-sm sm:text-[15px] leading-relaxed text-slate-700';
  const writingFieldClass = `w-full rounded-xl border text-base leading-7 ${darkMode
    ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-100 focus-within:border-teal-400'
    : 'border-[#8ce2dc] bg-white text-slate-800 focus-within:border-[#1db3a8]'}`;
  const questionPassage = (
    <QuestionPassage
      text={activeQuestion.contentSnippet || activeQuestion.transcriptText || taskMeta.promptText}
      document={activeQuestion.promptDocument}
      className={resizePassage ? undefined : bodyTextClass}
    />
  );
  const responseEditor = (
    <textarea
      ref={editorRef}
      id={responseId}
      rows={isWriteEssay || isSpokenSummary ? 8 : 5}
      aria-label="Your response"
      value={responseText}
      onChange={(e) => onChangeResponseText(e.target.value)}
      placeholder={taskMeta.placeholder || (isWriting || taskMeta.hasEditorToolbar
        ? 'Type your summary here...'
        : `Enter your ${taskMeta.title} response here...`)}
      className={usesResponseEditor
        ? 'block min-h-0 w-full flex-auto resize-none bg-transparent px-4 pt-4 pb-2 focus:outline-hidden'
        : `w-full rounded-xl border p-4 text-xs sm:text-sm focus:outline-none focus:border-[#00b4c6] ${darkMode
          ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-100 placeholder:text-zinc-500'
          : 'border-slate-200 bg-white text-slate-800'}`}
    />
  );

  return (
    <div className={resizePassage || isReorder || isSpokenSummary || listeningMultipleChoice ? 'space-y-3.5' : cardShellClass}>
      {!isQuestionReady && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 dark:border-amber-700/60 dark:bg-amber-950/30 px-4 py-3.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          <span>{restrictionReason || 'This question has not been submitted with required content yet.'}</span>
        </div>
      )}

      <fieldset disabled={!isQuestionReady} className={`min-w-0 ${usesResponseEditor || readingChoice || listeningMultipleChoice ? 'space-y-3.5' : 'space-y-5'} ${!isQuestionReady ? 'opacity-50 pointer-events-none select-none' : ''}`}>
      {(taskMeta.responseTimeLimitSeconds || showPracticeStatus) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <PracticeTimer startedAtRef={startedAtRef} countdownSeconds={taskMeta.responseTimeLimitSeconds} />
            {isSpokenSummary && questionActive && !hasStartedPrompt && (
              audioPrepSecondsLeft > 0
                ? <span className="text-xs text-teal-700">Audio starts in <span className="tabular-nums">{audioPrepSecondsLeft}s</span></span>
                : needsManualPlay && <span role="status" className="text-xs text-teal-700">Press Play to start</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <QuestionDifficultyBadge difficulty={activeQuestion.difficulty} />
            {(isSpokenSummary || isWriting) && activeQuestion.isNew && practicedCount === 0 && (
              <span className="rounded border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-500 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                New
              </span>
            )}
            {showPracticeStatus && activeQuestion.prediction && <span className="rounded bg-[#e3f4f6] px-2.5 py-0.5 text-xs text-teal-700">Prediction</span>}
            {showPracticeStatus && practicedCount > 0 && <span className="rounded bg-[#dff5e3] px-2.5 py-0.5 text-xs text-green-700">Practiced ({practicedCount})</span>}
          </div>
        </div>
      )}
      {taskMeta.hasAudioPrompt && isQuestionReady && (
        <AudioPromptPlayer
          key={`${activeQuestion.id}:${attemptNumber}`}
          autoPlay={isSpokenSummary ? questionActive && !hasStartedPrompt : attemptNumber > 0}
          autoPlayDelaySeconds={taskMeta.promptAudioPrepSeconds ?? 5}
          audioSrc={resolvedListeningAudio}
          onCountdownChange={isSpokenSummary ? setAudioPrepSecondsLeft : undefined}
          onAutoPlayBlocked={isSpokenSummary ? () => setNeedsManualPlay(true) : undefined}
          onPlaybackStarted={isSpokenSummary ? () => {
            setHasStartedPrompt(true);
            onStartAttempt?.();
          } : undefined}
          volumePct={promptVolumePct}
          onVolumeChange={handleVolumeChange}
        />
      )}
      {!listeningMultipleChoice && !isReorder && !isDragDrop && (!taskMeta.hasAudioPrompt || showAnswer) && (resizePassage ? (
        <ResizableWritingBox
          className={writingFieldClass}
          fieldId={promptId}
          label="question prompt"
          minHeight={96}
          initialMaxHeight={384}
          disabled={!isQuestionReady}
        >
          <div id={promptId} role="region" aria-label="Question prompt" tabIndex={isQuestionReady ? 0 : undefined}
            className="min-h-0 flex-auto overflow-auto px-4 pt-4 pb-2 focus:outline-hidden">
            {taskMeta.hasDropdownBlanks
              ? isQuestionReady && <DropdownBlankPassage question={activeQuestion} selections={blankSelections} onChange={onChangeBlankSelections} showAnswer={showAnswer} />
              : questionPassage}
          </div>
        </ResizableWritingBox>
      ) : questionPassage)}

      {isDragDrop ? (
        dragDrop && (
          <DragDropBlankPassage key={JSON.stringify([dragDrop.text, dragDrop.answers, dragDrop.choices])}
            question={dragDrop} promptDocument={dragDrop.text === activeQuestion.contentSnippet ? activeQuestion.promptDocument : null}
            selections={blankSelections} onChange={onChangeBlankSelections} showAnswer={showAnswer}
            passageClass={`${writingFieldClass} dark:border-teal-800 dark:bg-zinc-900 dark:text-zinc-100`} />
        )
      ) : isReorder ? (
        reorderAttempt && (
          <ReorderParagraphBoards attempt={reorderAttempt} onChangeTarget={onChangeReorderTarget}
            showAnswer={showAnswer} disabled={!isQuestionReady} darkMode={darkMode} surfaceClass={wellSurfaceClass} textClass={bodyTextClass} />
        )
      ) : taskMeta.hasDropdownBlanks ? null : Array.isArray(effectiveMcqOptions) ? (
        <MultipleChoiceOptions
          stem={choiceStem}
          options={effectiveMcqOptions}
          singleChoice={taskMeta.singleChoice}
          twoColumns={listeningMultipleChoice}
          selected={selectedChoices}
          onChange={onChangeSelectedChoices}
          showAnswer={showAnswer}
        />
      ) : Array.isArray(effectiveTypedBlanks) ? (
        <div className={`${wellBoxClass} flex flex-wrap items-center gap-3 text-xs sm:text-sm`}>
          <span className={headingAccentClass}>Missing words:</span>
          {effectiveTypedBlanks.map((answerWord, slotIdx) => {
            const value = showAnswer ? answerWord : blankSelections[slotIdx] || '';
            return (
              <input
                key={answerWord}
                type="text"
                value={value}
                readOnly={showAnswer}
                onChange={(e) =>
                  onChangeBlankSelections((prev) => ({ ...prev, [slotIdx]: e.target.value }))
                }
                placeholder={`Blank ${slotIdx + 1}`}
                aria-label={`Missing word ${slotIdx + 1}`}
                className={`w-32 rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none ${
                  showAnswer
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                    : darkMode
                    ? 'border-zinc-500 bg-[#1f1f1f] text-zinc-100 focus:border-[#00b4c6]'
                    : 'border-slate-300 bg-white text-[#0c4a7e] focus:border-[#00b4c6]'
                }`}
              />
            );
          })}
        </div>
      ) : effectiveHIW ? (
        <div className={`${wellBoxClass} flex flex-wrap items-center gap-x-1.5 gap-y-2 text-xs sm:text-sm leading-relaxed ${darkMode ? 'text-zinc-200' : 'text-slate-700'}`}>
          {(effectiveHIW.text || activeQuestion.contentSnippet || '').split(/\s+/).map((token, idx) => {
            const cleanWord = token.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '');
            const isAnswerWord = (effectiveHIW.incorrect || []).includes(cleanWord);
            const isSelected = highlightedWords.includes(idx);
            return (
              <button
                key={`${idx}-${token}`}
                type="button"
                onClick={() =>
                  onChangeHighlightedWords((prev) =>
                    prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
                  )
                }
                className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                  showAnswer && isAnswerWord
                    ? 'bg-emerald-100 text-emerald-800 font-bold border border-emerald-300'
                    : isSelected
                    ? 'bg-amber-200/80 text-amber-950 font-semibold border border-amber-300'
                    : darkMode
                    ? 'hover:bg-zinc-700 hover:text-white'
                    : 'hover:bg-cyan-50 hover:text-[#0c4a7e]'
                }`}
              >
                {token}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {usesResponseEditor ? (
            <ResizableWritingBox
              className={`${writingFieldClass} dark:border-teal-800 dark:bg-zinc-900 dark:text-zinc-100`}
              fieldId={responseId}
              label="response box"
              minHeight={isSpokenSummary ? 184 : 128}
              disabled={!isQuestionReady}
            >
              {responseEditor}
            </ResizableWritingBox>
          ) : responseEditor}

          {(taskMeta.skill === 'writing' || taskMeta.hasEditorToolbar) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {['Cut', 'Copy', 'Paste'].map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => handleClipboard(action)}
                    className="rounded-full bg-[#1db3a8] hover:bg-[#179b91] px-4 py-1 text-sm font-bold text-white transition cursor-pointer"
                  >
                    {action}
                  </button>
                ))}
              </div>

              <span className={`text-sm font-semibold tabular-nums ${darkMode ? 'text-zinc-300' : 'text-slate-700'}`}>
                Word Count: {responseText.trim() ? responseText.trim().split(/\s+/).length : 0}
              </span>
              {clipboardMessage && <p role="status" className="w-full text-sm">{clipboardMessage}</p>}
            </div>
          )}
        </div>
      )}
      </fieldset>
    </div>
  );
}
