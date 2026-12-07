import { useEffect, useId, useRef, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { readDragDropQuestion } from '../../backend/modules/question-bank/dragDropBlanks.js';
import { isListeningTypedBlanks, readTypedBlanksQuestion } from '../../backend/modules/question-bank/typedBlanks.js';
import {
  isHighlightIncorrectTask,
  normalizeHiwWord,
  readHighlightIncorrectQuestion,
  splitHiwToken,
} from '../../backend/modules/question-bank/highlightIncorrect.js';
import { isWriteFromDictationTask } from '../../backend/modules/question-bank/writeFromDictation.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isListeningMultipleChoice,
  isReadingChoice,
  isSelectMissingWord,
  isStemlessListeningChoice,
} from '../../backend/modules/question-bank/mcqOptions.js';
import { REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import QuestionPassage from '../shared/QuestionPassage';
import PracticeStatusRow from './PracticeStatusRow';
import AudioPromptPlayer from './AudioPromptPlayer';
import ResizableWritingBox from './ResizableWritingBox';
import DropdownBlankPassage from './DropdownBlankPassage';
import DragDropBlankPassage from './DragDropBlankPassage';
import TypedBlankPassage from './TypedBlankPassage';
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

function formatElapsedMS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins} : ${secs} sec`;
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
        {countdownSeconds ? formatRemainingHMS(seconds) : formatElapsedMS(seconds)}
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
  const isWriteFromDictation = isWriteFromDictationTask(taskMeta.skill, taskMeta.slug);
  const usesResponseEditor = isWriting || isSpokenSummary || isWriteFromDictation;
  const isReorder = taskMeta.slug === REORDER_TASK;
  const isDragDrop = taskMeta.hasDragDropBlanks;
  const isTypedBlanks = isListeningTypedBlanks(taskMeta.skill, taskMeta.slug);
  const isHighlightIncorrect = isHighlightIncorrectTask(taskMeta.skill, taskMeta.slug);
  const readingChoice = isReadingChoice(taskMeta.skill, taskMeta.slug);
  const listeningMultipleChoice = isListeningMultipleChoice(taskMeta.skill, taskMeta.slug);
  const listeningChoiceWithStem = isListeningChoiceWithStem(taskMeta.skill, taskMeta.slug);
  const isMissingWord = isSelectMissingWord(taskMeta.skill, taskMeta.slug);
  const isStemlessChoice = isStemlessListeningChoice(taskMeta.skill, taskMeta.slug);
  const resizePassage = isWriting || taskMeta.hasDropdownBlanks || readingChoice || isDragDrop;
  const showPracticeStatus = taskMeta.skill !== 'speaking';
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
    : listeningChoiceWithStem ? undefined : taskMeta.mcqOptions;
  const choiceInstruction = taskMeta.singleChoice ? 'Select the correct answer' : 'Select all correct answers';
  const choiceStem = isStemlessChoice
    ? ''
    : listeningChoiceWithStem
      ? getListeningChoiceStem(customAnswer, activeQuestion.contentSnippet) || choiceInstruction
      : customAnswer.stem || (readingChoice ? choiceInstruction : '');
  const dragDrop = isDragDrop && isQuestionReady ? readDragDropQuestion(activeQuestion.contentSnippet || '', customAnswer) : null;
  const typedBlanks = isTypedBlanks && isQuestionReady
    ? readTypedBlanksQuestion(activeQuestion.contentSnippet || taskMeta.promptText || '', customAnswer)
    : null;
  const effectiveTypedBlanks =
    (Array.isArray(customAnswer.answers) && Array.isArray(taskMeta.typedBlanksAnswers)
      ? customAnswer.answers
      : null) ||
    customAnswer.typedBlanksAnswers ||
    taskMeta.typedBlanksAnswers;
  const effectiveHIW = isHighlightIncorrect
    ? readHighlightIncorrectQuestion(
        activeQuestion.contentSnippet || customAnswer.highlightIncorrectWords?.text || taskMeta.highlightIncorrectWords?.text || '',
        customAnswer.highlightIncorrectWords ? customAnswer : taskMeta
      )
    : customAnswer.highlightIncorrectWords || taskMeta.highlightIncorrectWords;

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
    <div className={resizePassage || isReorder || isSpokenSummary || isWriteFromDictation || listeningChoiceWithStem || isStemlessChoice || isHighlightIncorrect ? 'space-y-3.5' : cardShellClass}>
      {!isQuestionReady && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 dark:border-amber-700/60 dark:bg-amber-950/30 px-4 py-3.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          <span>{restrictionReason || 'This question has not been submitted with required content yet.'}</span>
        </div>
      )}

      <fieldset disabled={!isQuestionReady} className={`min-w-0 ${usesResponseEditor || readingChoice || listeningChoiceWithStem || isStemlessChoice ? 'space-y-3.5' : 'space-y-5'} ${!isQuestionReady ? 'opacity-50 pointer-events-none select-none' : ''}`}>
      {(taskMeta.responseTimeLimitSeconds || showPracticeStatus) && (
        <PracticeStatusRow
          question={activeQuestion}
          practicedCount={practicedCount}
          status={
            taskMeta.hasAudioPrompt && isQuestionReady && resolvedListeningAudio && questionActive && !hasStartedPrompt ? (
              audioPrepSecondsLeft > 0 ? (
                <span>
                  Beginning in{' '}
                  <span className="tabular-nums text-[#1db3a8]">
                    {String(audioPrepSecondsLeft).padStart(2, '0')} sec
                  </span>
                </span>
              ) : needsManualPlay ? (
                <span role="status" className="text-[#1db3a8]">Press Play to start</span>
              ) : (
                <span>
                  Beginning in <span className="tabular-nums text-[#1db3a8]">00 sec</span>
                </span>
              )
            ) : (
              <PracticeTimer startedAtRef={startedAtRef} countdownSeconds={taskMeta.responseTimeLimitSeconds} />
            )
          }
        />
      )}
      {taskMeta.hasAudioPrompt && isQuestionReady && (
        <AudioPromptPlayer
          key={`${activeQuestion.id}:${attemptNumber}`}
          autoPlay={questionActive && !hasStartedPrompt}
          autoPlayDelaySeconds={taskMeta.promptAudioPrepSeconds ?? 5}
          audioSrc={resolvedListeningAudio}
          onCountdownChange={setAudioPrepSecondsLeft}
          onAutoPlayBlocked={() => setNeedsManualPlay(true)}
          onPlaybackStarted={() => {
            setNeedsManualPlay(false);
            setHasStartedPrompt(true);
            onStartAttempt?.();
          }}
          volumePct={promptVolumePct}
          onVolumeChange={handleVolumeChange}
        />
      )}
      {!listeningChoiceWithStem && !isStemlessChoice && !isReorder && !isDragDrop && !isTypedBlanks && !isHighlightIncorrect && !isWriteFromDictation && (!taskMeta.hasAudioPrompt || showAnswer) && (resizePassage ? (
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
          twoColumns={listeningMultipleChoice || isMissingWord}
          selected={selectedChoices}
          onChange={onChangeSelectedChoices}
          showAnswer={showAnswer}
        />
      ) : isTypedBlanks ? (
        typedBlanks && (
          <ResizableWritingBox
            className={`${writingFieldClass} dark:border-teal-800 dark:bg-zinc-900 dark:text-zinc-100`}
            fieldId={promptId}
            label="fill in the blanks passage"
            minHeight={120}
            initialMaxHeight={384}
          >
            <div id={promptId} role="region" aria-label="Question passage" className="min-h-0 flex-auto overflow-auto px-5 py-4 focus:outline-hidden">
              <TypedBlankPassage
                key={JSON.stringify([typedBlanks.text, typedBlanks.answers])}
                question={typedBlanks}
                promptDocument={typedBlanks.text === activeQuestion.contentSnippet ? activeQuestion.promptDocument : null}
                selections={blankSelections}
                onChange={onChangeBlankSelections}
                showAnswer={showAnswer}
                darkMode={darkMode}
              />
            </div>
          </ResizableWritingBox>
        )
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
        <ResizableWritingBox
          className={`${writingFieldClass} dark:border-teal-800 dark:bg-zinc-900 dark:text-zinc-100`}
          fieldId={promptId}
          label="highlight incorrect words passage"
          minHeight={140}
          initialMaxHeight={420}
        >
          <div id={promptId} role="region" aria-label="Transcription passage" className="min-h-0 flex-auto overflow-auto space-y-3 px-6 py-5 focus:outline-hidden">
            {(() => {
              const targetByIndex = new Map((effectiveHIW.targets || []).map((t) => [t.index, t]));
              const fallbackIncorrect = effectiveHIW.incorrect || [];
              const paragraphs = String(effectiveHIW.text || activeQuestion.contentSnippet || '').trim().split(/\r?\n+/);
              const { rows } = paragraphs.reduce((acc, paragraph) => {
                const words = paragraph.trim().split(/\s+/).filter(Boolean);
                acc.rows.push({ words, startIndex: acc.offset });
                acc.offset += words.length;
                return acc;
              }, { rows: [], offset: 0 });

              const toggleWord = (idx) => {
                onChangeHighlightedWords((prev) =>
                  prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
                );
              };

              return rows.map(({ words, startIndex }, pIdx) => (
                <p key={pIdx} className="text-base leading-[2.35] text-slate-800 dark:text-zinc-100">
                  {words.map((token, wIdx) => {
                    const idx = startIndex + wIdx;
                    const { prefix, word: cleanWord, suffix } = splitHiwToken(token);
                    const target = targetByIndex.get(idx);
                    const isAnswerWord = targetByIndex.size
                      ? Boolean(target)
                      : fallbackIncorrect.includes(normalizeHiwWord(cleanWord));
                    const isSelected = highlightedWords.includes(idx);

                    if (showAnswer && isAnswerWord) {
                      return (
                        <span key={`${idx}-${token}`}>
                          {wIdx > 0 && ' '}
                          {prefix}
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => toggleWord(idx)}
                            className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 align-baseline transition ${
                              darkMode
                                ? 'border-zinc-600 bg-zinc-800/90 hover:border-zinc-500'
                                : 'border-slate-300 bg-white hover:border-slate-400'
                            }`}
                          >
                            {isSelected ? (
                              <Check aria-hidden="true" className="size-3.5 shrink-0 stroke-[2.5] text-emerald-500" />
                            ) : (
                              <X aria-hidden="true" className="size-3.5 shrink-0 stroke-[2.25] text-rose-500 dark:text-rose-400" />
                            )}
                            <span
                              className={
                                isSelected
                                  ? 'rounded bg-[#1db3a8] px-1 py-0.5 leading-none text-white font-medium'
                                  : 'leading-none text-rose-500 dark:text-rose-400 font-normal'
                              }
                            >
                              {cleanWord || token}
                            </span>
                          </button>
                          {target?.right && (
                            <span className="ml-1.5 font-normal text-[#1db3a8] dark:text-teal-300">
                              {target.right}
                            </span>
                          )}
                          {suffix}
                        </span>
                      );
                    }

                    return (
                      <span key={`${idx}-${token}`}>
                        {wIdx > 0 && ' '}
                        {prefix}
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => toggleWord(idx)}
                          className={`inline-block rounded px-1 py-0.5 leading-tight transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#1db3a8] text-white'
                              : darkMode
                                ? 'hover:bg-zinc-700 hover:text-white'
                                : 'hover:bg-cyan-50 hover:text-[#0c4a7e]'
                          }`}
                        >
                          {cleanWord || token}
                        </button>
                        {suffix}
                      </span>
                    );
                  })}
                </p>
              ));
            })()}
          </div>
        </ResizableWritingBox>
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
                Word Count: {String(responseText.trim() ? responseText.trim().split(/\s+/).length : 0).padStart(2, '0')}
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
