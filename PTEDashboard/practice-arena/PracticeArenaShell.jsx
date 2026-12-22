import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CyanBarsLoader from '../shared/CyanBarsLoader';
import { formatMMSS } from '../shared/formatMMSS';
import PTEDashboardHeader from '../shared/PTEDashboardHeader';
import PTEDashboardTealFooter from '../shared/PTEDashboardTealFooter';
import BottomCommunityTabs, { buildModalPayload } from './BottomCommunityTabs';
import QuestionBankSidebarDrawer from './QuestionBankSidebarDrawer';
import QuestionFooterControls from './QuestionFooterControls';
import { getEssayDisplayTitle } from '../../backend/modules/question-bank/essayQuestion.js';
import { formatQuestionReference, getQuestionReference } from '../../backend/shared/questionReference.js';
import { findPracticeTaskMeta } from '../../backend/shared/practiceTasksMeta.js';
import { getEssaySamples } from '../../backend/modules/question-bank/essaySamples.js';
import { supportsTrackSampleAnswers } from '../../backend/modules/question-bank/questionTracks.js';
import { getDragDropReview } from '../../backend/modules/question-bank/dragDropBlanks.js';
import { getTypedBlanksReview, isListeningTypedBlanks } from '../../backend/modules/question-bank/typedBlanks.js';
import { getHiwReview, isHighlightIncorrectTask } from '../../backend/modules/question-bank/highlightIncorrect.js';
import { getDictationReview, isWriteFromDictationTask } from '../../backend/modules/question-bank/writeFromDictation.js';
import {
  isListeningChoiceWithStem,
  isMcqTask,
  isStemlessListeningChoice,
} from '../../backend/modules/question-bank/mcqOptions.js';
import { getCorrectParagraphIds, getParagraphLabel, getReorderParagraphs, REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import QuestionToolbarHeader from './QuestionToolbarHeader';
import SpeakingRecorderPanel from './SpeakingRecorderPanel';
import TaskResponseInputs from './TaskResponseInputs';
import ScoreAnalysisModal from '../shared/history/ScoreAnalysisModal';
import { resolveQuestionScript } from '../shared/QuestionScriptPanel';
import {
  AppearedInExamModal,
  DictionaryModal,
  ExamCentreNoiseModal,
  MicrophoneSetupModal,
  QuestionNoteModal,
} from './ToolbarFeatureModals';
import { recordTodayPracticeAttempt } from '../shared/history/practiceHistoryData';
import { emitPortalNotification } from '../shared/notificationsData';
import TranslateModal from './TranslateModal';
import { getPracticeQuestionText } from './practiceQuestionText';
import { evaluateQuestionReadiness, resolvePracticeTask } from './practiceTaskCatalog';
import {
  fetchTaskEvaluationsGrouped,
  mapStoredEvaluations,
  submitAttemptForScoring,
} from './services/aiScoringApi';
import { toFriendlyUserError } from './services/userFacingError';
import {
  loadProfileVolumePct,
  pauseAllPageAudioPlayers,
  saveProfileVolumePct,
  stopPronunciation,
} from './services/pronunciation';
import { createVoiceRecorderController, REPEAT_SENTENCE_SECONDS } from './services/audioRecorder';
import { fetchDynamicTaskQuestions, openPracticeQuestionUpdates } from './services/practiceApi';

const DEFAULT_PREP_SECONDS = 34;
const DEFAULT_AUDIO_PROMPT_PREP_SECONDS = 3;
const DEFAULT_RECORD_SECONDS = 35;

function shuffleParagraphs(paragraphs) {
  const correctIds = getCorrectParagraphIds(paragraphs);
  const shuffled = [...paragraphs];
  do {
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
    }
  } while (shuffled.every(({ id }, index) => id === correctIds[index]));
  return shuffled;
}

const RECORD_SECONDS_BY_TASK = {
  'read-aloud': 35,
  'repeat-sentence': REPEAT_SENTENCE_SECONDS,
  'answer-short-question': 10,
  'describe-image': 40,
  'retell-lecture': 40,
  'summarize-group-discussion': 40,
  'respond-to-a-situation': 40,
};

/**
 * Unified Practice Arena shell rendering every task from Read Aloud through Write from Dictation
 * with shared top controls, speaking/writing/reading/listening modules, translate dialog,
 * Forum/My Score/Community Score tabs, and collapsible right Question Bank drawer.
 */
export default function PracticeArenaShell({ skill, taskSlug, isCoreMode = false }) {
  const location = useLocation();
  const requestedQuestionId = useMemo(() => {
    const stateId = location.state?.questionId;
    const queryId = new URLSearchParams(location.search).get('qid');
    return String(stateId || queryId || '').trim();
  }, [location.state, location.search]);

  const taskMeta = useMemo(
    () => resolvePracticeTask(skill, taskSlug, isCoreMode),
    [isCoreMode, skill, taskSlug]
  );

  const [dbQuestions, setDbQuestions] = useState([]);
  const [hydratedTaskKey, setHydratedTaskKey] = useState('');
  const [questionLoadFailed, setQuestionLoadFailed] = useState(false);
  const [questionLoadAttempt, setQuestionLoadAttempt] = useState(0);
  const [questionsById, setQuestionsById] = useState({});
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(!requestedQuestionId);
  const [hasEnteredQuestion, setHasEnteredQuestion] = useState(Boolean(requestedQuestionId));

  const practiceTrack = isCoreMode ? 'core' : 'academic';
  const taskKey = `${practiceTrack}:${taskMeta.skill}:${taskMeta.slug}`;
  const isInitialHydrating = hydratedTaskKey !== taskKey;
  const isRepeatSentence = taskMeta.slug === 'repeat-sentence';
  const isDescribeImage = taskMeta.slug === 'describe-image';
  const isWriteEssay = taskMeta.slug === 'write-essay';
  const isSpokenSummary = taskMeta.hasSpokenSummaryEditor;
  const isMcq = isMcqTask(taskMeta.slug);
  const listeningChoiceWithStem = isListeningChoiceWithStem(taskMeta.skill, taskMeta.slug);
  const isStemlessChoice = isStemlessListeningChoice(taskMeta.skill, taskMeta.slug);
  const isReorder = taskMeta.slug === REORDER_TASK;
  const isDragDrop = taskMeta.hasDragDropBlanks;
  const isTypedBlanks = isListeningTypedBlanks(taskMeta.skill, taskMeta.slug);
  const isHiw = isHighlightIncorrectTask(taskMeta.skill, taskMeta.slug);
  const isWfd = isWriteFromDictationTask(taskMeta.skill, taskMeta.slug);
  const hasAttemptTimer = taskMeta.skill !== 'speaking' || Boolean(taskMeta.responseTimeLimitSeconds);
  const hasPassageStatus = taskMeta.skill !== 'speaking';
  const isSituation = taskMeta.slug === 'respond-to-a-situation';
  const isShortAnswer = taskMeta.slug === 'answer-short-question';
  const hasSpeakingSample = findPracticeTaskMeta(taskMeta.skill, taskMeta.slug).supportsAiSample === true;

  const recordDurationSeconds = RECORD_SECONDS_BY_TASK[taskMeta.slug] || DEFAULT_RECORD_SECONDS;
  const initialPrepSeconds = isSituation ? 10 : taskMeta.hasAudioPrompt
    ? DEFAULT_AUDIO_PROMPT_PREP_SECONDS
    : DEFAULT_PREP_SECONDS;

  const [micAutoStart] = useState(true);
  const [selectedMicId, setSelectedMicId] = useState('comm-realtek');
  const [micModalOpen, setMicModalOpen] = useState(false);
  const [noiseConfig, setNoiseConfig] = useState({ enabled: false, scope: 'question', volume: 72 });
  const [noiseModalOpen, setNoiseModalOpen] = useState(false);
  const [dictionaryWord, setDictionaryWord] = useState(null);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [notesById, setNotesById] = useState({});
  const [appearedModalOpen, setAppearedModalOpen] = useState(false);
  const [appearedLogsById, setAppearedLogsById] = useState({});
  const [bannerToast, setBannerToast] = useState('');
  const [bannerToastType, setBannerToastType] = useState('success');
  const [recorderState, setRecorderState] = useState('idle');
  const [attemptNumber, setAttemptNumber] = useState(0);
  const [promptAudioPlaying, setPromptAudioPlaying] = useState(false);
  const [promptAudioWaiting, setPromptAudioWaiting] = useState(() => Boolean(taskMeta.hasAudioPrompt));
  const [completedQuestionVideo, setCompletedQuestionVideo] = useState(null);
  const [prepSecondsLeft, setPrepSecondsLeft] = useState(initialPrepSeconds);
  const [recordElapsed, setRecordElapsed] = useState(0);
  const [submittedScoreModal, setSubmittedScoreModal] = useState(null);
  const [promptVolumePct, setPromptVolumePct] = useState(loadProfileVolumePct);
  const handleVolumeChange = (nextVal) => {
    setPromptVolumePct(saveProfileVolumePct(nextVal));
  };

  const [responseText, setResponseText] = useState('');
  const [blankSelections, setBlankSelections] = useState({});
  const [selectedChoices, setSelectedChoices] = useState([]);
  const [reorderAttempt, setReorderAttempt] = useState(null);
  const [highlightedWords, setHighlightedWords] = useState([]);
  const [recordedAudioData, setRecordedAudioData] = useState(null);

  const [difficultyVote, setDifficultyVote] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);

  const [activeBottomTab, setActiveBottomTab] = useState('my-score');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [myScoresByQuestion, setMyScoresByQuestion] = useState({});
  const historyResetRef = useRef(false);
  const submitTimerRef = useRef(null);
  const startedAtRef = useRef(null);
  const communityTabsRef = useRef(null);
  const voiceRecorderRef = useRef(null);
  const pendingCaptureRef = useRef(null);
  const startRecordingRef = useRef(null);
  const stopRecordingRef = useRef(null);

  const questions = useMemo(
    () => dbQuestions.map(q => ({
      ...q,
      ...questionsById[q.id],
      practicedCount: myScoresByQuestion[q.id]?.length || 0,
    })),
    [dbQuestions, questionsById, myScoresByQuestion]
  );

  const activeQuestion =
    questions.find((q) => q.id === selectedQuestion?.id) || questions[0] || null;
  const hasTrackSamples = supportsTrackSampleAnswers(taskMeta.skill, taskMeta.slug);
  const modelSample = activeQuestion?.modelAnswer?.sampleAnswer;
  const savedSample = !hasSpeakingSample && hasTrackSamples && typeof modelSample === 'string' ? modelSample.trim() : '';
  const attemptKey = `${taskKey}:${activeQuestion?.id}:${attemptNumber}`;
  const startAttemptTimer = useCallback(() => {
    if (startedAtRef.current?.attemptKey !== attemptKey) {
      startedAtRef.current = { attemptKey, time: performance.now() };
    }
  }, [attemptKey]);
  const currentMyScores = activeQuestion ? myScoresByQuestion[activeQuestion.id] || [] : [];
  const latestAttempt = hasSpeakingSample
    ? currentMyScores.find((attempt) => attempt.track === practiceTrack && attempt.taskSlug === taskMeta.slug)
    : null;
  const latestTranscript = latestAttempt?.detectedTranscript;
  const speakingSampleKey = hasSpeakingSample && activeQuestion
    ? JSON.stringify([
      taskKey,
      activeQuestion.id,
      latestAttempt?.evaluationId,
      activeQuestion.contentSnippet,
      activeQuestion.transcriptText,
      isDescribeImage ? activeQuestion.imageUrl : undefined,
    ])
    : undefined;
  const questionVideoUrl = taskMeta.hasOptionalQuestionVisuals ? activeQuestion?.videoUrl : '';
  const questionVideoKey = questionVideoUrl ? `${activeQuestion.id}:${attemptNumber}:${questionVideoUrl}` : null;
  const waitingForQuestionVideo = Boolean(questionVideoKey && questionVideoKey !== completedQuestionVideo);
  const currentIndex = activeQuestion
    ? Math.max(0, questions.findIndex((q) => q.id === activeQuestion.id))
    : -1;

  const questionReadiness = useMemo(
    () => evaluateQuestionReadiness(taskMeta, activeQuestion),
    [taskMeta, activeQuestion]
  );
  const modelAnswer = activeQuestion?.modelAnswer;
  const reorderParagraphs = useMemo(() => getReorderParagraphs(modelAnswer), [modelAnswer]);
  const reorderKey = isReorder && questionReadiness.ready
    ? JSON.stringify([taskKey, activeQuestion.id, attemptNumber, reorderParagraphs]) : null;
  const currentReorderAttempt = reorderAttempt?.key === reorderKey ? reorderAttempt : null;
  const reorderSource = currentReorderAttempt?.source;
  const questionReference = useMemo(
    () => getPracticeQuestionText(taskMeta, activeQuestion, reorderSource),
    [taskMeta, activeQuestion, reorderSource],
  );
  const reorderAnswerOrder = showAnswer && reorderSource
    ? getCorrectParagraphIds(reorderSource).map((id) => getParagraphLabel(reorderSource.findIndex((paragraph) => paragraph.id === id)))
    : undefined;
  useEffect(() => {
    if (!reorderKey) return;
    const source = shuffleParagraphs(reorderParagraphs);
    setReorderAttempt((previous) => previous?.key === reorderKey ? previous : { key: reorderKey, source, targetIds: [] });
  }, [reorderKey, reorderParagraphs]);

  useEffect(() => {
    if (hasAttemptTimer && !taskMeta.hasAudioPrompt && !drawerOpen && !isInitialHydrating && questionReadiness.ready) {
      startAttemptTimer();
    }
  }, [hasAttemptTimer, taskMeta.hasAudioPrompt, drawerOpen, isInitialHydrating, questionReadiness.ready, startAttemptTimer]);

  const hasStudentResponse = useMemo(() => {
    if (!questionReadiness.ready) return false;
    if (isReorder) return Boolean(currentReorderAttempt?.targetIds.length);
    if (taskMeta.skill === 'speaking') {
      return (
        recorderState === 'recording' ||
        (recorderState === 'recorded' && Boolean(recordedAudioData))
      );
    }
    const model = activeQuestion?.modelAnswer || {};
    const hasBlanks =
      taskMeta.hasDropdownBlanks ||
      taskMeta.hasDragDropBlanks ||
      Array.isArray(model.answers || model.typedBlanksAnswers || taskMeta.typedBlanksAnswers);
    if (hasBlanks) {
      return Object.values(blankSelections || {}).some((val) => String(val || '').trim().length > 0);
    }
    if (Array.isArray(model.mcqOptions || taskMeta.mcqOptions)) {
      return Array.isArray(selectedChoices) && selectedChoices.length > 0;
    }
    if (model.highlightIncorrectWords || taskMeta.highlightIncorrectWords) {
      return Array.isArray(highlightedWords) && highlightedWords.length > 0;
    }
    return Boolean(responseText.trim());
  }, [
    questionReadiness.ready,
    isReorder,
    currentReorderAttempt,
    taskMeta,
    activeQuestion,
    recorderState,
    recordedAudioData,
    blankSelections,
    selectedChoices,
    highlightedWords,
    responseText,
  ]);

  // Start the recording countdown only when the question and its prompt are ready.
  useEffect(() => {
    if (
      isInitialHydrating ||
      drawerOpen ||
      !questionReadiness.ready ||
      taskMeta.skill !== 'speaking' ||
      recorderState !== 'idle' ||
      !micAutoStart ||
      waitingForQuestionVideo ||
      promptAudioPlaying ||
      promptAudioWaiting
    ) {
      return undefined;
    }
    if (prepSecondsLeft === 0) {
      startRecordingRef.current?.();
      return;
    }
    const timer = setTimeout(() => setPrepSecondsLeft(prev => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [isInitialHydrating, drawerOpen, questionReadiness.ready, taskMeta.skill, recorderState, micAutoStart, prepSecondsLeft, promptAudioPlaying, promptAudioWaiting, waitingForQuestionVideo]);

  useEffect(() => {
    setPromptAudioPlaying(false);
  }, [questionVideoUrl]);

  // Smooth 60fps progress timer while recording
  useEffect(() => {
    if (recorderState !== 'recording') return undefined;
    const startedAt = performance.now();
    let rafId = 0;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      const elapsedSec = (performance.now() - startedAt) / 1000;
      if (elapsedSec >= recordDurationSeconds) {
        setRecordElapsed(recordDurationSeconds);
        stopped = true;
        stopRecordingRef.current?.();
        return;
      }
      setRecordElapsed(elapsedSec);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    };
  }, [recorderState, recordDurationSeconds]);

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    let needsInitialSelection = true;
    let loadedRevision = null;
    let latestRevision = null;
    const params = {
      track: isCoreMode ? 'core' : 'academic',
      skill: taskMeta.skill,
      taskSlug: taskMeta.slug,
      signal: controller.signal,
    };
    const loadQuestions = async () => {
      if (loading || controller.signal.aborted) return;
      loading = true;
      const revisionAtStart = latestRevision;
      let revision = null;
      try {
        const rows = await fetchDynamicTaskQuestions({
          ...params,
          allPages: true,
          onRevision: (value) => { revision = value; },
        });
        if (controller.signal.aborted) return;
        loadedRevision = revision;
        setDbQuestions(rows);
        setQuestionLoadFailed(false);
        if (needsInitialSelection && rows.length) {
          const reference = requestedQuestionId.replace(/^#/, '').toUpperCase();
          const firstQuestion = rows.find((q) => q.id === requestedQuestionId) ||
            rows.find((q) => String(q.dbId) === reference || getQuestionReference(q) === reference) || rows[0];
          setSelectedQuestion(firstQuestion);
          needsInitialSelection = false;
        }
      } catch {
        if (!controller.signal.aborted) setQuestionLoadFailed(true);
      } finally {
        loading = false;
        if (!controller.signal.aborted) setHydratedTaskKey(taskKey);
        if (latestRevision !== revisionAtStart) refreshChangedQuestions();
      }
    };

    const refreshChangedQuestions = () => {
      if (!document.hidden && latestRevision && latestRevision !== loadedRevision) loadQuestions();
    };

    const updates = openPracticeQuestionUpdates(params);
    updates?.addEventListener('message', ({ lastEventId }) => {
      if (lastEventId === latestRevision) return;
      latestRevision = lastEventId;
      refreshChangedQuestions();
    });
    document.addEventListener('visibilitychange', refreshChangedQuestions);
    loadQuestions();

    return () => {
      controller.abort();
      updates?.close();
      document.removeEventListener('visibilitychange', refreshChangedQuestions);
    };
  }, [taskKey, isCoreMode, taskMeta.skill, taskMeta.slug, requestedQuestionId, questionLoadAttempt]);

  useEffect(() => {
    let active = true;
    const track = isCoreMode ? 'core' : 'academic';
    fetchTaskEvaluationsGrouped({ track, skill: taskMeta.skill, taskSlug: taskMeta.slug })
      .then((groupedHistory) => {
        if (!active || historyResetRef.current) return;
        setMyScoresByQuestion((scores) => {
          const mergedScores = { ...scores };
          for (const [qid, rows] of Object.entries(groupedHistory)) {
            const currentScores = scores[qid] || [];
            const currentIds = new Set(currentScores.map(({ id }) => id));
            const history = mapStoredEvaluations(rows).filter(({ id }) => !currentIds.has(id));
            mergedScores[qid] = [...currentScores, ...history];
          }
          return mergedScores;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCoreMode, taskMeta.skill, taskMeta.slug]);

  const retryQuestionLoad = () => {
    setHydratedTaskKey('');
    setQuestionLoadAttempt((attempt) => attempt + 1);
  };

  useEffect(() => {
    return () => {
      if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
      voiceRecorderRef.current?.abort();
      voiceRecorderRef.current = null;
    };
  }, []);

  const resetInputsForNewQuestion = (targetQuestion) => {
    const isRedo = !targetQuestion;
    startedAtRef.current = null;
    const repeatQuestion = isRedo || ((isReorder || isSpokenSummary) && targetQuestion.id === activeQuestion?.id);
    setAttemptNumber(number => repeatQuestion ? number + 1 : 0);
    voiceRecorderRef.current?.abort();
    voiceRecorderRef.current = null;
    pendingCaptureRef.current = null;
    setRecorderState('idle');
    setPromptAudioPlaying(false);
    setCompletedQuestionVideo(null);
    setPromptAudioWaiting(Boolean(taskMeta.hasAudioPrompt));
    setPrepSecondsLeft(initialPrepSeconds);
    setRecordElapsed(0);
    setSubmittedScoreModal(null);
    setRecordedAudioData(null);
    setResponseText('');
    setBlankSelections({});
    setSelectedChoices([]);
    if (isReorder) setReorderAttempt(null);
    setHighlightedWords([]);
    setShowAnswer(false);
    setDifficultyVote('');
    if (targetQuestion) {
      setSelectedQuestion(targetQuestion);
    }
  };

  const handleToggleBookmark = (questionId, colorId = 'red') => {
    setQuestionsById((prev) => {
      const target = questions.find((q) => q.id === questionId);
      const isClearing =
        colorId ? target?.bookmarkColor === colorId && target?.bookmarked : target?.bookmarked;
      return {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          bookmarked: !isClearing,
          bookmarkColor: isClearing ? null : colorId || 'red',
        },
      };
    });
  };

  const handleResetPractice = () => {
    const resetMap = {};
    for (const q of dbQuestions) {
      resetMap[q.id] = { bookmarked: false };
    }
    setQuestionsById(resetMap);
    historyResetRef.current = true;
    setMyScoresByQuestion({});
    resetInputsForNewQuestion(dbQuestions[0]);
  };

  const handleStartRecording = async () => {
    if (!questionReadiness.ready) {
      setBannerToastType('error');
      setBannerToast(questionReadiness.reason);
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => setBannerToast(''), 4500);
      return;
    }
    if (voiceRecorderRef.current) return;
    stopPronunciation();
    if (taskMeta.hasAudioPrompt || questionVideoKey) pauseAllPageAudioPlayers();
    const controller = createVoiceRecorderController(isRepeatSentence ? {
      maxSeconds: REPEAT_SENTENCE_SECONDS,
      onDeadline: () => {
        if (controller === voiceRecorderRef.current) stopRecordingRef.current?.();
      },
    } : undefined);
    voiceRecorderRef.current = controller;
    pendingCaptureRef.current = null;
    setRecorderState('starting');
    setRecordedAudioData(null);
    setRecordElapsed(0);
    const { active } = await controller.start();
    if (voiceRecorderRef.current !== controller) {
      controller.abort();
      return;
    }
    if (active) {
      setRecorderState('recording');
    } else {
      voiceRecorderRef.current = null;
      setRecorderState('unavailable');
      setBannerToastType('error');
      setBannerToast('Microphone unavailable. Check microphone access and click Start to retry.');
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => setBannerToast(''), 4500);
    }
  };

  const handleStopRecording = () => {
    if (pendingCaptureRef.current) return pendingCaptureRef.current;
    const controller = voiceRecorderRef.current;
    if (!controller) return null;
    setRecorderState('stopping');
    pendingCaptureRef.current = controller.stop().then(captured => {
      if (controller === voiceRecorderRef.current) {
        setRecordedAudioData(captured);
        setRecorderState(captured ? 'recorded' : 'unavailable');
        if (!captured) {
          voiceRecorderRef.current = null;
          setBannerToastType('error');
          setBannerToast('Recording could not be saved. Click Start to try again.');
        }
      } else if (captured?.objectUrl) {
        URL.revokeObjectURL(captured.objectUrl);
      }
      return captured;
    });
    return pendingCaptureRef.current;
  };

  useEffect(() => {
    startRecordingRef.current = handleStartRecording;
    stopRecordingRef.current = handleStopRecording;
  });

  const handleSubmitAttempt = async () => {
    if (!activeQuestion || isSubmitting) return;
    if (!questionReadiness.ready) {
      setBannerToastType('error');
      setBannerToast(questionReadiness.reason);
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => setBannerToast(''), 4500);
      return;
    }
    if (!hasStudentResponse) {
      setBannerToastType('error');
      setBannerToast(
        taskMeta.skill === 'speaking'
          ? 'Please record your audio response before submitting.'
          : 'Please enter or select your answer before submitting.'
      );
      clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => setBannerToast(''), 4500);
      return;
    }
    setIsSubmitting(true);
    stopPronunciation();
    pauseAllPageAudioPlayers();
    setActiveBottomTab('my-score');

    const start = startedAtRef.current?.time;
    const elapsedSeconds = start == null ? null : Math.round((performance.now() - start) / 1000);
    let latestAudio = recordedAudioData;
    if (taskMeta.skill === 'speaking') {
      const capture = pendingCaptureRef.current ||
        (recorderState === 'recording' && handleStopRecording());
      if (capture) latestAudio = await capture;
    }

    try {
      const effectiveModelAnswer = {
        ...activeQuestion.modelAnswer,
        ...(taskMeta.mcqOptions && !activeQuestion.modelAnswer?.mcqOptions
          ? { mcqOptions: taskMeta.mcqOptions }
          : {}),
        ...(taskMeta.typedBlanksAnswers && !activeQuestion.modelAnswer?.typedBlanksAnswers
          ? { typedBlanksAnswers: taskMeta.typedBlanksAnswers }
          : {}),
        ...(taskMeta.highlightIncorrectWords && !activeQuestion.modelAnswer?.highlightIncorrectWords
          ? { highlightIncorrectWords: taskMeta.highlightIncorrectWords }
          : {}),
      };

      const scored = await submitAttemptForScoring({
        sourceType: 'practice',
        questionId: activeQuestion.id,
        track: practiceTrack,
        skill: taskMeta.skill,
        taskSlug: taskMeta.slug,
        taskTitle: taskMeta.title,
        promptText: activeQuestion.contentSnippet || taskMeta.promptText || '',
        transcriptText: activeQuestion.transcriptText || '',
        modelAnswer: effectiveModelAnswer,
        response: {
          responseText,
          ...(taskMeta.hasDropdownBlanks ? { dropdownSelections: blankSelections } : { blankSelections }),
          selectedChoices,
          ...(isReorder && {
            reorderTargetIds: currentReorderAttempt.targetIds,
            reorderSourceIds: currentReorderAttempt.source.map(({ id }) => id),
          }),
          highlightedWords,
          audioBase64: latestAudio?.audioBase64 || '',
          audioMimeType: String(latestAudio?.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm',
          durationSeconds: hasAttemptTimer
            ? elapsedSeconds
            : Math.max(latestAudio?.exactDurationSec || latestAudio?.durationSeconds || recordElapsed || 0, 0),
          isSilent: Boolean(latestAudio?.isSilent),
          waveformBars: latestAudio?.waveformBars || null,
        },
      });

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')} ${now.toLocaleDateString('en-GB')}`;

      const newAttempt = {
        evaluationId: scored.evaluationId,
        track: scored.track,
        taskSlug: scored.taskSlug,
        id: scored.evaluationId ? `eval-${scored.evaluationId}` : `score-${Date.now()}`,
        timestamp: timeStr,
        score: scored.overallScore,
        content: scored.contentScore ?? scored.overallScore,
        fluency: scored.fluencyScore ?? scored.overallScore,
        pronunciation: scored.pronunciationScore ?? scored.overallScore,
        grammar: scored.grammarScore,
        spelling: scored.spellingScore,
        vocabulary: scored.vocabularyScore,
        writing: scored.breakdown?.writing,
        writtenSummary: scored.breakdown?.writtenSummary,
        spokenSummary: scored.breakdown?.spokenSummary,
        dropdownReview: scored.breakdown?.dropdownReview,
        dragDropReview: isDragDrop ? getDragDropReview(scored.breakdown) : undefined,
        typedBlanksReview: isTypedBlanks ? getTypedBlanksReview(scored.breakdown) : undefined,
        hiwReview: isHiw ? getHiwReview(scored.breakdown) : undefined,
        dictationReview: isWfd ? getDictationReview(scored.breakdown) : undefined,
        reorderReview: scored.breakdown?.reorderReview,
        mcqReview: scored.breakdown?.mcqReview,
        mcqDurationSeconds: scored.breakdown?.durationSeconds,
        feedbackSummary: scored.feedbackSummary,
        modelVersion: scored.modelVersion,
        detectedTranscript: scored.breakdown?.detectedTranscript || null,
        referencePassage: scored.breakdown?.referencePassage,
        comparisonMode: scored.breakdown?.comparisonMode,
        speechTokens: Array.isArray(scored.breakdown?.speechTokens)
          ? scored.breakdown.speechTokens
          : null,
        wordStats: scored.breakdown?.wordStats || null,
        waveformBars: latestAudio?.waveformBars || scored.breakdown?.waveformBars || null,
        audioUrl: scored.recordingUrl || latestAudio?.objectUrl || '',
        audioBase64: latestAudio?.audioBase64 || '',
        audioMimeType: latestAudio?.mimeType || 'audio/webm',
        isSilent: Boolean(latestAudio?.isSilent) || (scored.overallScore <= 0 && !scored.breakdown?.detectedTranscript),
        durationSeconds: elapsedSeconds ?? (latestAudio?.exactDurationSec || latestAudio?.durationSeconds || Math.round(recordElapsed) || 0),
        durationLabel: formatMMSS(elapsedSeconds ?? Math.max(1, Math.round(latestAudio?.durationSeconds || recordElapsed || 0))),
        shareToken: Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12),
        likes: 0,
        liked: false,
      };

      setMyScoresByQuestion((prev) => ({
        ...prev,
        [activeQuestion.id]: [newAttempt, ...(prev[activeQuestion.id] || [])],
      }));

      setSubmittedScoreModal(buildModalPayload(taskMeta, activeQuestion, newAttempt));
      recordTodayPracticeAttempt(isCoreMode ? 'core' : 'academic', taskMeta.code);
    } catch (err) {
      setBannerToastType('error');
      setBannerToast(toFriendlyUserError(err, 'Unable to submit your response right now. Please try again.'));
      if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
      submitTimerRef.current = setTimeout(() => {
        setBannerToast('');
        setBannerToastType('success');
      }, 4500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteScore = (scoreId) => {
    setMyScoresByQuestion((prev) => ({
      ...prev,
      [activeQuestion.id]: (prev[activeQuestion.id] || []).filter((item) => item.id !== scoreId),
    }));
  };

  const handleToggleLikeScore = (scoreId) => {
    setMyScoresByQuestion((prev) => ({
      ...prev,
      [activeQuestion.id]: (prev[activeQuestion.id] || []).map((item) =>
        item.id === scoreId
          ? {
              ...item,
              liked: !item.liked,
              likes: item.liked ? Math.max(0, item.likes - 1) : item.likes + 1,
            }
          : item
      ),
    }));
  };

  const handleShuffleQuestion = () => {
    if (questions.length <= 1) return;
    const offset = 1 + Math.floor(Math.random() * (questions.length - 1));
    resetInputsForNewQuestion(questions[(currentIndex + offset) % questions.length]);
  };

  const canShowAnswer =
    taskMeta.hasAudioPrompt ||
    taskMeta.hasDropdownBlanks ||
    isDragDrop ||
    Boolean(taskMeta.highlightIncorrectWords) ||
    Array.isArray(taskMeta.typedBlanksAnswers) ||
    Array.isArray(taskMeta.mcqOptions) ||
    isReorder;

  return (
    <div className="min-h-screen bg-[#f8fbfd] text-slate-800 flex flex-col font-sans relative">
      <PTEDashboardHeader />

      <QuestionBankSidebarDrawer
        key={`${taskMeta.skill}-${taskMeta.slug}`}
        isOpen={drawerOpen}
        isLoading={isInitialHydrating}
        onOpen={() => setDrawerOpen(true)}
        onClose={() => {
          setDrawerOpen(false);
          setHasEnteredQuestion(true);
        }}
        taskMeta={taskMeta}
        questions={questions}
        activeQuestionId={activeQuestion?.id}
        onSelectQuestion={resetInputsForNewQuestion}
        onToggleBookmark={handleToggleBookmark}
        onResetPractice={handleResetPractice}
        questionLoadFailed={questionLoadFailed}
        onRetryQuestionLoad={retryQuestionLoad}
      />

      <main inert={drawerOpen} aria-busy={isInitialHydrating} className="flex-1 w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {isInitialHydrating ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <CyanBarsLoader />
            <p className="text-xs font-semibold text-slate-500">Loading {taskMeta.title} questions...</p>
          </div>
        ) : !activeQuestion ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1a1f27] p-8 sm:p-12 text-center space-y-3 shadow-2xs">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#e3f4f6] dark:bg-cyan-950 px-3 py-1 text-xs font-bold text-[#15978d] dark:text-cyan-300">
              <span>{taskMeta.code}</span>
              <span>·</span>
              <span>{taskMeta.title}</span>
            </div>
            <h2 className="text-lg font-extrabold text-slate-800 dark:text-zinc-100">
              {questionLoadFailed ? 'Could not load questions' : 'No questions added yet'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              {questionLoadFailed
                ? 'Open the question bank to try again.'
                : `Questions saved in Super Admin for ${taskMeta.title} will appear here.`}
            </p>
          </div>
        ) : (
        <div className="space-y-5 opacity-100 transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none">
          <QuestionToolbarHeader
            taskMeta={taskMeta}
            activeQuestion={activeQuestion}
            questionTitle={isWriteEssay ? getEssayDisplayTitle(activeQuestion.title, activeQuestion.contentSnippet) : activeQuestion.title}
            showDifficulty={false}
            isCoreMode={isCoreMode}
            noiseEnabled={noiseConfig.enabled}
            onOpenMicModal={hasPassageStatus ? undefined : () => setMicModalOpen(true)}
            onOpenNoiseModal={hasPassageStatus ? undefined : () => setNoiseModalOpen(true)}
            onOpenDictionary={() => setDictionaryWord('')}
            onOpenNoteModal={() => setNoteModalOpen(true)}
            onSelectBookmarkColor={handleToggleBookmark}
            onOpenAppearedModal={() => setAppearedModalOpen(true)}
          />

        {taskMeta.skill === 'speaking' ? (
          <SpeakingRecorderPanel
            key={`${activeQuestion.id}:${attemptNumber}`}
            attemptNumber={attemptNumber}
            taskMeta={taskMeta}
            activeQuestion={activeQuestion}
            showAnswer={showAnswer && !isRepeatSentence && !hasSpeakingSample && !isShortAnswer}
            onLookupWord={setDictionaryWord}
            recorderState={recorderState}
            prepSecondsLeft={prepSecondsLeft}
            recordElapsed={recordElapsed}
            recordedAudioUrl={recordedAudioData?.objectUrl || ''}
            recordedMimeType={recordedAudioData?.mimeType}
            recordedDurationSec={recordedAudioData?.exactDurationSec || recordedAudioData?.durationSeconds || 0}
            recordedWaveformBars={recordedAudioData?.waveformBars || null}
            recorderRef={voiceRecorderRef}
            totalRecordSeconds={recordDurationSeconds}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            onPromptPlayingChange={(playing) => {
              setPromptAudioPlaying(playing);
              if ((taskMeta.hasAudioPrompt || questionVideoKey) && playing && recorderState === 'idle') {
                setPromptAudioWaiting(true);
                setPrepSecondsLeft(initialPrepSeconds);
                if (questionVideoKey) setCompletedQuestionVideo(null);
              }
            }}
            onPromptWaitingChange={setPromptAudioWaiting}
            onPromptEnded={() => {
              setPromptAudioWaiting(false);
              if (questionVideoKey) setCompletedQuestionVideo(questionVideoKey);
            }}
            waitingForQuestionVideo={waitingForQuestionVideo}
            promptAudioWaiting={promptAudioWaiting}
            autoPlayPrompt={hasEnteredQuestion}
            volumePct={promptVolumePct}
            onVolumeChange={handleVolumeChange}
            isQuestionReady={questionReadiness.ready}
            restrictionReason={questionReadiness.reason}
          />
        ) : (
          <TaskResponseInputs
            key={attemptKey}
            startedAtRef={startedAtRef}
            onStartAttempt={startAttemptTimer}
            questionActive={!drawerOpen}
            practicedCount={currentMyScores.length}
            attemptNumber={attemptNumber}
            taskMeta={taskMeta}
            activeQuestion={activeQuestion}
            showAnswer={showAnswer}
            volumePct={promptVolumePct}
            onVolumeChange={handleVolumeChange}
            isQuestionReady={questionReadiness.ready}
            restrictionReason={questionReadiness.reason}
            responseText={responseText}
            onChangeResponseText={setResponseText}
            blankSelections={blankSelections}
            onChangeBlankSelections={setBlankSelections}
            selectedChoices={selectedChoices}
            onChangeSelectedChoices={setSelectedChoices}
            reorderAttempt={currentReorderAttempt}
            onChangeReorderTarget={(targetIds) => setReorderAttempt((previous) => (
              previous?.key === reorderKey ? { ...previous, targetIds } : previous
            ))}
            highlightedWords={highlightedWords}
            onChangeHighlightedWords={setHighlightedWords}
          />
        )}

        <QuestionFooterControls
          key={isSpokenSummary || listeningChoiceWithStem || isStemlessChoice ? `footer:${attemptKey}` : speakingSampleKey ?? `${taskKey}:${activeQuestion.id}`}
          savedSamples={isWriteEssay ? getEssaySamples(activeQuestion.modelAnswer?.sampleResponses) : savedSample ? [savedSample] : undefined}
          onOpenPracticeHistory={(isSpokenSummary || isWriteEssay) && currentMyScores.length > 0 ? () => {
            setActiveBottomTab('my-score');
            communityTabsRef.current?.scrollIntoView({ block: 'start' });
          } : undefined}
          difficultyVote={difficultyVote}
          showScoringTips={!taskMeta.hasDropdownBlanks && !isDragDrop && !isMcq && !isSpokenSummary && !isWriteEssay}
          onVoteDifficulty={setDifficultyVote}
          isSubmitting={isSubmitting}
          submitDisabled={recorderState === 'starting' || !questionReadiness.ready || !hasStudentResponse}
          submitTitle={
            !questionReadiness.ready
              ? questionReadiness.reason
              : !hasStudentResponse
                ? taskMeta.skill === 'speaking'
                  ? 'Record audio before submitting'
                  : 'Complete your answer before submitting'
                : ''
          }
          canShowAnswer={canShowAnswer && !isSpokenSummary && !hasSpeakingSample && (!isReorder || Boolean(currentReorderAttempt)) && (!isDragDrop || questionReadiness.ready)}
          answerOrder={reorderAnswerOrder}
          script={(listeningChoiceWithStem || isStemlessChoice) && activeQuestion.transcriptText?.trim()
            ? questionReference
            : isSpokenSummary
            ? resolveQuestionScript(activeQuestion, undefined, activeQuestion.transcriptText?.trim() || undefined)
            : hasSpeakingSample && !isSituation && !isDescribeImage ? resolveQuestionScript(activeQuestion) : undefined}
          answerQuestionText={isShortAnswer
            ? activeQuestion.contentSnippet || activeQuestion.transcriptText || ''
            : ''}
          answerValues={isShortAnswer
            ? Array.isArray(activeQuestion.modelAnswer?.acceptedAnswers) && activeQuestion.modelAnswer.acceptedAnswers.length
              ? activeQuestion.modelAnswer.acceptedAnswers
              : activeQuestion.modelAnswer?.sampleAnswer
                ? [activeQuestion.modelAnswer.sampleAnswer]
                : activeQuestion.transcriptText
                  ? [activeQuestion.transcriptText]
                  : []
            : undefined}
          answerText={isRepeatSentence || isWfd
            ? activeQuestion.transcriptText || activeQuestion.contentSnippet || taskMeta.promptText
            : ''}
          showAnswer={showAnswer}
          onSubmit={handleSubmitAttempt}
          onRedo={() => resetInputsForNewQuestion(null)}
          onOpenTranslate={isDescribeImage ? undefined : () => setTranslateOpen(true)}
          onToggleAnswer={() => setShowAnswer((prev) => !prev)}
          aiSample={hasSpeakingSample ? {
            track: practiceTrack,
            taskSlug: taskMeta.slug,
            questionId: activeQuestion.id,
            questionTitle: activeQuestion.title,
            evaluationId: latestAttempt?.evaluationId,
            studentResponse: typeof latestTranscript === 'string' ? latestTranscript.trim() : '',
          } : undefined}
          onShuffle={handleShuffleQuestion}
          onPrev={() =>
            currentIndex > 0 && resetInputsForNewQuestion(questions[currentIndex - 1])
          }
          onNext={() =>
            currentIndex < questions.length - 1 &&
            resetInputsForNewQuestion(questions[currentIndex + 1])
          }
          currentIndex={currentIndex}
          totalCount={questions.length}
          onJumpToIndex={(idx) => resetInputsForNewQuestion(questions[idx])}
        />

        <BottomCommunityTabs
          sectionRef={communityTabsRef}
          key={taskMeta.skill === 'speaking' || isReorder || isDragDrop ? `${taskKey}:${activeQuestion.id}` : taskKey}
          track={isCoreMode ? 'core' : 'academic'}
          onSharingChange={(id, shared) => setMyScoresByQuestion(prev => ({
            ...prev,
            [activeQuestion.id]: (prev[activeQuestion.id] || []).map(item =>
              item.id === id ? { ...item, communityShared: shared } : item
            ),
          }))}
          activeTab={activeBottomTab}
          onChangeTab={setActiveBottomTab}
          isSubmitting={isSubmitting}
          taskMeta={taskMeta}
          activeQuestion={activeQuestion}
          myScores={currentMyScores}
          onDeleteMyScore={handleDeleteScore}
          onToggleLikeScore={handleToggleLikeScore}
        />
        </div>
        )}
      </main>

      <PTEDashboardTealFooter />

      {translateOpen && activeQuestion && (
        <TranslateModal
          questionId={activeQuestion.id}
          promptText={isReorder ? currentReorderAttempt?.source.map(({ text }) => text).join('\n\n') || ''
            : isHiw
              ? (activeQuestion.contentSnippet || activeQuestion.modelAnswer?.highlightIncorrectWords?.text || activeQuestion.transcriptText || taskMeta.promptText)
              : isTypedBlanks
                ? (activeQuestion.transcriptText || (activeQuestion.contentSnippet || '').replace(/\[\[[1-9]\d*\]\]/g, '____') || taskMeta.promptText)
                : activeQuestion.transcriptText || activeQuestion.contentSnippet || taskMeta.promptText}
          onClose={() => setTranslateOpen(false)}
        />
      )}

      {noiseModalOpen && (
        <ExamCentreNoiseModal
          initialEnabled={noiseConfig.enabled}
          initialScope={noiseConfig.scope}
          onClose={() => setNoiseModalOpen(false)}
          onSave={setNoiseConfig}
        />
      )}

      {dictionaryWord !== null && activeQuestion && (
        <DictionaryModal
          initialWord={dictionaryWord}
          passage={questionReference ?? resolveQuestionScript(
            activeQuestion,
            ((taskMeta.skill === 'speaking' || (taskMeta.hasAudioPrompt && !isHiw)) && activeQuestion.transcriptText?.trim()
              ? activeQuestion.transcriptText
              : '') ||
              activeQuestion.contentSnippet || taskMeta.promptText
          )}
          onClose={() => setDictionaryWord(null)}
          onAddToVocabBank={(word) => {
            setBannerToast(`"${word}" saved to Vocab-Bank!`);
            setTimeout(() => setBannerToast(''), 2500);
          }}
        />
      )}

      {micModalOpen && (
        <MicrophoneSetupModal
          initialMicId={selectedMicId}
          onClose={() => setMicModalOpen(false)}
          onSelectMic={(id) => {
            setSelectedMicId(id);
            setBannerToast('Microphone selected!');
            setTimeout(() => setBannerToast(''), 2200);
          }}
        />
      )}

      {noteModalOpen && activeQuestion && (
        <QuestionNoteModal
          initialNote={notesById[activeQuestion.id] || ''}
          onClose={() => setNoteModalOpen(false)}
          onSaveNote={(txt) => {
            setNotesById((prev) => ({ ...prev, [activeQuestion.id]: txt }));
            setBannerToast('Note saved!');
            setTimeout(() => setBannerToast(''), 2200);
          }}
        />
      )}

      {appearedModalOpen && activeQuestion && (
        <AppearedInExamModal
          appearedEntries={appearedLogsById[activeQuestion.id] || []}
          onClose={() => setAppearedModalOpen(false)}
          onSubmitAppeared={(entry) => {
            setAppearedLogsById((prev) => ({
              ...prev,
              [activeQuestion.id]: [entry, ...(prev[activeQuestion.id] || [])],
            }));
            setQuestionsById((prev) => ({
              ...prev,
              [activeQuestion.id]: {
                ...prev[activeQuestion.id],
                appearedCount: (activeQuestion.appearedCount || 0) + 1,
                prediction: true,
              },
            }));
            emitPortalNotification({
              title: 'You: confirmed APPEARED question',
              refTag: formatQuestionReference(activeQuestion),
              kind: 'alert-chat',
            });
            setBannerToast('Posted successfully!');
            setTimeout(() => setBannerToast(''), 2500);
          }}
          onDeleteAppeared={(entryId) => {
            setAppearedLogsById((prev) => ({
              ...prev,
              [activeQuestion.id]: (prev[activeQuestion.id] || []).filter(
                (item) => item.id !== entryId
              ),
            }));
            setQuestionsById((prev) => ({
              ...prev,
              [activeQuestion.id]: {
                ...prev[activeQuestion.id],
                appearedCount: Math.max(0, (activeQuestion.appearedCount || 1) - 1),
              },
            }));
          }}
        />
      )}

      {submittedScoreModal && (
        <ScoreAnalysisModal
          taskMeta={submittedScoreModal.meta}
          row={submittedScoreModal.row}
          onClose={() => setSubmittedScoreModal(null)}
        />
      )}

      {bannerToast && (
        <div className="fixed top-20 right-6 z-50 w-72 rounded-lg bg-white shadow-xl border border-slate-100 overflow-hidden">
          <div className="px-4 py-3 flex items-center gap-3">
            <span
              className={`w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${
                bannerToastType === 'error' ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            >
              {bannerToastType === 'error' ? '!' : '✓'}
            </span>
            <span className="text-xs font-semibold text-slate-600">{bannerToast}</span>
          </div>
          <div className={`h-1 w-2/3 ${bannerToastType === 'error' ? 'bg-rose-500' : 'bg-emerald-500'}`} />
        </div>
      )}

    </div>
  );
}
