import { useCallback, useState } from 'react';
import { MOCK_SPEAKING_TIMING } from '../../../backend/shared/mockAnswerRules.js';
import { resolvePracticeTask } from '../../practice-arena/practiceTaskCatalog';
import QuestionPassage from '../../shared/QuestionPassage';
import AudioWaveformPlayer from '../../shared/history/AudioWaveformPlayer';
import DragDropBlankPassage from '../../practice-arena/DragDropBlankPassage';
import DropdownBlankPassage from '../../practice-arena/DropdownBlankPassage';
import MultipleChoiceOptions from '../../practice-arena/MultipleChoiceOptions';
import ReorderParagraphBoards from '../../practice-arena/ReorderParagraphBoards';
import TypedBlankPassage from '../../practice-arena/TypedBlankPassage';
import PearsonWritingStage from './PearsonWritingStage';
import PearsonMcqStage, { ExamChoiceList } from './PearsonMcqStage';
import MockResponseRecorder from './MockResponseRecorder';

const previewMedia = 'max-h-[50dvh] w-full rounded-xl border border-theme-primary/35 bg-slate-50 object-contain dark:bg-zinc-950';

export default function PublishedMockQuestion({ question, response, onChange, onBusy, darkMode, track, secondsLeft, disabled, preview, staffReview, renderAudio, mediaSupplement }) {
  const { audioUrl, videoUrl, imageUrl, passage, promptDocument, skill, taskSlug, editorMode } = question;
  const task = resolvePracticeTask(skill, taskSlug, track === 'core');
  const speaking = !preview && skill === 'speaking';
  const hasSpeakingPrompt = task.hasAudioPrompt && Boolean(audioUrl || videoUrl);
  const [played, setPlayed] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const choices = response.selectedChoices ?? [];
  const blanks = response.blankSelections ?? {};
  const dropdownSelections = response.dropdownSelections ?? {};
  const updateBlanks = (key, previous) => (updater) => onChange({ [key]: updater(previous) });
  const highlighted = response.highlightedWords ?? [];
  const inlinePassage = question.dropdown || question.choices || editorMode === 'blanks-typed' || question.tokens;
  const editor = skill === 'writing' || ['summarize-spoken-text', 'write-from-dictation'].includes(taskSlug);
  const showResponses = !preview || Boolean(inlinePassage || question.options || question.paragraphs);
  const onClipEnd = useCallback(() => setPlayed(true), []);
  const onClipError = useCallback(() => setMediaError(true), []);
  const clipEvents = preview ? {} : { onEnded: onClipEnd, onError: onClipError };
  const clip = videoUrl ? <video controls playsInline src={videoUrl} {...clipEvents}
    className={preview ? previewMedia : 'max-h-72 w-full max-w-xl rounded-sm'} /> :
    audioUrl && (renderAudio?.(audioUrl) ?? (preview
      ? <audio controls src={audioUrl} aria-label="Question audio" className="w-full max-w-xl" />
      : <div className="w-full max-w-xl">
        <AudioWaveformPlayer audioUrl={audioUrl} audioLabel="question audio" onEnded={onClipEnd} onAudioUnavailable={onClipError} />
      </div>));
  const promptTone = darkMode ? 'text-zinc-100' : 'text-slate-700';
  const instructionTone = darkMode ? 'text-white' : 'text-slate-900';
  const prompt = passage && !inlinePassage && taskSlug !== 'summarize-spoken-text' &&
    <QuestionPassage text={passage} document={promptDocument}
      className={preview ? 'text-base leading-7 sm:text-lg sm:leading-8' : `text-xs sm:text-[13px] leading-relaxed ${promptTone}`} />;
  const image = imageUrl && <img src={imageUrl} alt="Question image"
    className={preview ? previewMedia : 'max-h-80 max-w-full rounded-sm object-contain'} />;
  const instruction = <p className={preview ? 'text-sm leading-6 font-semibold text-slate-700 sm:text-base dark:text-zinc-200' : `text-xs sm:text-[13px] font-bold leading-relaxed ${instructionTone}`}>
    {task.instruction}
  </p>;
  const mediaNotice = mediaError && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">The question media could not be played.</p>;

  if (speaking) {
    const [prepSeconds, recordSeconds] = MOCK_SPEAKING_TIMING[taskSlug] ?? [10, 40];
    const recorder = <MockResponseRecorder prepSeconds={prepSeconds} recordSeconds={recordSeconds}
      ready={!hasSpeakingPrompt || played || mediaError} initialCompleted={Boolean(response.audioBase64 || response.recordingUrl)}
      playbackUrl={staffReview && !response.audioBase64 ? response.recordingUrl : undefined}
      canStartRecordingEarly={staffReview} canRetake={staffReview}
      onRecorded={onChange} onBusy={onBusy} disabled={disabled} secondsLeft={secondsLeft} darkMode={darkMode} />;
    const recordingPanel = hasSpeakingPrompt ? <div className="space-y-9 flex flex-col items-center">
      {clip}
      {mediaNotice}
      {recorder}
    </div> : recorder;
    return (
      <div className={`max-w-5xl ${hasSpeakingPrompt ? 'space-y-6' : 'space-y-8'}`}>
        {instruction}
        {hasSpeakingPrompt && prompt}
        {imageUrl ? <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 pt-2">
          <div className="md:col-span-6 flex justify-center md:justify-start">
            <div className="p-2 rounded-xs bg-white shadow-sm border border-slate-200/70">
              <img src={imageUrl} alt="Question image" className="w-full max-w-[440px] max-h-[300px] object-contain bg-white" />
            </div>
          </div>
          <div className="md:col-span-6 flex justify-center">{recordingPanel}</div>
        </div> : hasSpeakingPrompt ? <div className="pt-2">{recordingPanel}</div> : recorder}
        {!hasSpeakingPrompt && prompt}
      </div>
    );
  }

  if (!preview && skill === 'writing') {
    return <fieldset disabled={disabled} className="min-w-0">
      <PearsonWritingStage instruction={task.instruction} promptPassage={prompt} value={response.responseText || ''}
        onChange={(responseText) => onChange({ responseText })} darkMode={darkMode} />
    </fieldset>;
  }

  const singleChoice = editorMode === 'mcq-single';
  const updateChoices = (selectedChoices) => onChange({ selectedChoices });
  if (!preview && question.options && skill === 'reading') {
    return <PearsonMcqStage instruction={task.instruction} question={question} singleChoice={singleChoice}
      selectedChoices={choices} onChangeSelectedChoices={updateChoices} darkMode={darkMode} disabled={disabled} />;
  }
  if (!preview && question.options && skill === 'listening') {
    return (
      <div className="w-full space-y-6">
        {instruction}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pt-2">
          <div className="md:col-span-7 space-y-4">
            {question.stem && <p className={`text-xs sm:text-[13px] ${instructionTone}`}>{question.stem}</p>}
            <ExamChoiceList options={question.options} singleChoice={singleChoice} selectedChoices={choices}
              onChangeSelectedChoices={updateChoices} darkMode={darkMode} disabled={disabled} />
          </div>
          <div className="md:col-span-5 flex flex-col items-center gap-2">{clip}{mediaNotice}</div>
        </div>
      </div>
    );
  }

  const answers = showResponses && <fieldset disabled={disabled} className="min-w-0 space-y-4">
      {!preview && editor && <PearsonWritingStage value={response.responseText || ''} onChange={(responseText) => onChange({ responseText })} darkMode={darkMode} />}
      {question.options && <MultipleChoiceOptions options={question.options} stem={question.stem}
        singleChoice={editorMode === 'mcq-single'} selected={choices} onChange={(updater) => onChange({ selectedChoices: updater(choices) })} />}
      {question.dropdown && <DropdownBlankPassage question={{ contentSnippet: passage, promptDocument, modelAnswer: { dropdownBlanks: question.dropdown } }}
        selections={dropdownSelections} onChange={updateBlanks('dropdownSelections', dropdownSelections)} examLayout={!preview} />}
      {question.choices && <DragDropBlankPassage question={{ text: passage, choices: question.choices, answers: [] }}
        promptDocument={promptDocument} selections={blanks} onChange={updateBlanks('blankSelections', blanks)} stableOrder examLayout={!preview} />}
      {editorMode === 'blanks-typed' && <TypedBlankPassage question={{ text: passage }} promptDocument={promptDocument}
        selections={blanks} onChange={updateBlanks('blankSelections', blanks)} darkMode={darkMode} allowWritingAssistance={preview} examLayout={!preview} />}
      {question.paragraphs && <ReorderParagraphBoards attempt={{ source: question.paragraphs, targetIds: response.reorderTargetIds ?? [] }}
        onChangeTarget={(reorderTargetIds) => onChange({ reorderTargetIds, reorderSourceIds: question.paragraphs.map(({ id }) => id) })}
        disabled={disabled} darkMode={darkMode}
        surfaceClass={preview ? 'rounded-xl border border-slate-200 dark:border-zinc-700' : 'border-2 border-black dark:border-zinc-300'}
        textClass={preview ? 'text-sm leading-relaxed' : 'text-xs leading-relaxed'} />}
      {question.tokens && <div aria-label="Select incorrect words" className="flex flex-wrap gap-x-1 gap-y-2">
        {question.tokens.map((word, index) => <button key={index} type="button" aria-pressed={highlighted.includes(index)}
          className={preview ? 'rounded px-1.5 py-0.5 hover:bg-cyan-500/10 aria-pressed:bg-amber-200 dark:aria-pressed:bg-amber-800'
            : 'px-0.5 text-xs sm:text-[13px] leading-relaxed cursor-pointer hover:bg-yellow-200/45 aria-pressed:bg-[#fde047] aria-pressed:text-slate-900'}
          onClick={() => onChange({ highlightedWords: highlighted.includes(index) ? highlighted.filter((value) => value !== index) : [...highlighted, index] })}>{word}</button>)}
      </div>}
  </fieldset>;
  return (
    <div className={preview ? 'space-y-4 sm:space-y-5' : skill === 'listening' ? 'w-full space-y-6' : 'max-w-5xl space-y-6'}>
      {instruction}
      {skill === 'listening' && !preview ? <div className="flex flex-col items-center gap-2 pt-1">{clip}{mediaNotice}</div> : (
        <div className="min-w-0 space-y-4 empty:hidden">{clip}{mediaNotice}{mediaSupplement}{image}{prompt}</div>
      )}
      <div className="empty:hidden">
        {answers}
      </div>
    </div>
  );
}
