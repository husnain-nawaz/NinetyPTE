import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { resolvePracticeTask } from '../../practice-arena/practiceTaskCatalog';
import { createVoiceRecorderController } from '../../practice-arena/services/audioRecorder';
import QuestionPassage from '../../shared/QuestionPassage';
import DragDropBlankPassage from '../../practice-arena/DragDropBlankPassage';
import DropdownBlankPassage from '../../practice-arena/DropdownBlankPassage';
import MultipleChoiceOptions from '../../practice-arena/MultipleChoiceOptions';
import ReorderParagraphBoards from '../../practice-arena/ReorderParagraphBoards';
import TypedBlankPassage from '../../practice-arena/TypedBlankPassage';
import PearsonWritingStage from './PearsonWritingStage';

const recorderButton = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:border-cyan-600 disabled:opacity-50 dark:border-zinc-700';
const previewMedia = 'max-h-[50dvh] w-full rounded-xl border border-theme-primary/35 bg-slate-50 object-contain dark:bg-zinc-950';

function MockVoiceRecorder({ taskSlug, secondsLeft, response, onChange, onBusy, disabled }) {
  const recording = useRef(null);
  const mounted = useRef(false);
  const [phase, setPhase] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; recording.current?.abort(); };
  }, []);

  async function stop() {
    const active = recording.current;
    if (!active) return;
    recording.current = null;
    setPhase('encoding');
    try {
      const result = await active.stop();
      if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
      if (!mounted.current) return;
      if (!result?.audioBase64) setMessage('No audio was captured. Check your microphone and try again.');
      else onChange({ audioBase64: result.audioBase64, audioMimeType: result.mimeType, durationSeconds: result.durationSeconds });
    } finally {
      if (mounted.current) { setPhase(''); onBusy(false); }
    }
  }

  async function start() {
    const nominal = { 'repeat-sentence': 15, 'answer-short-question': 10, 'summarize-group-discussion': 120 }[taskSlug] ?? 40;
    const maxSeconds = Math.min(nominal, secondsLeft == null ? nominal : secondsLeft - 2);
    if (maxSeconds < 1) return;
    setMessage('');
    setPhase('loading');
    onBusy(true);
    const controller = createVoiceRecorderController({ maxSeconds, onDeadline: stop });
    recording.current = controller;
    const { active } = await controller.start();
    if (!mounted.current) return;
    if (active) setPhase('recording');
    else {
      setPhase('');
      onBusy(false);
      setMessage('Microphone access is required to record your response.');
    }
  }

  return <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-zinc-700">
    <button type="button" className={recorderButton} disabled={disabled || phase === 'loading' || phase === 'encoding' || (secondsLeft !== null && secondsLeft <= 2 && !phase)}
      onClick={phase === 'recording' ? stop : start}>
      {phase === 'recording' ? <Square aria-hidden="true" className="size-4 text-rose-600" /> : <Mic aria-hidden="true" className="size-4" />}
      {phase === 'recording' ? 'Stop recording' : phase === 'loading' ? 'Connecting microphone…' :
        phase === 'encoding' ? 'Preparing audio…' : (response.audioBase64 || response.recordingUrl) ? 'Record again' : 'Record response'}
    </button>
    <p role="status" className="text-sm">{message || ((response.audioBase64 || response.recordingUrl) && !phase ? 'Recording captured.' : '')}</p>
    {response.recordingUrl && <audio controls preload="none" src={response.recordingUrl} className="max-w-full" />}
  </div>;
}

export default function PublishedMockQuestion({ question, response, onChange, onBusy, darkMode, track, secondsLeft, disabled, preview, renderAudio, mediaSupplement }) {
  const { audioUrl, videoUrl, imageUrl, passage, promptDocument, skill, taskSlug, editorMode } = question;
  const task = resolvePracticeTask(skill, taskSlug, track === 'core');
  const choices = response.selectedChoices ?? [];
  const blanks = response.blankSelections ?? {};
  const dropdownSelections = response.dropdownSelections ?? {};
  const updateBlanks = (key, previous) => (updater) => onChange({ [key]: updater(previous) });
  const highlighted = response.highlightedWords ?? [];
  const inlinePassage = question.dropdown || question.choices || editorMode === 'blanks-typed' || question.tokens;
  const editor = skill === 'writing' || ['summarize-spoken-text', 'write-from-dictation'].includes(taskSlug);
  const showResponses = !preview || Boolean(inlinePassage || question.options || question.paragraphs);
  return <div className={preview ? 'space-y-4 sm:space-y-5' : 'space-y-5'}>
    <p className={preview ? 'text-sm leading-6 font-semibold text-slate-700 sm:text-base dark:text-zinc-200' : 'text-sm font-semibold'}>{task.instruction}</p>
    {videoUrl ? <video controls playsInline src={videoUrl} className={preview ? previewMedia : 'max-h-72 w-full max-w-xl rounded-xl'} /> :
      audioUrl && (renderAudio?.(audioUrl) ?? <audio controls src={audioUrl} aria-label="Question audio" className="w-full max-w-xl" />)}
    {mediaSupplement}
    {imageUrl && <img src={imageUrl} alt="Question image" className={preview ? previewMedia : 'max-h-96 max-w-full rounded-xl object-contain'} />}
    {passage && !inlinePassage && taskSlug !== 'summarize-spoken-text' &&
      <QuestionPassage text={passage} document={promptDocument} className={preview ? 'text-base leading-7 sm:text-lg sm:leading-8' : 'whitespace-pre-wrap leading-relaxed'} />}
    {showResponses && <fieldset disabled={disabled} className="min-w-0 space-y-4">
      {!preview && skill === 'speaking' && <MockVoiceRecorder taskSlug={taskSlug} response={response} onChange={onChange}
        onBusy={onBusy} disabled={disabled} secondsLeft={secondsLeft} />}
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
    </fieldset>}
  </div>;
}
