import { useState } from 'react';
import { resolvePracticeTask } from '../../practice-arena/practiceTaskCatalog';
import QuestionPassage from '../../shared/QuestionPassage';
import DragDropBlankPassage from '../../practice-arena/DragDropBlankPassage';
import DropdownBlankPassage from '../../practice-arena/DropdownBlankPassage';
import MultipleChoiceOptions from '../../practice-arena/MultipleChoiceOptions';
import ReorderParagraphBoards from '../../practice-arena/ReorderParagraphBoards';
import TypedBlankPassage from '../../practice-arena/TypedBlankPassage';
import PearsonWritingStage from './PearsonWritingStage';
import PublishedMockRecorder from './PublishedMockRecorder';

const previewMedia = 'max-h-[50dvh] w-full rounded-xl border border-theme-primary/35 bg-slate-50 object-contain dark:bg-zinc-950';

export default function PublishedMockQuestion({ question, response, onChange, onBusy, darkMode, track, secondsLeft, disabled, preview, renderAudio, mediaSupplement }) {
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
  const clipEvents = preview ? {} : { onEnded: () => setPlayed(true), onError: () => setMediaError(true) };
  const clip = videoUrl ? <video controls playsInline src={videoUrl} {...clipEvents}
    className={preview ? previewMedia : 'max-h-72 w-full max-w-xl rounded-sm'} /> :
    audioUrl && (renderAudio?.(audioUrl) ?? <audio controls src={audioUrl} {...clipEvents}
      aria-label="Question audio" className="w-full max-w-xl" />);
  const prompt = passage && !inlinePassage && taskSlug !== 'summarize-spoken-text' &&
    <QuestionPassage text={passage} document={promptDocument}
      className={preview ? 'text-base leading-7 sm:text-lg sm:leading-8' : 'whitespace-pre-wrap text-sm leading-relaxed'} />;
  const image = imageUrl && <img src={imageUrl} alt="Question image"
    className={preview ? previewMedia : 'max-h-80 max-w-full rounded-sm object-contain'} />;
  const instruction = <p className={preview ? 'text-sm leading-6 font-semibold text-slate-700 sm:text-base dark:text-zinc-200' : 'text-xs font-bold leading-relaxed sm:text-[13px]'}>
    {task.instruction}
  </p>;
  const mediaNotice = mediaError && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">The question media could not be played.</p>;

  if (speaking) {
    const recorder = <PublishedMockRecorder taskSlug={taskSlug} ready={!hasSpeakingPrompt || played || mediaError}
      response={response} onChange={onChange} onBusy={onBusy} disabled={disabled} secondsLeft={secondsLeft} darkMode={darkMode} />;
    return (
      <div className="max-w-5xl space-y-6">
        {instruction}
        {hasSpeakingPrompt && <div className="space-y-2">
          {prompt}
          {clip}
          {mediaNotice}
        </div>}
        {image ? <div className="grid items-center gap-5 md:grid-cols-2">{image}{recorder}</div> : recorder}
        {!hasSpeakingPrompt && prompt}
      </div>
    );
  }

  const answers = showResponses && <fieldset disabled={disabled} className="min-w-0 space-y-4">
      {!preview && editor && <PearsonWritingStage value={response.responseText || ''} onChange={(responseText) => onChange({ responseText })} darkMode={darkMode} />}
      {question.options && <MultipleChoiceOptions options={question.options} stem={question.stem}
        singleChoice={editorMode === 'mcq-single'} selected={choices} onChange={(updater) => onChange({ selectedChoices: updater(choices) })} />}
      {question.dropdown && <DropdownBlankPassage question={{ contentSnippet: passage, promptDocument, modelAnswer: { dropdownBlanks: question.dropdown } }}
        selections={dropdownSelections} onChange={updateBlanks('dropdownSelections', dropdownSelections)} />}
      {question.choices && <DragDropBlankPassage question={{ text: passage, choices: question.choices, answers: [] }}
        promptDocument={promptDocument} selections={blanks} onChange={updateBlanks('blankSelections', blanks)} stableOrder />}
      {editorMode === 'blanks-typed' && <TypedBlankPassage question={{ text: passage }} promptDocument={promptDocument}
        selections={blanks} onChange={updateBlanks('blankSelections', blanks)} darkMode={darkMode} allowWritingAssistance={preview} />}
      {question.paragraphs && <ReorderParagraphBoards attempt={{ source: question.paragraphs, targetIds: response.reorderTargetIds ?? [] }}
        onChangeTarget={(reorderTargetIds) => onChange({ reorderTargetIds, reorderSourceIds: question.paragraphs.map(({ id }) => id) })}
        disabled={disabled} darkMode={darkMode} surfaceClass="rounded-xl border border-slate-200 dark:border-zinc-700" textClass="text-sm leading-relaxed" />}
      {question.tokens && <div aria-label="Select incorrect words" className="flex flex-wrap gap-x-1 gap-y-2">
        {question.tokens.map((word, index) => <button key={index} type="button" aria-pressed={highlighted.includes(index)}
          className="rounded px-1.5 py-0.5 hover:bg-cyan-500/10 aria-pressed:bg-amber-200 dark:aria-pressed:bg-amber-800"
          onClick={() => onChange({ highlightedWords: highlighted.includes(index) ? highlighted.filter((value) => value !== index) : [...highlighted, index] })}>{word}</button>)}
      </div>}
  </fieldset>;
  const splitChoice = !preview && Boolean(question.options && (prompt || clip));
  return (
    <div className={preview ? 'space-y-4 sm:space-y-5' : 'max-w-5xl space-y-5'}>
      {instruction}
      <div className={splitChoice ? 'grid gap-5 md:grid-cols-2 md:gap-8' : 'space-y-5'}>
        <div className="min-w-0 space-y-4 empty:hidden">
          {clip}{mediaNotice}{mediaSupplement}{image}{prompt}
        </div>
        {answers}
      </div>
    </div>
  );
}
