import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Lock } from 'lucide-react';
import QuestionPassage from '../shared/QuestionPassage';
import QuestionDifficultyBadge from './QuestionDifficultyBadge';
import AudioPromptPlayer from './AudioPromptPlayer';
import ResizableWritingBox from './ResizableWritingBox';
import {
  loadProfileVolumePct,
  resolveQuestionPromptAudioUrl,
  saveProfileVolumePct,
} from './services/pronunciation';

function EssayTimeRemaining({ writingStartedAtRef }) {
  const duration = 20 * 60;
  const [remaining, setRemaining] = useState(duration);
  useEffect(() => {
    const timer = setInterval(() => {
      const start = writingStartedAtRef?.current?.time;
      if (start == null) return;
      const seconds = Math.max(0, duration - Math.floor((performance.now() - start) / 1000));
      setRemaining(seconds);
      if (!seconds) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [writingStartedAtRef, duration]);
  return <span>Remaining Time <span className="tabular-nums text-teal-700">{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</span></span>;
}

/**
 * Shared response widgets for non-speaking practice tasks (Writing editor, Reading MCQ,
 * Re-order Paragraphs, Dropdown Blanks, Drag & Drop Blanks, Typed Blanks, and Highlight Incorrect Words).
 */
export default function TaskResponseInputs({
  attemptNumber = 0,
  writingStartedAtRef,
  taskMeta,
  activeQuestion,
  showAnswer,
  responseText,
  onChangeResponseText,
  blankSelections,
  onChangeBlankSelections,
  selectedChoices,
  onChangeSelectedChoices,
  paragraphOrder,
  onChangeParagraphOrder,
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
    : taskMeta.mcqOptions;
  const effectiveDropdownBlanks = Array.isArray(customAnswer.answers) && taskMeta.hasDropdownBlanks
    ? customAnswer.answers
    : ['develop', 'expanding'];
  const effectiveDragDrop = customAnswer.dragDropWordBank || taskMeta.dragDropWordBank;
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

  const wellBoxClass = darkMode
    ? 'rounded-xl border border-zinc-600 bg-[#232323] p-4'
    : 'rounded-xl border border-slate-200 bg-slate-50/70 p-4';

  const headingAccentClass = darkMode ? 'font-semibold text-sky-300' : 'font-semibold text-[#0c4a7e]';
  const bodyTextClass = darkMode
    ? 'text-sm sm:text-[15px] leading-relaxed text-zinc-100'
    : 'text-sm sm:text-[15px] leading-relaxed text-slate-700';
  const writingFieldClass = `w-full rounded-xl border text-base leading-7 ${darkMode
    ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-100 focus-within:border-teal-400'
    : 'border-teal-400/70 bg-white text-slate-800 focus-within:border-teal-700'}`;
  const questionPassage = (
    <QuestionPassage
      text={activeQuestion.contentSnippet || activeQuestion.transcriptText || taskMeta.promptText}
      document={activeQuestion.promptDocument}
      className={isWriting ? undefined : bodyTextClass}
    />
  );
  const responseEditor = (
    <textarea
      ref={editorRef}
      id={responseId}
      rows={isWriteEssay ? 8 : 5}
      aria-label="Your response"
      value={responseText}
      onChange={(e) => onChangeResponseText(e.target.value)}
      placeholder={taskMeta.placeholder || (isWriting || taskMeta.hasEditorToolbar
        ? 'Type your summary here...'
        : `Enter your ${taskMeta.title} response here...`)}
      className={isWriting
        ? 'block min-h-0 w-full flex-auto resize-none bg-transparent px-4 pt-4 pb-2 focus:outline-hidden'
        : `w-full rounded-xl border p-4 text-xs sm:text-sm focus:outline-none focus:border-[#00b4c6] ${darkMode
          ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-100 placeholder:text-zinc-500'
          : 'border-slate-200 bg-white text-slate-800'}`}
    />
  );

  return (
    <div className={isWriting ? 'space-y-3.5' : cardShellClass}>
      {!isQuestionReady && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 dark:border-amber-700/60 dark:bg-amber-950/30 px-4 py-3.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          <span>{restrictionReason || 'This question has not been submitted with required content yet.'}</span>
        </div>
      )}

      {taskMeta.hasAudioPrompt && isQuestionReady && (
        <AudioPromptPlayer
          key={`${activeQuestion.id}:${attemptNumber}`}
          autoPlay={attemptNumber > 0}
          autoPlayDelaySeconds={5}
          audioSrc={resolvedListeningAudio}
          volumePct={promptVolumePct}
          onVolumeChange={handleVolumeChange}
        />
      )}

      <fieldset disabled={!isQuestionReady} className={`min-w-0 ${isWriting ? 'space-y-3.5' : 'space-y-5'} ${!isQuestionReady ? 'opacity-50 pointer-events-none select-none' : ''}`}>
      {isWriteEssay && (
        <div className="flex items-center justify-between text-sm font-semibold">
          <EssayTimeRemaining key={`${activeQuestion.id}:${attemptNumber}`} writingStartedAtRef={writingStartedAtRef} />
          <QuestionDifficultyBadge difficulty={activeQuestion.difficulty} />
        </div>
      )}
      {(!taskMeta.hasAudioPrompt || showAnswer) && (isWriting ? (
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
            {questionPassage}
          </div>
        </ResizableWritingBox>
      ) : questionPassage)}

      {taskMeta.hasDropdownBlanks ? (
        <div className={`${wellBoxClass} flex flex-wrap items-center gap-2 text-xs sm:text-sm ${darkMode ? 'text-zinc-200' : 'text-slate-700'}`}>
          <span className={headingAccentClass}>Select blanks:</span>
          {effectiveDropdownBlanks.map((answerWord, blankIdx) => {
            const options = [answerWord, 'restrict', 'observe', 'decline'];
            const chosen = showAnswer ? answerWord : blankSelections[blankIdx] || '';
            return (
              <select
                key={`${blankIdx}-${answerWord}`}
                value={chosen}
                onChange={(e) =>
                  onChangeBlankSelections((prev) => ({ ...prev, [blankIdx]: e.target.value }))
                }
                aria-label={`Blank ${blankIdx + 1}`}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#00b4c6] ${
                  darkMode
                    ? 'border-zinc-500 bg-[#1f1f1f] text-zinc-100'
                    : 'border-slate-300 bg-white text-[#0c4a7e]'
                }`}
              >
                <option value="">-- Blank {blankIdx + 1} --</option>
                {options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            );
          })}
        </div>
      ) : Array.isArray(effectiveMcqOptions) ? (
        <div className="space-y-2.5">
          {effectiveMcqOptions.map((opt) => {
            const checked = selectedChoices.includes(opt.id);
            const highlightCorrect = showAnswer && opt.correct;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm cursor-pointer transition ${
                  highlightCorrect
                    ? 'border-emerald-400 bg-emerald-50/70 text-emerald-900'
                    : checked
                    ? darkMode
                      ? 'border-[#00b4c6] bg-cyan-950/60 text-white'
                      : 'border-[#00b4c6] bg-cyan-50/50 text-slate-900'
                    : darkMode
                    ? 'border-zinc-600 bg-[#1f1f1f] hover:border-zinc-400 text-zinc-200'
                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                }`}
              >
                <input
                  type={taskMeta.singleChoice ? 'radio' : 'checkbox'}
                  name={taskMeta.singleChoice ? 'mcq-single-choice' : undefined}
                  checked={checked}
                  onChange={() =>
                    onChangeSelectedChoices((prev) =>
                      taskMeta.singleChoice
                        ? [opt.id]
                        : prev.includes(opt.id)
                        ? prev.filter((item) => item !== opt.id)
                        : [...prev, opt.id]
                    )
                  }
                  className="mt-0.5 rounded border-slate-300 text-[#00b4c6] focus:ring-[#00b4c6]"
                />
                <span>
                  <strong className="mr-1.5">{opt.id}.</strong>
                  {opt.label}
                </span>
              </label>
            );
          })}
        </div>
      ) : Array.isArray(taskMeta.reorderParagraphs) ? (
        <div className="space-y-2.5">
          {(showAnswer
            ? [...paragraphOrder].sort((a, b) => a.correctOrder - b.correctOrder)
            : paragraphOrder
          ).map((item, idx) => (
            <div
              key={item.id}
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
                showAnswer
                  ? 'border-emerald-400 bg-emerald-50/70 text-emerald-900'
                  : darkMode
                  ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-200'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`w-6 h-6 rounded-md font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                    darkMode ? 'bg-zinc-700 text-sky-300' : 'bg-[#eef6fd] text-[#0c4a7e]'
                  }`}
                >
                  {showAnswer ? item.correctOrder : item.id}
                </span>
                <span>{item.text}</span>
              </div>

              {!showAnswer && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      onChangeParagraphOrder((prev) => {
                        const next = [...prev];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        return next;
                      })
                    }
                    aria-label="Move paragraph up"
                    className={`p-1.5 rounded border disabled:opacity-35 cursor-pointer ${
                      darkMode
                        ? 'border-zinc-500 text-zinc-200 hover:bg-zinc-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === paragraphOrder.length - 1}
                    onClick={() =>
                      onChangeParagraphOrder((prev) => {
                        const next = [...prev];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        return next;
                      })
                    }
                    aria-label="Move paragraph down"
                    className={`p-1.5 rounded border disabled:opacity-35 cursor-pointer ${
                      darkMode
                        ? 'border-zinc-500 text-zinc-200 hover:bg-zinc-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : effectiveDragDrop ? (
        <div className="space-y-4">
          <div className={`${wellBoxClass} flex flex-wrap items-center gap-2.5 text-xs sm:text-sm`}>
            <span className={headingAccentClass}>Fill blanks:</span>
            {effectiveDragDrop.answers.map((answerWord, slotIdx) => {
              const placedWord = showAnswer ? answerWord : blankSelections[slotIdx];
              return (
                <button
                  key={answerWord}
                  type="button"
                  onClick={() => {
                    if (showAnswer || !placedWord) return;
                    onChangeBlankSelections((prev) => {
                      const next = { ...prev };
                      delete next[slotIdx];
                      return next;
                    });
                  }}
                  className={`min-w-[84px] rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    showAnswer
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : placedWord
                      ? darkMode
                        ? 'border-[#00b4c6] bg-cyan-950/60 text-white'
                        : 'border-[#00b4c6] bg-cyan-50 text-[#0c4a7e]'
                      : darkMode
                      ? 'border-dashed border-zinc-500 bg-[#1f1f1f] text-zinc-400'
                      : 'border-dashed border-slate-300 bg-white text-slate-400'
                  }`}
                >
                  {placedWord || `Blank ${slotIdx + 1}`}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            {effectiveDragDrop.choices.map((chip) => {
              const alreadyUsed = Object.values(blankSelections).includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  disabled={showAnswer || alreadyUsed}
                  onClick={() => {
                    const totalSlots = effectiveDragDrop.answers.length;
                    for (let s = 0; s < totalSlots; s += 1) {
                      if (!blankSelections[s]) {
                        onChangeBlankSelections((prev) => ({ ...prev, [s]: chip }));
                        break;
                      }
                    }
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    alreadyUsed
                      ? darkMode
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      : darkMode
                      ? 'border-zinc-600 bg-[#1f1f1f] text-zinc-200 hover:border-[#00b4c6] cursor-pointer'
                      : 'border-slate-200 bg-white text-[#0c4a7e] hover:border-[#00b4c6] hover:bg-cyan-50 cursor-pointer'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>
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
          {isWriting ? (
            <ResizableWritingBox
              className={writingFieldClass}
              fieldId={responseId}
              label="response box"
              minHeight={128}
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
                    className="rounded-full bg-teal-700 hover:bg-teal-800 px-4 py-1 text-sm font-bold text-white transition cursor-pointer"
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
