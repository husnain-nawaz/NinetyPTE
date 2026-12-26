import { ApexPanelPageHeading } from './ApexPanelPagePin';
import AudioWaveformPlayer from '../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { getRequiredQuestionTrack, supportsBothQuestionTracks, supportsTrackSampleAnswers } from '../../backend/modules/question-bank/questionTracks.js';
import { dropdownQuestionError, passageBlankIds, readDropdownQuestion } from '../../backend/modules/question-bank/dropdownBlanks.js';
import { dragDropQuestionError, getDragDropDistractors, readDragDropQuestion } from '../../backend/modules/question-bank/dragDropBlanks.js';
import {
  buildTypedBlanksTranscript,
  readTypedBlanksQuestion,
  typedBlanksQuestionError,
} from '../../backend/modules/question-bank/typedBlanks.js';
import {
  buildHiwSpokenTranscript,
  highlightIncorrectQuestionError,
  isHighlightIncorrectTask,
  normalizeHiwWord,
  readHighlightIncorrectQuestion,
  splitHiwToken,
  tokenizeHiwPassage,
} from '../../backend/modules/question-bank/highlightIncorrect.js';
import {
  isWriteFromDictationTask,
  readWriteFromDictationQuestion,
  writeFromDictationQuestionError,
} from '../../backend/modules/question-bank/writeFromDictation.js';
import {
  getListeningChoiceStem,
  isHighlightCorrectSummary,
  isListeningChoiceWithStem,
  isListeningMultipleChoice,
  isReadingChoice,
  isSelectMissingWord,
  isStemlessListeningChoice,
  MCQ_OPTION_IDS,
  mcqOptionsError,
} from '../../backend/modules/question-bank/mcqOptions.js';
import {
  MIN_REORDER_PARAGRAPHS,
  REORDER_PARAGRAPH_IDS,
  getCorrectParagraphIds,
  getReorderParagraphs,
  reorderQuestionError,
} from '../../backend/modules/question-bank/reorderParagraphs.js';
import {
  getEssayDisplayTitle,
  getEssayQuestionText,
  getEssayTitleFromQuestion,
  isWriteEssayTask,
} from '../../backend/modules/question-bank/essayQuestion.js';
import { getEssaySamples, MAX_ESSAY_SAMPLES } from '../../backend/modules/question-bank/essaySamples.js';
import { getScoringRule } from '../../backend/shared/scoring/index.js';
import { DESCRIBE_IMAGE_CATEGORIES, getOptionalQuestionMediaTypes } from '../../backend/modules/question-bank/questionVisuals.js';
import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Unlink2,
  Upload,
  Video,
} from 'lucide-react';
import { findPracticeTaskMeta, QUESTION_TRACK_LABELS as TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { formatQuestionReference } from '../../backend/shared/questionReference.js';
import { getPredictionCalendar, normalizePredictionMonth } from '../../backend/shared/predictionCalendar.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../frontend/src/notifications';
import FileManagerPicker from '../plugins/file-manager/FileManagerPicker';
import QuestionTrackSelect from './QuestionTrackSelect';
import QuestionModuleExportButton from './question-bank/export/QuestionModuleExportButton';
import QuestionRecycleBin from './question-bank/QuestionRecycleBin';
import SavedQuestionsTable from './question-bank/SavedQuestionsTable';
import useSavedQuestions from './question-bank/useSavedQuestions';
import useSuccessNotice from './useSuccessNotice';
import {
  deleteTrackQuestion,
  fetchTrackQuestions,
  generateQuestionVoiceAudio,
  inheritCoreQuestions,
  saveTrackQuestion,
  unlinkCoreQuestion,
  uploadMediaFile,
} from '../services/apexPanelApi';

const QuestionPassageEditor = lazy(() => import('../plugins/tiptap/QuestionPassageEditor'));

const AI_VOICE_AGENTS = [
  { id: 'female-uk', label: 'Female (UK) — Sonia' },
  { id: 'male-uk', label: 'Male (UK) — Ryan' },
  { id: 'female-us', label: 'Female (US) — Jenny' },
  { id: 'male-us', label: 'Male (US) — Andrew' },
  { id: 'female-au', label: 'Female (AU) — Natasha' },
  { id: 'female-in', label: 'Female (IN) — Neerja' },
  { id: 'male-in', label: 'Male (IN) — Prabhat' },
];

const DEFAULT_MCQ = MCQ_OPTION_IDS.slice(0, 4).map(id => ({ id, label: '', correct: false }));

function createReorderDraft(modelAnswer, isDraft = false) {
  const draft = modelAnswer?.reorderParagraphs;
  if (isDraft && Array.isArray(draft) && draft.length >= MIN_REORDER_PARAGRAPHS &&
      draft.length <= REORDER_PARAGRAPH_IDS.length && draft.every((paragraph) =>
        typeof paragraph?.id === 'string' && typeof paragraph.text === 'string' && Number.isInteger(paragraph.correctOrder))) {
    return draft;
  }
  const saved = getReorderParagraphs(modelAnswer);
  const correctIds = getCorrectParagraphIds(saved);
  const paragraphs = saved.map(({ id, text }) => ({ id, text, correctOrder: correctIds.indexOf(id) + 1 }));
  const boxCount = paragraphs.length ? MIN_REORDER_PARAGRAPHS : 4;
  for (const id of REORDER_PARAGRAPH_IDS) {
    if (paragraphs.length >= boxCount) break;
    if (!correctIds.includes(id)) paragraphs.push({ id, text: '', correctOrder: paragraphs.length + 1 });
  }
  return paragraphs;
}

function getReorderDraftLabels(paragraphs) {
  const ids = new Set(paragraphs.map(({ id }) => id));
  const availableLetters = REORDER_PARAGRAPH_IDS.filter((letter) => !ids.has(letter));
  return new Map(paragraphs.map(({ id }) => [id, REORDER_PARAGRAPH_IDS.includes(id) ? id : availableLetters.shift() ?? id]));
}

function updateReorderAnswer(form, value) {
  const answer = value.toUpperCase().replace(/[\s,]+/g, '');
  const labels = getReorderDraftLabels(form.reorderParagraphs);
  const ranks = new Map(Array.from(answer, (label, index) => [label, index + 1]));
  if (answer.length !== labels.size || ranks.size !== labels.size || [...labels.values()].some((label) => !ranks.has(label))) {
    return { ...form, reorderAnswerDraft: answer };
  }
  return {
    ...form,
    reorderAnswerDraft: null,
    reorderParagraphs: form.reorderParagraphs.map((paragraph) => ({
      ...paragraph,
      correctOrder: ranks.get(labels.get(paragraph.id)),
    })),
  };
}

const EMPTY_FILTERS = {
  search: '', difficulty: '', status: '', prediction: '', questionView: '',
  dateOrder: 'newest', dateFrom: '', dateThrough: '',
};

function createEmptyFormState() {
  return {
    id: null,
    questionCode: '',
    pendingQuestionCode: '',
    track: null,
    tracks: [],
    inheritedByCore: false,
    coreLinkDraft: false,
    coreInRecycleBin: false,
    publishToBoth: false,
    isActive: false,
    title: '',
    difficulty: '',
    isPrediction: false,
    predictionMonth: '',
    promptText: '',
    promptDocument: null,
    transcriptText: '',
    transcriptDocument: null,
    audioUrl: '',
    audioMode: 'upload', // 'upload' | 'ai-agent'
    voiceAgent: 'female-uk',
    imageUrl: '',
    imageType: '',
    videoUrl: '',
    mediaAssetId: null,
    mcqOptions: DEFAULT_MCQ.map((o) => ({ ...o })),
    mcqStem: '',
    reorderParagraphs: createReorderDraft(),
    reorderAnswerDraft: null,
    blanksAnswersCsv: '',
    blanksChoicesCsv: '',
    dropdownDrafts: {},
    dragDropAnswers: {},
    hiwTargets: [],
    incorrectWordsCsv: '',
    shortAnswersText: '',
    sampleAnswer: '',
    academicSampleAnswer: '',
    coreSampleAnswer: '',
    sampleAnswerMetadata: {},
    sampleResponses: [],
  };
}

function parseShortAnswersList(raw = '') {
  const seen = new Set();
  const result = [];
  for (const part of String(raw || '').split(/[/\n,;]+/)) {
    const clean = part.trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

/**
 * ApexPanel practice question manager for adding questions, uploading audio and images,
 * editing, and deleting track-specific questions stored in `qAcad` and `qCore`.
 */
const VISUAL_ATTACHMENTS = {
  image: { field: 'imageUrl', type: 'Image', accept: 'image/*', icon: ImageIcon },
  video: { field: 'videoUrl', type: 'Video', accept: 'video/mp4,video/webm,.mp4,.webm', icon: Video },
};

function VisualAttachment({
  purpose,
  title,
  url,
  darkMode,
  inputClass,
  busy,
  uploading,
  lockedReason = '',
  onOpenFileManager,
  onUpload,
  onChange,
  onRequestRemove,
}) {
  const { type, accept, icon: Icon } = VISUAL_ATTACHMENTS[purpose];
  const disabled = busy || Boolean(lockedReason);
  return (
    <div className={`space-y-2.5 rounded-xl border p-3.5 transition ${darkMode ? 'border-zinc-800 bg-[#0d0f12]' : 'border-slate-200 bg-slate-50'} ${lockedReason ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`qb-${purpose}-url`} className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-400">
          <Icon className="size-3.5" /> {title}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled} onClick={onOpenFileManager}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 px-3 py-1.5 text-[11px] font-bold text-cyan-600 hover:bg-cyan-500/10 disabled:opacity-50 disabled:cursor-not-allowed dark:text-cyan-400">
            <FolderOpen aria-hidden="true" className="size-3.5" /> Choose from File Manager
          </button>
          <label className={`inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-bold text-white ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-cyan-600'}`}>
            <Upload className="size-3.5" /> {uploading ? 'Uploading...' : `Upload ${type}`}
            <input type="file" accept={accept} className="sr-only" disabled={disabled} onChange={onUpload} />
          </label>
        </div>
      </div>
      {lockedReason && (
        <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">{lockedReason}</p>
      )}
      <input id={`qb-${purpose}-url`} type="text" value={url} maxLength={512} disabled={Boolean(lockedReason)}
        onChange={(event) => onChange(event.target.value)}
        placeholder={purpose === 'video' ? 'Stored video URL or direct HTTPS video URL' : 'Uploaded image URL or direct image URL'}
        className={`${inputClass} disabled:cursor-not-allowed`} />
      {url.trim() && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-zinc-700 dark:bg-[#14171c]">
          {purpose === 'video' ? (
            <video src={url} aria-label="Question video preview" controls playsInline preload="metadata" className="max-h-48 min-w-0 rounded bg-black" />
          ) : (
            <img src={url} alt="Question image preview" className="max-h-36 min-w-0 w-auto rounded bg-white object-contain" />
          )}
          <button type="button" onClick={() => onRequestRemove ? onRequestRemove() : onChange('')} aria-label={`Remove ${type.toLowerCase()}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-50">
            <Trash2 className="size-3.5" /> Remove
          </button>
        </div>
      )}
    </div>
  );
}

export default function QuestionBankManager({ darkMode, skill, taskSlug, track, onSelectTrack, onDataChanged, canDelete, canExport }) {
  const taskMeta = useMemo(() => findPracticeTaskMeta(skill, taskSlug), [skill, taskSlug]);
  const [searchParams, setSearchParams] = useSearchParams();
  const requiredTrack = getRequiredQuestionTrack(skill, taskSlug);
  const questionCodeFilter = searchParams.get('questionCode') || '';
  const requestedEdit = searchParams.get('editQuestion');
  const allTasks = searchParams.get('questionScope') === 'all';
  const savedQuestionsRef = useRef(null);
  const lastFocusedQuestion = useRef(null);
  const editorRef = useRef(null);
  const errorRef = useRef(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const savedQuestions = useSavedQuestions({
    track,
    skill: allTasks ? undefined : skill,
    taskSlug: allTasks ? undefined : taskSlug,
    questionCode: questionCodeFilter,
    ...filters,
    search: filters.search.trim(),
  });
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaPicker, setMediaPicker] = useState(null);
  const [generatingVoice, setGeneratingVoice] = useState(false);
  const [statusMessage, setStatusMessage] = useSuccessNotice();
  const [errorMessage, setErrorMessage] = useState('');
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [pendingQuestionAction, setPendingQuestionAction] = useState(null);
  const confirmingQuestionAction = useRef(false);
  const [deletingItem, setDeletingItem] = useState(false);
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [pendingFieldRemove, setPendingFieldRemove] = useState(null);
  const [form, setForm] = useState(() => createEmptyFormState());
  const [passageEditorRevision, setPassageEditorRevision] = useState(0);
  const resetForm = () => {
    setForm(createEmptyFormState());
    setPassageEditorRevision((revision) => revision + 1);
  };
  const closeEditor = () => {
    resetForm();
    setEditorOpen(false);
  };
  const clearQuestionCode = () => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    next.delete('questionCode');
    return next;
  });
  const mediaBusy = uploadingMedia || generatingVoice;
  const questionActionBusy = saving || deletingItem || mediaBusy;
  const saveTrack = requiredTrack || form.track || track;
  const otherTrack = saveTrack === 'academic' ? 'core' : 'academic';
  const isDescribeImage = skill === 'speaking' && taskSlug === 'describe-image';
  const isWriteEssay = isWriteEssayTask(skill, taskSlug);
  const isReorder = taskMeta.editorMode === 'reorder';
  const reorderLabels = isReorder ? getReorderDraftLabels(form.reorderParagraphs) : null;
  const reorderAnswer = isReorder
    ? form.reorderAnswerDraft ?? getCorrectParagraphIds(form.reorderParagraphs).map((id) => reorderLabels.get(id)).join('')
    : '';
  const reorderAnswerHint = isReorder ? `Use each paragraph letter once (${[...reorderLabels.values()].join(', ')}).` : '';
  const invalidReorderAnswer = isReorder && form.reorderAnswerDraft !== null;
  const isDropdown = taskMeta?.editorMode === 'blanks-dropdown';
  const isDragDrop = taskMeta.editorMode === 'blanks-dragdrop';
  const isTypedBlanks = taskMeta.editorMode === 'blanks-typed';
  const singleChoice = taskMeta.editorMode === 'mcq-single';
  const isChoiceTask = singleChoice || taskMeta.editorMode === 'mcq-multi';
  const readingChoice = isReadingChoice(skill, taskSlug);
  const listeningMultipleChoice = isListeningMultipleChoice(skill, taskSlug);
  const listeningChoiceWithStem = isListeningChoiceWithStem(skill, taskSlug);
  const isHighlightSummary = isHighlightCorrectSummary(skill, taskSlug);
  const isMissingWord = isSelectMissingWord(skill, taskSlug);
  const isStemlessChoice = isStemlessListeningChoice(skill, taskSlug);
  const hasRichAudioTranscript = listeningChoiceWithStem || isStemlessChoice;
  const hasChoiceStem = readingChoice || listeningChoiceWithStem;
  const usesVoiceAgentAudio = taskMeta.supportsAudio && !listeningMultipleChoice && form.audioMode === 'ai-agent';
  const ChoiceInput = hasChoiceStem || isHighlightSummary ? 'textarea' : 'input';
  const filledOptions = form.mcqOptions.filter(option => option.label.trim());
  const addParagraph = () => setForm((prev) => {
    const paragraphs = prev.reorderParagraphs;
    const id = REORDER_PARAGRAPH_IDS.find((letter) => !paragraphs.some((paragraph) => paragraph.id === letter));
    if (!id || paragraphs.length >= REORDER_PARAGRAPH_IDS.length) return prev;
    return { ...prev, reorderAnswerDraft: null, reorderParagraphs: [...paragraphs, { id, text: '', correctOrder: paragraphs.length + 1 }] };
  });
  const removeParagraph = (box) => setForm((prev) => {
    if (prev.reorderParagraphs.length <= MIN_REORDER_PARAGRAPHS) return prev;
    const paragraphs = prev.reorderParagraphs.filter(({ id }) => id !== box.id).map((paragraph) => ({
      ...paragraph,
      correctOrder: paragraph.correctOrder - Number(paragraph.correctOrder > box.correctOrder),
    }));
    return { ...prev, reorderAnswerDraft: null, reorderParagraphs: paragraphs };
  });
  const addChoice = () => setForm(prev => {
    const id = MCQ_OPTION_IDS.find(letter => !prev.mcqOptions.some(option => option.id === letter));
    if (!id || prev.mcqOptions.length >= MCQ_OPTION_IDS.length) return prev;
    const options = [...prev.mcqOptions];
    const nextIndex = options.findIndex(option => option.id > id);
    options.splice(nextIndex === -1 ? options.length : nextIndex, 0, { id, label: '', correct: false });
    return { ...prev, mcqOptions: options };
  });
  const blankIds = isDropdown || isDragDrop || isTypedBlanks ? [...new Set(passageBlankIds(form.promptText))] : [];
  let nextBlankId = 1;
  const blankDrafts = isDragDrop || isTypedBlanks ? form.dragDropAnswers : form.dropdownDrafts;
  while (blankIds.includes(String(nextBlankId)) || Object.hasOwn(blankDrafts, nextBlankId)) nextBlankId++;
  const dropdownBlanks = blankIds.map(id => {
    const draft = form.dropdownDrafts[id];
    const options = (draft?.choices || '').split('\n').map(choice => choice.trim()).filter(Boolean);
    return { id, options, answer: draft?.answer || '' };
  });
  const updateBlank = (id, field, value) => setForm(prev => ({
    ...prev,
    dropdownDrafts: { ...prev.dropdownDrafts, [id]: { ...prev.dropdownDrafts[id], [field]: value } },
  }));
  const dragDropAnswers = isDragDrop ? blankIds.map((id) => form.dragDropAnswers[id]?.trim() || '') : [];
  const typedBlankAnswers = isTypedBlanks ? blankIds.map((id) => form.dragDropAnswers[id]?.trim() || '') : [];
  const isHighlightIncorrect = isHighlightIncorrectTask(skill, taskSlug) || taskMeta.editorMode === 'highlight-incorrect';
  const isWfd = isWriteFromDictationTask(skill, taskSlug);
  const hiwTokens = isHighlightIncorrect ? tokenizeHiwPassage(form.promptText) : [];
  const isSituation = skill === 'speaking' && taskSlug === 'respond-to-a-situation';
  const isShortAnswer = skill === 'speaking' && taskSlug === 'answer-short-question';
  const hasAiSample = Boolean(getScoringRule(saveTrack, skill, taskSlug)?.sample);
  const hasTrackSamples = !hasAiSample && supportsTrackSampleAnswers(skill, taskSlug);
  const audioScript = isSituation
    ? form.promptText
    : form.transcriptText ||
      (isWfd
        ? ''
        : isTypedBlanks
          ? buildTypedBlanksTranscript(form.promptText, typedBlankAnswers)
          : isHighlightIncorrect
            ? buildHiwSpokenTranscript(hiwTokens, form.hiwTargets)
            : form.promptText);
  const parsedShortAnswers = useMemo(() => parseShortAnswersList(form.shortAnswersText), [form.shortAnswersText]);
  const supportsBothTracks = supportsBothQuestionTracks(skill, taskSlug);
  const alreadyInBothTracks = form.tracks.length === 2;
  const publishToBoth = supportsBothTracks && !form.inheritedByCore && !form.coreInRecycleBin && (alreadyInBothTracks || form.publishToBoth);
  const showAcademicSample = saveTrack === 'academic' || publishToBoth;
  const sharedMedia = publishToBoth || form.inheritedByCore;
  const mediaScope = `${skill}/${taskSlug}/${sharedMedia ? 'linked' : saveTrack}`;
  const supportsOptionalVisuals = Boolean(getOptionalQuestionMediaTypes(skill, taskSlug));
  const visualPurposes = supportsOptionalVisuals ? ['image', 'video'] : taskMeta.supportsImage ? ['image'] : [];

  useEffect(() => {
    if (!questionCodeFilter) {
      lastFocusedQuestion.current = null;
      return;
    }
    const target = `${track}:${questionCodeFilter}`;
    if (lastFocusedQuestion.current === target || !savedQuestions.items?.some((item) => item.track === track && item.questionCode === questionCodeFilter)) return;
    lastFocusedQuestion.current = target;
    savedQuestionsRef.current?.scrollIntoView({ block: 'start' });
  }, [savedQuestions.items, questionCodeFilter, track]);

  useEffect(() => {
    if (editorOpen) editorRef.current?.focus();
  }, [editorOpen, passageEditorRevision]);

  useEffect(() => {
    if (editorOpen && errorMessage) errorRef.current?.focus();
  }, [editorOpen, errorMessage]);

  const setVisualUrl = (purpose, url, mediaAssetId = null) => {
    const { field } = VISUAL_ATTACHMENTS[purpose];
    const hasValue = Boolean(String(url || '').trim());
    setForm((prev) => ({
      ...prev,
      [field]: url,
      ...(supportsOptionalVisuals && hasValue
        ? purpose === 'image'
          ? { videoUrl: '' }
          : { imageUrl: '' }
        : {}),
      ...(purpose === 'image' && taskMeta.supportsImage ? { mediaAssetId } : {}),
    }));
  };

  const attachMedia = (item, purpose) => {
    if (purpose === 'image' || purpose === 'video') {
      setVisualUrl(purpose, item.fileUrl, item.id);
      return;
    }
    setForm((prev) => ({
      ...prev,
      mediaAssetId: item.id,
      audioUrl: item.fileUrl,
      audioMode: 'upload',
    }));
  };

  const openMediaPicker = (purpose) => {
    setErrorMessage('');
    setMediaPicker(purpose);
  };

  const requestQuestionAction = (action) => {
    if (questionActionBusy || pendingQuestionAction || deleteConfirmTarget || pendingFieldRemove) return;
    setPendingQuestionAction(action);
  };

  const confirmQuestionAction = async () => {
    if (!pendingQuestionAction || questionActionBusy || confirmingQuestionAction.current) return;
    confirmingQuestionAction.current = true;
    try {
      await pendingQuestionAction.onConfirm();
    } finally {
      confirmingQuestionAction.current = false;
      setPendingQuestionAction(null);
    }
  };

  const handleFileUpload = async (file, purpose) => {
    if (!file) return;
    setUploadingMedia(true);
    setErrorMessage('');
    try {
      const uploaded = await uploadMediaFile(file, {
        purpose,
        transcriptText: purpose === 'question_audio' ? audioScript : '',
        scope: mediaScope,
      });
      attachMedia(uploaded, purpose);
      setMediaPicker(null);
      setStatusMessage(uploaded.reused ? `Reused the saved copy of ${file.name}.` : `Uploaded and attached ${file.name}.`);
    } catch (err) {
      setErrorMessage(err.message || 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const requestMediaUpload = (file, purpose) => {
    if (!file) return;
    requestQuestionAction({
      title: 'Upload question media?',
      message: `Save this file in the ${taskMeta.title} folder for ${sharedMedia ? 'Linked Academic & Core' : TRACK_LABELS[saveTrack]} and attach it to the question?`,
      itemLabel: file.name,
      confirmLabel: 'Yes, Upload',
      busyLabel: 'Uploading…',
      confirmIcon: Upload,
      onConfirm: () => handleFileUpload(file, purpose),
    });
  };

  const handleMediaInput = (event, purpose) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    requestMediaUpload(file, purpose);
  };

  const handleGenerateAgentAudio = async () => {
    const scriptText = audioScript.trim();
    if (!scriptText) {
      setErrorMessage('Please enter the Spoken Transcript / Sentence text first so the Voice Agent can speak it.');
      return null;
    }
    setGeneratingVoice(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const created = await generateQuestionVoiceAudio({
        text: scriptText,
        voiceId: form.voiceAgent || 'female-uk',
        scope: mediaScope,
      });
      setForm((prev) => ({
        ...prev,
        audioUrl: created.fileUrl,
        mediaAssetId: created.id,
      }));
      const agentLabel = AI_VOICE_AGENTS.find((a) => a.id === form.voiceAgent)?.label || form.voiceAgent;
      setStatusMessage(created.reused ? 'Reused previously generated audio.' : `Generated and attached audio with ${agentLabel}.`);
      return created;
    } catch (err) {
      setErrorMessage(err.message || 'Failed to generate AI voice agent audio.');
      return null;
    } finally {
      setGeneratingVoice(false);
    }
  };

  const requestAgentAudio = () => {
    if (!audioScript.trim()) {
      setErrorMessage('Please enter the Spoken Transcript / Sentence text first so the Voice Agent can speak it.');
      return;
    }
    requestQuestionAction({
      title: 'Generate question audio?',
      message: 'Generate and save audio from the current script using the selected voice agent?',
      itemLabel: AI_VOICE_AGENTS.find(({ id }) => id === form.voiceAgent)?.label,
      confirmLabel: 'Yes, Generate',
      busyLabel: 'Generating…',
      confirmIcon: Sparkles,
      onConfirm: handleGenerateAgentAudio,
    });
  };

  const buildModelAnswerPayload = (publish) => {
    const mode = taskMeta.editorMode;
    const voiceMeta = usesVoiceAgentAudio && form.voiceAgent ? { voiceAgent: form.voiceAgent } : {};
    if (isChoiceTask) {
      return {
        ...voiceMeta,
        mcqOptions: publish ? filledOptions : form.mcqOptions,
        ...(hasChoiceStem && { stem: form.mcqStem.trim() }),
        ...(hasRichAudioTranscript && form.transcriptText.trim() && form.transcriptDocument && {
          transcriptDocument: form.transcriptDocument,
        }),
        ...(!listeningMultipleChoice && !isStemlessChoice && { sampleAnswer: form.sampleAnswer || undefined }),
      };
    }
    if (isReorder) return {
      reorderParagraphs: form.reorderParagraphs,
      ...(!publish && form.reorderAnswerDraft !== null && { reorderAnswerDraft: form.reorderAnswerDraft }),
    };
    if (isDropdown) return { dropdownBlanks, answers: dropdownBlanks.map(blank => blank.answer) };
    if (isTypedBlanks) {
      return { ...voiceMeta, answers: typedBlankAnswers, typedBlanksAnswers: typedBlankAnswers };
    }
    if (isDragDrop) {
      const extras = form.blanksChoicesCsv
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      return { dragDropWordBank: { answers: dragDropAnswers, choices: [...dragDropAnswers, ...extras] } };
    }
    if (isHighlightIncorrect) {
      const targets = [...form.hiwTargets].sort((a, b) => a.index - b.index);
      const incorrect = targets.map((t) => normalizeHiwWord(t.wrong)).filter(Boolean);
      return targets.length
        ? {
            ...voiceMeta,
            highlightIncorrectWords: {
              text: form.promptText,
              incorrect,
              targets,
            },
          }
        : Object.keys(voiceMeta).length
          ? voiceMeta
          : null;
    }
    if (mode === 'short-answer') {
      return parsedShortAnswers.length
        ? { ...voiceMeta, acceptedAnswers: parsedShortAnswers, sampleAnswer: parsedShortAnswers.join(' / ') }
        : Object.keys(voiceMeta).length
          ? voiceMeta
          : null;
    }
    if (isWfd) {
      const sentence = form.transcriptText.trim();
      return sentence || Object.keys(voiceMeta).length
        ? { ...voiceMeta, ...(sentence && { referenceSentence: sentence }) }
        : null;
    }
    if (hasAiSample) {
      const modelAnswer = { ...form.sampleAnswerMetadata, ...voiceMeta };
      return Object.keys(modelAnswer).length ? modelAnswer : null;
    }
    if (hasTrackSamples) {
      const coreSampleAnswer = form.coreSampleAnswer.trim();
      const sampleAnswer = showAcademicSample ? form.academicSampleAnswer.trim() : coreSampleAnswer;
      const modelAnswer = {
        ...form.sampleAnswerMetadata,
        ...voiceMeta,
        ...(sampleAnswer && { sampleAnswer }),
        ...(showAcademicSample && { coreSampleAnswer: coreSampleAnswer || null }),
      };
      return Object.keys(modelAnswer).length ? modelAnswer : null;
    }
    if (isWriteEssay || form.sampleAnswer.trim() || Object.keys(voiceMeta).length) {
      return {
        ...voiceMeta,
        ...(isWriteEssay && { sampleResponses: getEssaySamples(form.sampleResponses) }),
        ...(form.sampleAnswer.trim() ? { sampleAnswer: form.sampleAnswer.trim() } : {}),
      };
    }
    return null;
  };

  const getPublishIssue = ({ promptText, spokenScript, questionVideoUrl }) => {
    if (isWriteEssay ? !promptText : !form.title.trim()) {
      return isWriteEssay ? 'Enter the essay question students will answer.' : 'Question title is required.';
    }
    if (taskMeta.supportsImage && !form.imageUrl.trim()) {
      return 'Please upload or provide an image for Describe Image.';
    }
    if (isSituation && !form.promptText.trim()) {
      return 'Enter the situation students will read.';
    }
    if (form.imageUrl.trim() && questionVideoUrl) {
      return 'Choose one visual attachment, either an image or a video.';
    }
    if (taskMeta.supportsAudio && !questionVideoUrl) {
      if (!usesVoiceAgentAudio && !form.audioUrl.trim()) {
        return listeningMultipleChoice ? 'Attach the question audio.' : 'Please upload an audio file or switch to AI Voice Agent from Text.';
      }
      if (usesVoiceAgentAudio && !spokenScript) {
        return 'Please enter spoken script/transcript text for the Voice Agent audio.';
      }
    }
    if (isShortAnswer && !parsedShortAnswers.length) {
      return 'Please enter at least one accepted short answer (e.g. Fork, Table fork).';
    }
    if (!isReorder && !taskMeta.supportsImage && !taskMeta.supportsAudio && !promptText) {
      return 'Please enter the question passage or prompt text before publishing.';
    }
    if (isChoiceTask) {
      if (hasChoiceStem && !form.mcqStem.trim()) {
        return 'Enter the question shown above the answer options.';
      }
      if (form.mcqOptions.some((option) => option.correct && !option.label.trim())) {
        return 'Enter text for each option marked as correct.';
      }
      return mcqOptionsError(filledOptions, singleChoice, {
        requireLetterIds: hasRichAudioTranscript,
      });
    }
    if (isReorder) return invalidReorderAnswer ? reorderAnswerHint : reorderQuestionError(form.reorderParagraphs);
    if (isDropdown) return dropdownQuestionError(form.promptText, dropdownBlanks);
    if (isDragDrop) return dragDropQuestionError({ text: promptText, answers: dragDropAnswers });
    if (isTypedBlanks) return typedBlanksQuestionError({ text: promptText, answers: typedBlankAnswers });
    if (isHighlightIncorrect) {
      return highlightIncorrectQuestionError({
        text: promptText,
        targets: form.hiwTargets,
        incorrect: form.hiwTargets.map((t) => t.wrong),
      });
    }
    return isWfd ? writeFromDictationQuestionError({ sentence: form.transcriptText }) : '';
  };

  const requestSave = (publish) => {
    const promptText = isReorder ? '' : form.promptText.trim();
    const spokenScript = audioScript.trim();
    const questionVideoUrl = supportsOptionalVisuals ? form.videoUrl.trim() : '';
    if (publish) {
      const issue = getPublishIssue({ promptText, spokenScript, questionVideoUrl });
      if (issue) {
        setErrorMessage(issue);
        return;
      }
      if (!editorRef.current?.reportValidity()) return;
    }

    const sharedPractice = publishToBoth || (form.inheritedByCore && !form.coreLinkDraft);
    const sharedDraft = !publish && !form.isActive && form.coreLinkDraft;
    const destination = sharedPractice || sharedDraft ? 'PTE Academic and PTE Core' : TRACK_LABELS[saveTrack];
    const title = form.title.trim() || (isWriteEssay ? getEssayTitleFromQuestion(promptText) : '');
    const generatesAudio = publish && usesVoiceAgentAudio && !form.audioUrl.trim() && spokenScript;
    const action = publish
      ? {
        title: form.isActive ? 'Update published question?' : 'Publish question?',
        message: `Make these question details available in ${destination} practice?${generatesAudio ? ' This also generates and saves question audio.' : ''}`,
        confirmLabel: form.isActive ? 'Yes, Update' : 'Yes, Publish',
        busyLabel: form.isActive ? 'Updating…' : 'Publishing…',
      }
      : form.isActive
        ? {
          title: 'Unpublish to draft?',
          message: `Remove this question from ${destination} practice and save it as a draft?`,
          confirmLabel: 'Yes, Unpublish',
          busyLabel: 'Unpublishing…',
        }
        : {
          title: 'Save question draft?',
          message: `Save this question as a draft in ${destination}?`,
          confirmLabel: 'Yes, Save Draft',
          busyLabel: 'Saving…',
        };
    requestQuestionAction({
      ...action,
      itemLabel: title || 'Untitled draft',
      confirmIcon: Check,
      onConfirm: () => saveQuestion(publish, { title, promptText, spokenScript, questionVideoUrl }),
    });
  };

  const saveQuestion = async (publish, { title, promptText, spokenScript, questionVideoUrl }) => {
    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      let resolvedAudioUrl = form.audioUrl.trim();
      let resolvedMediaAssetId = form.mediaAssetId || null;

      if (publish && usesVoiceAgentAudio && !resolvedAudioUrl && spokenScript) {
        const created = await handleGenerateAgentAudio();
        if (!created?.fileUrl) return;
        resolvedAudioUrl = created.fileUrl;
        resolvedMediaAssetId = created.id || resolvedMediaAssetId;
      }

      let questionCode = form.questionCode || form.pendingQuestionCode;
      if (!questionCode) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const prefix = publishToBoth ? 'BOTH' : `${saveTrack.toUpperCase().slice(0, 4)}-${taskSlug.toUpperCase().slice(0, 8)}`;
        questionCode = `${prefix}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
        setForm((prev) => ({ ...prev, pendingQuestionCode: questionCode }));
      }

      const saved = await saveTrackQuestion(saveTrack, {
        questionCode: questionCode || undefined,
        publishToBoth,
        skill,
        taskSlug,
        title,
        promptText: hasRichAudioTranscript ? null : isWfd ? (form.transcriptText.trim() || null) : promptText ? (isWriteEssay ? promptText : form.promptText) : null,
        promptDocument: hasRichAudioTranscript || isWfd ? null : promptText ? form.promptDocument : null,
        transcriptText: isSituation
          ? form.promptText
          : (form.transcriptText.trim() ||
              (publish && isTypedBlanks
                ? buildTypedBlanksTranscript(form.promptText, typedBlankAnswers)
                : publish && isHighlightIncorrect
                  ? buildHiwSpokenTranscript(hiwTokens, form.hiwTargets)
                  : '') ||
              null),
        mediaAssetId: resolvedMediaAssetId,
        audioUrl: resolvedAudioUrl || null,
        imageUrl: isSituation || isShortAnswer ? null : form.imageUrl.trim() || null,
        ...(isDescribeImage && { imageType: form.imageType || null }),
        videoUrl: isShortAnswer ? null : questionVideoUrl || null,
        modelAnswer: buildModelAnswerPayload(publish),
        difficulty: form.difficulty || null,
        isPrediction: form.isPrediction,
        isActive: publish,
        predictionMonth: form.isPrediction ? form.predictionMonth || null : null,
      });

      const savedTrack = saved.track || saveTrack;
      const destination = publishToBoth || (saved.inheritedByCore && !saved.coreInRecycleBin && (!publish || !saved.coreLinkDraft))
        ? 'PTE Academic and PTE Core' : TRACK_LABELS[savedTrack];
      const name = saved.title || 'Untitled draft';
      const reference = formatQuestionReference({ ...saved, skill, taskSlug });
      const confirmation = `${publish ? 'Published' : 'Saved draft'} "${name}"${reference ? ` (${reference})` : ''} to ${destination}.`;
      setStatusMessage(confirmation);
      const notifySave = form.questionCode ? notify.updated : notify.created;
      notifySave(confirmation, { recordAdmin: true, section: 'Question Bank' });
      closeEditor();
      if (!form.questionCode) setFilters(EMPTY_FILTERS);
      if (savedTrack !== track || (!form.questionCode && questionCodeFilter)) {
        setSearchParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete('questionCode');
          next.set('track', savedTrack);
          return next;
        });
      }
      savedQuestions.refresh(form.questionCode ? undefined : 1);
      onDataChanged?.();
    } catch (err) {
      const message = err.message || 'Unable to save question.';
      setErrorMessage(publishToBoth ? `${message} Retry to finish saving it to both tracks.` : message);
      notify.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditItem = (item) => {
    if (item.inheritedByCore && item.track === 'core') {
      setErrorMessage('Open the Academic source to edit this question.');
      return;
    }
    setEditorOpen(true);
    setErrorMessage('');
    setStatusMessage('');
    setPassageEditorRevision((revision) => revision + 1);
    const ma = item.modelAnswer || {};
    const { voiceAgent, ...storedModelAnswer } = ma;
    const { sampleAnswer, coreSampleAnswer, ...sampleAnswerMetadata } = storedModelAnswer;
    const itemTrack = item.track || track;
    const sharedSample = item.inheritedByCore || item.tracks?.length === 2;
    const legacyAcademicSample = itemTrack === 'academic' || sharedSample ? sampleAnswer : '';
    const legacyCoreSample = itemTrack === 'core' || sharedSample ? sampleAnswer : '';
    const isDraft = item.isActive === false;
    const dropdown = isDropdown ? readDropdownQuestion(item.promptText || '', ma) : null;
    const dragDrop = isDragDrop ? readDragDropQuestion(item.promptText || '', ma) : null;
    const typedBlanks = isTypedBlanks ? readTypedBlanksQuestion(item.promptText || '', ma) : null;
    const blankMarkerIds = dragDrop
      ? passageBlankIds(dragDrop.text)
      : typedBlanks
        ? passageBlankIds(typedBlanks.text)
        : [];
    const markedPassage = dropdown?.text ?? dragDrop?.text ?? typedBlanks?.text;
    const essayQuestion = isWriteEssay ? getEssayQuestionText(item) : '';
    const answersList =
      dragDrop?.answers ?? typedBlanks?.answers ?? ma.answers ?? ma.typedBlanksAnswers ?? [];
    const extrasList = dragDrop ? getDragDropDistractors(dragDrop) : [];
    const hiwParsed = isHighlightIncorrect ? readHighlightIncorrectQuestion(item.promptText || '', ma) : null;
    const wfdParsed = isWfd ? readWriteFromDictationQuestion(item) : null;
    setForm({
      ...createEmptyFormState(),
      id: item.id,
      questionCode: item.questionCode || '',
      track: itemTrack,
      tracks: item.tracks || [itemTrack],
      inheritedByCore: Boolean(item.inheritedByCore),
      coreLinkDraft: Boolean(item.coreLinkDraft),
      coreInRecycleBin: Boolean(item.coreInRecycleBin),
      isActive: item.isActive !== false,
      title: isWriteEssay ? getEssayDisplayTitle(item.title, essayQuestion) : item.title || '',
      difficulty: item.difficulty ?? '',
      isPrediction: Boolean(item.isPrediction),
      predictionMonth: normalizePredictionMonth(item.predictionMonth),
      promptText: isWriteEssay
        ? essayQuestion
        : hasRichAudioTranscript || isWfd
          ? ''
          : markedPassage ?? (item.promptText || (isSituation ? item.transcriptText : '') || ''),
      promptDocument: hasRichAudioTranscript || isWfd || (markedPassage != null && markedPassage !== item.promptText)
        ? null
        : item.promptDocument || null,
      dropdownDrafts: Object.fromEntries((dropdown?.blanks || []).map(({ id, options, answer }) => [id, { choices: options.join('\n'), answer }])),
      dragDropAnswers: Object.fromEntries(blankMarkerIds.map((id, index) => [id, answersList[index] || ''])),
      transcriptText: isWfd
        ? wfdParsed?.sentence || ''
        : item.transcriptText || (hasRichAudioTranscript && (!listeningChoiceWithStem || (ma.stem && item.promptText !== ma.stem)) ? item.promptText || '' : ''),
      transcriptDocument: ma.transcriptDocument || (hasRichAudioTranscript && !item.transcriptText && (!listeningChoiceWithStem || (ma.stem && item.promptText !== ma.stem)) ? item.promptDocument || null : null),
      audioUrl: item.audioUrl || '',
      audioMode: !listeningMultipleChoice && voiceAgent ? 'ai-agent' : 'upload',
      voiceAgent: voiceAgent || 'female-uk',
      imageUrl: item.imageUrl || '',
      imageType: item.imageType ?? '',
      videoUrl: item.videoUrl || '',
      mediaAssetId: item.mediaAssetId || null,
      mcqOptions: Array.isArray(ma.mcqOptions) && ma.mcqOptions.length
        ? ma.mcqOptions.map((o) => ({ ...o }))
        : DEFAULT_MCQ.map((o) => ({ ...o })),
      mcqStem: listeningChoiceWithStem ? getListeningChoiceStem(ma, item.promptText) : typeof ma.stem === 'string' ? ma.stem : '',
      reorderParagraphs: createReorderDraft(ma, isDraft),
      reorderAnswerDraft: isDraft && typeof ma.reorderAnswerDraft === 'string' ? ma.reorderAnswerDraft : null,
      blanksAnswersCsv: (dragDrop || typedBlanks) && blankMarkerIds.length === answersList.length ? '' : answersList.join(', '),
      blanksChoicesCsv: extrasList.join(', '),
      hiwTargets: hiwParsed ? hiwParsed.targets : [],
      incorrectWordsCsv: Array.isArray(ma.highlightIncorrectWords?.incorrect)
        ? ma.highlightIncorrectWords.incorrect.join(', ')
        : '',
      shortAnswersText: Array.isArray(ma.acceptedAnswers) && ma.acceptedAnswers.length
        ? ma.acceptedAnswers.join(', ')
        : sampleAnswer || '',
      sampleAnswer: sampleAnswer || '',
      academicSampleAnswer: hasTrackSamples ? legacyAcademicSample || '' : '',
      coreSampleAnswer: hasTrackSamples ? (coreSampleAnswer === undefined ? legacyCoreSample : coreSampleAnswer) || '' : '',
      sampleAnswerMetadata: hasAiSample ? storedModelAnswer : hasTrackSamples ? sampleAnswerMetadata : {},
      sampleResponses: getEssaySamples(ma.sampleResponses),
    });
  };

  const openRequestedEditor = useEffectEvent(handleEditItem);
  useEffect(() => {
    if (!requestedEdit) return;
    const request = new AbortController();
    fetchTrackQuestions({ track, skill, taskSlug, questionCode: requestedEdit, signal: request.signal })
      .then((questions) => {
        if (request.signal.aborted) return;
        if (questions[0]) openRequestedEditor(questions[0]);
        else setErrorMessage('The selected question could not be found.');
      })
      .catch((error) => {
        if (!request.signal.aborted) setErrorMessage(error.message || 'Could not open the question.');
      })
      .finally(() => {
        if (!request.signal.aborted) setSearchParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete('editQuestion');
          return next;
        }, { replace: true });
      });
    return () => request.abort();
  }, [requestedEdit, track, skill, taskSlug, setSearchParams]);

  const editTableQuestion = (item) => {
    const editSource = item.inheritedByCore && item.track === 'core';
    if (!editSource && item.skill === skill && item.taskSlug === taskSlug) {
      handleEditItem(item);
      return;
    }
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (editSource) next.set('track', 'academic');
      next.set('skill', item.skill);
      next.set('task', item.taskSlug);
      next.set('editQuestion', item.questionCode);
      next.delete('questionCode');
      return next;
    });
  };

  const inheritTableQuestion = async (item) => {
    setSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await inheritCoreQuestions([item.questionCode]);
      setStatusMessage(`Linked "${item.title}" to PTE Core.`);
      savedQuestions.refresh();
      onDataChanged?.();
    } catch (error) {
      setErrorMessage(error.message || 'Could not link the question to PTE Core.');
    } finally {
      setSaving(false);
    }
  };

  const requestCoreLink = (item) => requestQuestionAction({
    title: 'Link question to PTE Core?',
    message: 'Make the existing Academic question available in PTE Core practice?',
    itemLabel: item.title,
    confirmLabel: 'Yes, Link to PTE Core',
    busyLabel: 'Linking…',
    confirmIcon: Link2,
    onConfirm: () => inheritTableQuestion(item),
  });

  const requestCoreUnlink = (item) => {
    if (!canDelete) return;
    requestQuestionAction({
      title: 'Unlink from PTE Core?',
      message: 'This removes the question from PTE Core and saves its link in the Recycle Bin.',
      itemLabel: item.title,
      confirmLabel: 'Yes, Unlink',
      busyLabel: 'Unlinking…',
      confirmIcon: Unlink2,
      onConfirm: async () => {
        setDeletingItem(true);
        setErrorMessage('');
        setStatusMessage('');
        try {
          await unlinkCoreQuestion(item.questionCode);
          setForm((current) => current.questionCode === item.questionCode ? {
            ...current, tracks: ['academic'], inheritedByCore: false, coreLinkDraft: false, coreInRecycleBin: true, publishToBoth: false,
          } : current);
          const confirmation = `Moved the Core link for "${item.title}" to the Recycle Bin.`;
          setStatusMessage(confirmation);
          notify.deleted(confirmation, { recordAdmin: true, section: 'Question Bank' });
          savedQuestions.refresh();
          onDataChanged?.();
        } catch (error) {
          setErrorMessage(error.message || 'Could not unlink this question from PTE Core.');
        } finally {
          setDeletingItem(false);
        }
      },
    });
  };

  const removalTrack = deleteConfirmTarget?.track || track;

  const confirmDeleteItem = async () => {
    if (!canDelete || !deleteConfirmTarget || deletingItem) return;
    setDeletingItem(true);
    setErrorMessage('');
    const targetTrack = removalTrack;
    const targetId = deleteConfirmTarget.id ?? deleteConfirmTarget.questionCode;
    const deletedTitle = deleteConfirmTarget.title || 'Untitled draft';
    const deletedCode = deleteConfirmTarget.questionCode;
    try {
      await deleteTrackQuestion(targetTrack, targetId);
      if (form.questionCode === deletedCode && form.track === targetTrack) {
        closeEditor();
      }
      setDeleteConfirmTarget(null);
      const confirmation = `Moved "${deletedTitle}" to the ${TRACK_LABELS[targetTrack]} Recycle Bin.`;
      setStatusMessage(confirmation);
      notify.deleted(confirmation, { recordAdmin: true, section: 'Question Bank' });
      savedQuestions.refresh();
      onDataChanged?.();
    } catch (err) {
      setDeleteConfirmTarget(null);
      setErrorMessage(err.message || 'Failed to delete question.');
      notify.error(err.message || 'Failed to delete question.');
    } finally {
      setDeletingItem(false);
    }
  };

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5 shadow-xs'
    : 'rounded-2xl border border-slate-200 bg-white p-5 shadow-xs';
  const inputClass = darkMode
    ? 'w-full rounded-xl border border-zinc-700 bg-[#0d0f12] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400'
    : 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-500';
  const labelClass = `block text-[11px] font-bold mb-1 ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`;

  return (
    <div className={`flex flex-col gap-6 ${editorOpen || recycleOpen ? 'lg:shrink-0' : 'lg:flex-1 lg:gap-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-500 text-[10px] font-black uppercase">
              {taskMeta.skillLabel} · {taskMeta.code}
            </span>
            <ApexPanelPageHeading className={`text-lg font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {taskMeta.title}
            </ApexPanelPageHeading>
          </div>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Published questions appear in the {TRACK_LABELS[requiredTrack || track]} student dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QuestionTrackSelect
            value={requiredTrack || track}
            onChange={onSelectTrack}
            disabled={mediaBusy || saving || deletingItem}
            locked={Boolean(requiredTrack)}
            className="w-36 shrink-0"
          />
          {canExport && (
            <QuestionModuleExportButton
              key={`${requiredTrack || track}/${skill}/${taskSlug}`}
              track={requiredTrack || track}
              skill={skill}
              taskSlug={taskSlug}
              taskTitle={taskMeta.title}
            />
          )}
          {!editorOpen && (
            <button
              type="button"
              aria-controls="question-editor"
              aria-expanded={false}
              disabled={Boolean(requestedEdit) || deletingItem}
              onClick={() => {
                setForm({ ...createEmptyFormState(), track });
                setErrorMessage('');
                setStatusMessage('');
                setEditorOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-4" /> Add Question
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-500">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-400">
          {errorMessage}
        </div>
      )}

      {/* Add / Edit Question Form */}
      {editorOpen && <form id="question-editor" ref={editorRef} tabIndex={-1} aria-labelledby="question-editor-heading" onSubmit={(event) => event.preventDefault()} className={`${cardClass} space-y-4`}>
        <div className="flex items-center justify-between">
          <h2 id="question-editor-heading" className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {form.questionCode ? `Edit Question ${formatQuestionReference({ id: form.id, skill, taskSlug })}` : 'Add New Sample Question'}
          </h2>
          <button
            type="button"
            disabled={mediaBusy || saving}
            onClick={() => {
              setErrorMessage('');
              closeEditor();
            }}
            className="cursor-pointer text-xs font-bold text-cyan-700 hover:underline dark:text-cyan-300"
          >
            Cancel
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-[#0d0f12]">
          <span className="font-semibold">Save to {TRACK_LABELS[saveTrack]}</span>
          {supportsBothTracks && (
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={publishToBoth || form.inheritedByCore}
                disabled={saving || mediaBusy || alreadyInBothTracks || form.coreInRecycleBin}
                onChange={(event) => setForm((prev) => ({ ...prev, publishToBoth: event.target.checked }))}
                className="accent-cyan-600"
              />
              {form.coreInRecycleBin ? 'Restore the Core entry from the Recycle Bin to share this question again.'
                : form.coreLinkDraft ? 'Updates also apply to the PTE Core draft'
                  : alreadyInBothTracks ? `Updates also apply to ${TRACK_LABELS[otherTrack]}` : `Also save to ${TRACK_LABELS[otherTrack]}`}
            </label>
          )}
        </div>

        <div className={`grid grid-cols-1 gap-3 sm:grid-cols-4 ${isDescribeImage ? 'lg:grid-cols-5' : ''}`}>
          {isWriteEssay && (
            <div className="sm:col-span-full">
              <label htmlFor="qb-essay-question" className={labelClass}>Essay Question *</label>
              <textarea
                id="qb-essay-question"
                rows={3}
                value={form.promptText}
                onChange={(e) => setForm((prev) => ({ ...prev, promptText: e.target.value, promptDocument: null }))}
                placeholder="Enter the full question students will answer."
                className={inputClass}
                required
              />
            </div>
          )}
          <div className={isReorder ? 'sm:col-span-full' : 'sm:col-span-2'}>
            <label htmlFor="qb-question-title" className={labelClass}>
              {isWriteEssay ? 'Display Title (optional)' : 'Question Title *'}
            </label>
            <input
              id="qb-question-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder={isWriteEssay ? 'e.g. Air Pollution' : `e.g. Solar Microgrids (${taskMeta.code})`}
              className={inputClass}
              maxLength={255}
              required={!isWriteEssay}
            />
          </div>

          {!isReorder && <div>
            <label htmlFor="qb-difficulty" className={labelClass}>Difficulty</label>
            <select
              id="qb-difficulty"
              value={form.difficulty}
              onChange={(e) => setForm((prev) => ({ ...prev, difficulty: e.target.value }))}
              className={inputClass}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Difficult</option>
              <option value="" aria-label="No difficulty" />
            </select>
          </div>}

          {isDescribeImage && (
            <div>
              <label htmlFor="qb-image-type" className={labelClass}>Category</label>
              <select
                id="qb-image-type"
                value={form.imageType}
                onChange={(event) => setForm((prev) => ({ ...prev, imageType: event.target.value }))}
                className={inputClass}
              >
                <option value="">Uncategorized</option>
                {DESCRIBE_IMAGE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2 pt-1.5">
              <input
                id="qb-is-prediction"
                type="checkbox"
                checked={form.isPrediction}
                onChange={(e) => setForm((prev) => ({
                  ...prev, isPrediction: e.target.checked,
                  predictionMonth: e.target.checked ? prev.predictionMonth || getPredictionCalendar().month : prev.predictionMonth,
                }))}
                className="rounded border-slate-400 text-cyan-500"
              />
              <label htmlFor="qb-is-prediction" className="text-xs font-semibold cursor-pointer">
                Manual prediction
              </label>
            </div>
            {form.isPrediction && <div>
              <label className={labelClass} htmlFor="qb-prediction-month">Prediction month</label>
              <input id="qb-prediction-month" type="month" className={inputClass} value={form.predictionMonth}
                onChange={(e) => setForm((prev) => ({ ...prev, predictionMonth: e.target.value }))} />
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Choose a month to include this question in that month’s Prediction MT pool.</p>
            </div>}
          </div>
        </div>

        {!isReorder && <div className="space-y-4">
          {!isWriteEssay && !hasRichAudioTranscript && !isWfd && <div>
            <label id="qb-question-passage-label" className={labelClass}>
              {readingChoice || isDragDrop ? 'Reading Passage *' : isTypedBlanks ? 'Passage with Blanks *' : isHighlightIncorrect ? 'Transcription Passage Shown to Student *' : isSituation ? 'Situation Text *' : taskMeta.supportsAudio ? 'Question Passage / Prompt Text' : 'Prompt / Passage Text'}
            </label>
            {(isDropdown || isDragDrop || isTypedBlanks) && <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">
              Drag Blank between words or onto selected text to replace it. Drag a blank to move it, or select it and press Delete to remove it. Click Blank to insert it at the cursor.
            </p>}
            <Suspense fallback={<CyanBarsLoader label="Loading passage editor" className="min-h-52 rounded-xl border border-slate-200 dark:border-zinc-700" />}>
              <QuestionPassageEditor
                key={passageEditorRevision}
                id="qb-question-passage"
                text={form.promptText}
                document={form.promptDocument}
                nextBlankId={isDropdown || isDragDrop || isTypedBlanks ? String(nextBlankId) : undefined}
                onChange={(promptText, promptDocument) => setForm((prev) => {
                  if (!isHighlightIncorrect) return { ...prev, promptText, promptDocument };
                  const nextTokens = tokenizeHiwPassage(promptText);
                  const syncedTargets = prev.hiwTargets
                    .filter((t) => t.index < nextTokens.length && normalizeHiwWord(nextTokens[t.index]) === normalizeHiwWord(t.wrong))
                    .map((t) => ({ ...t, wrong: splitHiwToken(nextTokens[t.index]).word || t.wrong }));
                  return { ...prev, promptText, promptDocument, hiwTargets: syncedTargets };
                })}
              />
            </Suspense>
          </div>}

          {isDropdown && dropdownBlanks.map(({ id, options, answer }) => (
            <fieldset key={id} className="rounded-xl border border-slate-200 p-4 dark:border-zinc-700">
              <legend className="px-2 text-sm font-bold">Blank {id}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Choices (one per line)
                  <textarea rows={4} className={inputClass} value={form.dropdownDrafts[id]?.choices || ''}
                    onChange={event => updateBlank(id, 'choices', event.target.value)} />
                </label>
                <label className={labelClass}>Correct answer
                  <select className={inputClass} value={options.includes(answer) ? answer : ''}
                    onChange={event => updateBlank(id, 'answer', event.target.value)}>
                    <option value="">Select the correct answer</option>
                    {[...new Set(options)].map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
              </div>
            </fieldset>
          ))}
          {hasChoiceStem && (
            <label className={labelClass}>
              Question *
              <textarea rows={2} className={`${inputClass} mt-1`} value={form.mcqStem}
                placeholder="Enter the question shown above the answer options"
                onChange={event => setForm(prev => ({ ...prev, mcqStem: event.target.value }))} />
            </label>
          )}
          {hasRichAudioTranscript && (
            <div>
              <label id="qb-audio-transcript-label" className={labelClass}>
                Audio Transcript / Script (shown in T Dictionary &amp; Script)
              </label>
              <Suspense fallback={<CyanBarsLoader label="Loading script editor" className="min-h-52 rounded-xl border border-slate-200 dark:border-zinc-700" />}>
                <QuestionPassageEditor
                  key={`transcript-${passageEditorRevision}`}
                  id="qb-audio-transcript"
                  text={form.transcriptText}
                  document={form.transcriptDocument}
                  placeholder="Enter or paste the audio transcript / script"
                  onChange={(transcriptText, transcriptDocument) =>
                    setForm((prev) => ({ ...prev, transcriptText, transcriptDocument }))
                  }
                />
              </Suspense>
            </div>
          )}
          {!hasChoiceStem && !isStemlessChoice && !isSituation && !isWriteEssay && !isDropdown && !isDragDrop && (taskMeta.supportsAudio || !(hasAiSample || hasTrackSamples)) && <div>
            <label className={labelClass}>
              {isShortAnswer
                ? 'Spoken Question / Audio Script (used by AI Voice Agent & Question line under Answer)'
                : isWfd
                  ? 'Dictation Sentence * (used for AI Voice Agent, Answer reveal, AI Score, T & Translate)'
                  : taskMeta.supportsAudio
                    ? 'Spoken Transcript / Audio Script (used by AI & Show Answer)'
                    : 'Reference / Model Answer Notes (used by AI Scorer)'}
            </label>
            <textarea
              rows={isWfd ? 3 : 4}
              value={taskMeta.supportsAudio ? form.transcriptText : form.sampleAnswer}
              onChange={(e) =>
                setForm((prev) =>
                  taskMeta.supportsAudio
                    ? { ...prev, transcriptText: e.target.value }
                    : { ...prev, sampleAnswer: e.target.value }
                )
              }
              placeholder={
                isShortAnswer
                  ? 'e.g. What do people usually use to hold food while eating that has prongs?'
                  : isWfd
                    ? 'e.g. Teachers should establish clear rules before classes begin.'
                    : isTypedBlanks
                    ? 'Optional: exact spoken transcript (auto-filled from passage + blank answers if left blank)'
                    : isHighlightIncorrect
                      ? 'Optional: spoken audio transcript (auto-built from passage + spoken replacements below if left blank)'
                      : taskMeta.supportsAudio
                        ? 'Exact spoken transcript of the recording...'
                        : 'Key ideas or sample high-scoring answer...'
              }
              className={inputClass}
            />
          </div>}

          {hasTrackSamples && (
            <div className={`grid gap-4 ${showAcademicSample ? 'sm:grid-cols-2' : ''}`}>
              {showAcademicSample && <div>
                <label htmlFor="qb-academic-sample-answer" className={labelClass}>PTE Academic sample answer (optional)</label>
                <textarea
                  id="qb-academic-sample-answer"
                  rows={4}
                  value={form.academicSampleAnswer}
                  onChange={(event) => setForm((prev) => ({ ...prev, academicSampleAnswer: event.target.value }))}
                  className={inputClass}
                />
              </div>}
              <div>
                <label htmlFor="qb-core-sample-answer" className={labelClass}>PTE Core sample answer (optional)</label>
                <textarea
                  id="qb-core-sample-answer"
                  rows={4}
                  value={form.coreSampleAnswer}
                  onChange={(event) => setForm((prev) => ({ ...prev, coreSampleAnswer: event.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {isWriteEssay && !hasAiSample && (
            <fieldset className="space-y-3">
              <legend className={labelClass}>Sample responses for students (optional)</legend>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={saving || form.sampleResponses.length >= MAX_ESSAY_SAMPLES}
                  onClick={() => setForm((prev) => prev.sampleResponses.length >= MAX_ESSAY_SAMPLES
                    ? prev
                    : { ...prev, sampleResponses: [...prev.sampleResponses, ''] })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  Add Sample
                </button>
                <span role="status" className="text-xs text-slate-600 dark:text-zinc-400">
                  {form.sampleResponses.length} of {MAX_ESSAY_SAMPLES} sample slots
                </span>
              </div>
              {form.sampleResponses.map((sample, index) => (
                <div key={index}>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor={`qb-essay-sample-${index}`} className={labelClass}>Sample {index + 1}</label>
                    <button
                      type="button"
                      disabled={saving}
                      aria-label={`Remove sample ${index + 1}`}
                      onClick={() =>
                        setPendingFieldRemove({
                          title: `Remove Sample ${index + 1}?`,
                          message: 'Are you sure you want to remove this sample response?',
                          itemLabel: `Sample ${index + 1}`,
                          onConfirm: () =>
                            setForm((prev) => ({
                              ...prev,
                              sampleResponses: prev.sampleResponses.filter((_, sampleIndex) => sampleIndex !== index),
                            })),
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-950"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      Remove
                    </button>
                  </div>
                  <textarea
                    id={`qb-essay-sample-${index}`}
                    rows={5}
                    className={inputClass}
                    disabled={saving}
                    value={sample}
                    onChange={(event) => {
                      const text = event.target.value;
                      setForm((prev) => {
                        const sampleResponses = [...prev.sampleResponses];
                        sampleResponses[index] = text;
                        return { ...prev, sampleResponses };
                      });
                    }}
                  />
                </div>
              ))}
            </fieldset>
          )}

          {isShortAnswer && (
            <div className={`rounded-xl border p-3.5 space-y-2 ${darkMode ? 'border-emerald-500/30 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50/60'}`}>
              <label htmlFor="qb-short-answers" className={labelClass}>
                Accepted Answers * (comma, slash, or line-separated — if student speaks ANY of these, it counts as a match)
              </label>
              <textarea
                id="qb-short-answers"
                rows={2}
                value={form.shortAnswersText}
                onChange={(e) => setForm((prev) => ({ ...prev, shortAnswersText: e.target.value }))}
                placeholder="e.g. Fork, Table fork, Dinner fork"
                className={inputClass}
                required
              />
              {parsedShortAnswers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className={`text-[11px] font-semibold ${darkMode ? 'text-zinc-400' : 'text-slate-600'}`}>
                    Accepted variations:
                  </span>
                  {parsedShortAnswers.map((ans) => (
                    <span
                      key={ans}
                      className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      {ans}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>}

        {/* Audio Source: Upload Manually OR Generate AI Voice Agent from Text */}
        {taskMeta.supportsAudio && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              darkMode ? 'border-zinc-800 bg-[#0d0f12]' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-500">
                <Music className="w-3.5 h-3.5" />
                {listeningMultipleChoice ? 'Question Audio' : 'Question Audio Source (Stored in u340392193_npte_media)'}
              </span>

              {!listeningMultipleChoice && <div className="inline-flex rounded-lg border border-slate-300 dark:border-zinc-700 overflow-hidden text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, audioMode: 'upload' }))}
                  className={`px-3 py-1 transition cursor-pointer ${
                    form.audioMode === 'upload'
                      ? 'bg-cyan-500 text-white'
                      : darkMode
                        ? 'bg-[#14171c] text-zinc-300'
                        : 'bg-white text-slate-600'
                  }`}
                >
                  Upload Manually
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, audioMode: 'ai-agent' }))}
                  className={`inline-flex items-center gap-1 px-3 py-1 transition cursor-pointer ${
                    form.audioMode === 'ai-agent'
                      ? 'bg-cyan-500 text-white'
                      : darkMode
                        ? 'bg-[#14171c] text-zinc-300'
                        : 'bg-white text-slate-600'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>AI Voice Agent (from Text)</span>
                </button>
              </div>}
            </div>

            {!usesVoiceAgentAudio ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                    Upload audio, choose from File Manager, or paste a direct URL.
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={mediaBusy || saving}
                      onClick={() => openMediaPicker('question_audio')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 px-3 py-1.5 text-[11px] font-bold text-cyan-600 hover:bg-cyan-500/10 disabled:opacity-50 dark:text-cyan-400"
                    >
                      <FolderOpen aria-hidden="true" className="size-3.5" /> Choose from File Manager
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-600 text-white text-[11px] font-bold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingMedia ? 'Uploading...' : 'Upload Audio (.mp3/.wav/.webm)'}</span>
                      <input
                        type="file"
                        accept="audio/*,.webm,.m4a,.opus"
                        className="hidden"
                        disabled={mediaBusy || saving}
                        onChange={(e) => handleMediaInput(e, 'question_audio')}
                      />
                    </label>
                  </div>
                </div>
                <input
                  type="text"
                  value={form.audioUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, audioUrl: e.target.value, mediaAssetId: null }))}
                  placeholder="Uploaded audio URL appears here automatically, or paste external URL"
                  className={inputClass}
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className={`text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                  Select a realistic human Voice Agent to read your Spoken Transcript / Script aloud, then generate and save directly into media storage.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={form.voiceAgent}
                    onChange={(e) => setForm((prev) => ({ ...prev, voiceAgent: e.target.value }))}
                    aria-label="Select AI Voice Agent"
                    className={`${inputClass} sm:w-64`}
                  >
                    {AI_VOICE_AGENTS.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={mediaBusy || saving}
                    onClick={requestAgentAudio}
                    aria-haspopup="dialog"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#eb8c44] hover:bg-[#d87932] text-white text-xs font-bold cursor-pointer transition disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingVoice ? 'Generating Voice MP3...' : 'Generate Agent Audio'}</span>
                  </button>
                </div>
              </div>
            )}

            {form.audioUrl && <AudioWaveformPlayer audioUrl={form.audioUrl} audioLabel="question audio" />}
          </div>
        )}

        {visualPurposes.map((purpose) => {
          const lockedReason =
            supportsOptionalVisuals && purpose === 'image' && form.videoUrl.trim()
              ? 'Remove the Video above to attach an Image (only one can be selected).'
              : supportsOptionalVisuals && purpose === 'video' && form.imageUrl.trim()
                ? 'Remove the Image above to attach a Video (only one can be selected).'
                : '';
          return (
            <VisualAttachment
              key={purpose}
              purpose={purpose}
              title={supportsOptionalVisuals ? `Question ${VISUAL_ATTACHMENTS[purpose].type} (optional)` : 'Chart / Visual Image'}
              url={form[VISUAL_ATTACHMENTS[purpose].field]}
              darkMode={darkMode}
              inputClass={inputClass}
              busy={mediaBusy || saving}
              uploading={uploadingMedia}
              lockedReason={lockedReason}
              onOpenFileManager={() => openMediaPicker(purpose)}
              onUpload={(event) => handleMediaInput(event, purpose)}
              onChange={(value) => setVisualUrl(purpose, value)}
              onRequestRemove={() =>
                setPendingFieldRemove({
                  title: `Remove Attached ${VISUAL_ATTACHMENTS[purpose].type}?`,
                  message: `Are you sure you want to remove this ${VISUAL_ATTACHMENTS[purpose].type.toLowerCase()} from the question?`,
                  itemLabel: VISUAL_ATTACHMENTS[purpose].type,
                  onConfirm: () => setVisualUrl(purpose, ''),
                })
              }
            />
          );
        })}

        {/* Task-Specific Structured Answer Keys */}
        {isChoiceTask && (
          <fieldset className="min-w-0 space-y-2">
            <legend className={labelClass}>
              Answer Options ({isHighlightSummary ? 'Select 1 correct summary paragraph' : isMissingWord ? 'Select 1 correct missing word or phrase' : singleChoice ? 'Select one correct answer' : 'Check all correct answers'})
            </legend>
            <div className={`grid grid-cols-1 gap-2.5 ${hasChoiceStem || isHighlightSummary ? '' : 'sm:grid-cols-2'}`}>
              {form.mcqOptions.map(opt => (
                <div key={opt.id} className="flex items-center gap-2">
                  <input
                    type={singleChoice ? 'radio' : 'checkbox'}
                    name="sa-mcq-correct"
                    checked={Boolean(opt.correct)}
                    aria-label={`Mark option ${opt.id} as correct`}
                    onChange={event => {
                      const correct = event.target.checked;
                      setForm((prev) => ({
                        ...prev,
                        mcqOptions: prev.mcqOptions.map(item =>
                          item.id === opt.id ? { ...item, correct } : singleChoice ? { ...item, correct: false } : item
                        ),
                      }));
                    }}
                  />
                  <span className="w-5 shrink-0 text-xs font-black">{opt.id}.</span>
                  <ChoiceInput
                    {...(isHighlightSummary ? { rows: 3 } : hasChoiceStem ? { rows: 2 } : { type: 'text' })}
                    aria-label={`Option ${opt.id} text`}
                    value={opt.label}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        mcqOptions: prev.mcqOptions.map(item =>
                          item.id === opt.id ? { ...item, label: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder={`Option ${opt.id} text`}
                    className={`${inputClass} min-w-0`}
                  />
                  <button type="button" aria-label={`Remove option ${opt.id}`}
                    disabled={form.mcqOptions.length <= 2}
                    onClick={() => {
                      if (form.mcqOptions.length <= 2) return;
                      setPendingFieldRemove({
                        title: `Remove Option ${opt.id}?`,
                        message: 'Are you sure you want to remove this answer choice option?',
                        itemLabel: `Option ${opt.id}${opt.text ? `: ${opt.text}` : ''}`,
                        onConfirm: () =>
                          setForm((prev) =>
                            prev.mcqOptions.length <= 2
                              ? prev
                              : { ...prev, mcqOptions: prev.mcqOptions.filter((item) => item.id !== opt.id) }
                          ),
                      });
                    }}
                    className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-default disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-rose-950">
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={addChoice} disabled={form.mcqOptions.length >= MCQ_OPTION_IDS.length}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500 px-3 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-50 disabled:cursor-default disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950">
                <Plus aria-hidden="true" className="size-4" />
                Add option
              </button>
              <span className="text-xs text-slate-500 dark:text-zinc-400">{form.mcqOptions.length}/{MCQ_OPTION_IDS.length} options</span>
            </div>
          </fieldset>
        )}

        {isReorder && (
          <fieldset className="space-y-3">
            <legend className={labelClass}>Paragraph Boxes &amp; Correct Order</legend>
            <div className="space-y-3">
              {form.reorderParagraphs.map((box) => (
                <div key={box.id} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                  <label htmlFor={`qb-paragraph-${box.id}`} className="w-5 pt-3 text-xs font-black">{reorderLabels.get(box.id)}</label>
                  <textarea
                    id={`qb-paragraph-${box.id}`}
                    aria-label={`Paragraph ${reorderLabels.get(box.id)}`}
                    rows={2}
                    required
                    value={box.text}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        reorderParagraphs: prev.reorderParagraphs.map((item) =>
                          item.id === box.id ? { ...item, text: e.target.value } : item
                        ),
                      }))
                    }
                    placeholder={`Paragraph ${reorderLabels.get(box.id)} text`}
                    className={`${inputClass} min-w-0 flex-1 basis-4/5 resize-y sm:basis-auto`}
                  />
                  <select
                    aria-label={`Correct order for paragraph ${reorderLabels.get(box.id)}`}
                    value={box.correctOrder}
                    onChange={(e) => {
                      const correctOrder = Number(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        reorderAnswerDraft: null,
                        reorderParagraphs: prev.reorderParagraphs.map((item) =>
                          item.id === box.id ? { ...item, correctOrder }
                            : item.correctOrder === correctOrder ? { ...item, correctOrder: box.correctOrder } : item
                        ),
                      }));
                    }}
                    className={`${inputClass} !w-28`}
                  >
                    {form.reorderParagraphs.map((_, index) => (
                      <option key={index + 1} value={index + 1}>Order {index + 1}</option>
                    ))}
                  </select>
                  {form.reorderParagraphs.length > MIN_REORDER_PARAGRAPHS && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingFieldRemove({
                          title: `Remove Paragraph ${reorderLabels.get(box.id)}?`,
                          message: 'Are you sure you want to remove this paragraph box?',
                          itemLabel: `Paragraph ${reorderLabels.get(box.id)}`,
                          onConfirm: () => removeParagraph(box),
                        })
                      }
                      aria-label={`Remove paragraph ${reorderLabels.get(box.id)}`}
                      className="rounded-xl border border-slate-300 p-3 text-slate-500 hover:text-rose-600 dark:border-zinc-700 cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={addParagraph} disabled={form.reorderParagraphs.length >= REORDER_PARAGRAPH_IDS.length}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-600 px-3 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45">
                <Plus className="size-4" /> Add Paragraph
              </button>
              <span className="text-xs text-slate-500 dark:text-zinc-400">{form.reorderParagraphs.length} / {REORDER_PARAGRAPH_IDS.length} boxes · Minimum {MIN_REORDER_PARAGRAPHS}</span>
            </div>
            <div className="max-w-xs space-y-1.5">
              <label htmlFor="qb-reorder-answer" className={labelClass}>Correct Answer</label>
              <input
                id="qb-reorder-answer"
                type="text"
                value={reorderAnswer}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setForm((prev) => updateReorderAnswer(prev, value));
                }}
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={invalidReorderAnswer}
                aria-describedby="qb-reorder-answer-hint"
                className={`${inputClass} font-mono tracking-wider`}
              />
              <p id="qb-reorder-answer-hint" className={`text-xs ${invalidReorderAnswer ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-zinc-400'}`}>
                {reorderAnswerHint}
              </p>
            </div>
          </fieldset>
        )}

        {(isDragDrop || isTypedBlanks) && (
          <div className="space-y-4">
            {blankIds.length > 0 && (
              <fieldset className="grid gap-4 rounded-xl border border-slate-200 px-4 pb-4 pt-2 sm:grid-cols-2 dark:border-zinc-700">
                <legend className="px-2 text-sm font-bold">Correct blank answers</legend>
                {blankIds.map((id) => (
                  <label key={id} className={labelClass}>Blank {id}
                    <input type="text" required value={form.dragDropAnswers[id] || ''} className={`${inputClass} mt-1`}
                      onChange={(event) => {
                        const { value } = event.currentTarget;
                        setForm((prev) => ({ ...prev, dragDropAnswers: { ...prev.dragDropAnswers, [id]: value } }));
                      }} />
                  </label>
                ))}
              </fieldset>
            )}
            {form.blanksAnswersCsv && (
              <p className="text-sm text-slate-600 dark:text-slate-300">Previous answer key: {form.blanksAnswersCsv}. Place the blanks to assign these answers.</p>
            )}
            {isDragDrop && (
              <label className={labelClass}>Distractor words (optional, separated by commas or new lines)
                <textarea rows={2} className={`${inputClass} mt-1`} value={form.blanksChoicesCsv}
                  onChange={(event) => {
                    const { value } = event.currentTarget;
                    setForm((prev) => ({ ...prev, blanksChoicesCsv: value }));
                  }} />
              </label>
            )}
          </div>
        )}

        {isHighlightIncorrect && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className={labelClass}>
                Incorrect Words * (click the words in the passage that differ from the recording)
              </label>
              {hiwTokens.length > 0 ? (
                <div className={`rounded-xl border p-3.5 leading-relaxed ${darkMode ? 'border-zinc-700 bg-[#0d0f12] text-zinc-200' : 'border-slate-200 bg-slate-50 text-slate-800'}`}>
                  <div className="flex flex-wrap gap-x-1 gap-y-1.5 text-xs sm:text-sm">
                    {hiwTokens.map((tok, idx) => {
                      const selected = form.hiwTargets.some((t) => t.index === idx);
                      const { word } = splitHiwToken(tok);
                      return (
                        <button
                          key={`${idx}-${tok}`}
                          type="button"
                          onClick={() => setForm((prev) => {
                            const exists = prev.hiwTargets.some((t) => t.index === idx);
                            const nextTargets = exists
                              ? prev.hiwTargets.filter((t) => t.index !== idx)
                              : [...prev.hiwTargets, { index: idx, wrong: word || tok, right: '' }].sort((a, b) => a.index - b.index);
                            return { ...prev, hiwTargets: nextTargets };
                          })}
                          className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                            selected
                              ? 'bg-[#1db3a8] text-white font-semibold'
                              : darkMode
                                ? 'hover:bg-zinc-800 hover:text-cyan-300'
                                : 'hover:bg-cyan-50 hover:text-cyan-800'
                          }`}
                        >
                          {tok}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className={`text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                  Enter the transcription passage above first to click and mark incorrect words.
                </p>
              )}
            </div>

            {form.hiwTargets.length > 0 && (
              <div className="space-y-2">
                <span className={labelClass}>Marked Incorrect Words &amp; Spoken Audio Word (optional)</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {form.hiwTargets.map((target, tIdx) => (
                    <div
                      key={target.index}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${darkMode ? 'border-zinc-700 bg-[#14171c]' : 'border-slate-200 bg-white'}`}
                    >
                      <span className="shrink-0 rounded bg-[#1db3a8]/15 px-2 py-0.5 text-xs font-bold text-[#1db3a8]">
                        {tIdx + 1}. {target.wrong}
                      </span>
                      <input
                        type="text"
                        value={target.right}
                        onChange={(e) => {
                          const right = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            hiwTargets: prev.hiwTargets.map((item) =>
                              item.index === target.index ? { ...item, right } : item
                            ),
                          }));
                        }}
                        placeholder="Spoken word (e.g. universe)"
                        aria-label={`Spoken word replacing ${target.wrong}`}
                        className={`${inputClass} py-1`}
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${target.wrong}`}
                        onClick={() =>
                          setPendingFieldRemove({
                            title: 'Remove Incorrect Word Pair?',
                            message: 'Are you sure you want to remove this Highlight Incorrect Words pair?',
                            itemLabel: `${target.wrong} -> ${target.correct}`,
                            onConfirm: () =>
                              setForm((prev) => ({
                                ...prev,
                                hiwTargets: prev.hiwTargets.filter((item) => item.index !== target.index),
                              })),
                          })
                        }
                        className="text-rose-500 hover:text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => requestSave(false)}
            aria-haspopup="dialog"
            disabled={saving || mediaBusy}
            className="cursor-pointer rounded-xl border border-slate-300 px-5 py-2.5 text-xs font-bold hover:border-cyan-500 disabled:opacity-60 dark:border-zinc-700"
          >
            {form.isActive ? 'Unpublish to Draft' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={() => requestSave(true)}
            aria-haspopup="dialog"
            disabled={saving || mediaBusy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-black shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{form.isActive ? 'Update Published Question' : 'Publish Question'}</span>
          </button>
        </div>
      </form>}

      {mediaPicker && (
        <FileManagerPicker
          purpose={mediaPicker}
          scope={mediaScope}
          darkMode={darkMode}
          uploading={uploadingMedia}
          uploadError={errorMessage}
          onClose={() => setMediaPicker(null)}
          onUpload={(file) => requestMediaUpload(file, mediaPicker)}
          onSelect={(item) => {
            attachMedia(item, mediaPicker);
            setStatusMessage('Attached file from File Manager.');
            setMediaPicker(null);
          }}
        />
      )}

      {recycleOpen ? (
        <QuestionRecycleBin
          key={allTasks ? `${track}/all` : `${track}/${skill}/${taskSlug}`}
          track={track}
          skill={allTasks ? undefined : skill}
          taskSlug={allTasks ? undefined : taskSlug}
          canDelete={canDelete}
          darkMode={darkMode}
          onClose={() => setRecycleOpen(false)}
          onUpdate={() => {
            savedQuestions.refresh();
            onDataChanged?.();
          }}
        />
      ) : (
        <SavedQuestionsTable
          tableRef={savedQuestionsRef}
          fillHeight={!editorOpen}
          track={track}
          filters={filters}
          onFilterChange={(key, value) => setFilters((previous) => ({ ...previous, [key]: value }))}
          onToggleDateOrder={() => setFilters((previous) => ({
            ...previous,
            dateOrder: previous.dateOrder === 'newest' ? 'oldest' : 'newest',
          }))}
          onDateRangeChange={(dateFrom, dateThrough) => setFilters((previous) => ({ ...previous, dateFrom, dateThrough }))}
          onClearFilters={() => setFilters(EMPTY_FILTERS)}
          questionCode={questionCodeFilter}
          onClearQuestionCode={clearQuestionCode}
          page={savedQuestions}
          busy={mediaBusy || saving || deletingItem || Boolean(requestedEdit)}
          onEdit={editTableQuestion}
          onInherit={requestCoreLink}
          onUnlink={canDelete ? requestCoreUnlink : undefined}
          onDelete={canDelete ? setDeleteConfirmTarget : undefined}
          onOpenRecycleBin={() => setRecycleOpen(true)}
          voiceAgents={AI_VOICE_AGENTS}
        />
      )}

      <ConfirmDeleteModal
        native
        primary
        open={Boolean(pendingQuestionAction)}
        title={pendingQuestionAction?.title}
        message={pendingQuestionAction?.message}
        itemLabel={pendingQuestionAction?.itemLabel}
        confirmLabel={pendingQuestionAction?.confirmLabel}
        confirmIcon={pendingQuestionAction?.confirmIcon}
        busyLabel={pendingQuestionAction?.busyLabel}
        darkMode={darkMode}
        busy={questionActionBusy}
        onCancel={() => { if (!confirmingQuestionAction.current) setPendingQuestionAction(null); }}
        onConfirm={confirmQuestionAction}
      />

      <ConfirmDeleteModal
        native
        open={Boolean(canDelete && deleteConfirmTarget)}
        title="Move Question to Recycle Bin?"
        message={`Remove this question from ${TRACK_LABELS[removalTrack]} and keep it in the Recycle Bin for recovery?`}
        itemLabel={deleteConfirmTarget
          ? `${formatQuestionReference(deleteConfirmTarget)} ${deleteConfirmTarget.title || 'Untitled draft'}`.trim()
          : ''}
        confirmLabel="Move to Recycle Bin"
        busyLabel="Moving…"
        darkMode={darkMode}
        busy={deletingItem}
        onCancel={() => setDeleteConfirmTarget(null)}
        onConfirm={confirmDeleteItem}
      />

      <ConfirmDeleteModal
        native
        open={Boolean(pendingFieldRemove)}
        title={pendingFieldRemove?.title || 'Confirm Remove'}
        message={pendingFieldRemove?.message || 'Are you sure you want to remove this item?'}
        itemLabel={pendingFieldRemove?.itemLabel || ''}
        confirmLabel="Yes, Remove"
        darkMode={darkMode}
        onCancel={() => setPendingFieldRemove(null)}
        onConfirm={() => {
          pendingFieldRemove?.onConfirm?.();
          setPendingFieldRemove(null);
        }}
      />
    </div>
  );
}
