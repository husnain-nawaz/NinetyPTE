import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { advanceMockTiming, expireMockTiming, mockTimingDeadlines } from '../../../backend/shared/mockTestTiming.js';
import { MOCK_ANSWER_REQUIRED } from '../../../backend/shared/mockAnswerRules.js';
import { useNavigate } from 'react-router-dom';
import MockReportIssueModal, { MockActionToast } from '../MockReportIssueModal';
import ExamCentreNoiseModal, { ExamCentreNoiseButton } from './ExamCentreNoiseModal';
import useExamCentreNoise, { DEFAULT_EXAM_NOISE } from './useExamCentreNoise';
import { ExamNextConfirmDialog, ExamNoticeDialog } from './ExamDialogs';
import { MockExamFooter, MockExamHeader } from './MockExamChrome';
import {
  HeadphoneCheckScreen,
  HeadphoneReminderScreen,
  ImportantExamModal,
  MicrophoneCheckScreen,
  PartIntroScreen,
  PartsOverviewScreen,
  PersonalIntroductionScreen,
  ReadyToStartTestScreen,
  SpeakingTipsScreen,
  TestIntroductionScreen,
  WritingInstructionsScreen,
} from './MockExamOnboardingScreens';
import { MockExamCompletedScreen, MockExamQuestionStage } from './MockExamQuestionStage';
import {
  buildMockAttemptScore,
  buildMockExamQueue,
  formatCountdownHMS,
  getMockTestPartBreakdown,
  getPartIntroSpec,
} from './mockTestSessionStore';

function syncLocalMockClock(session, now) {
  const { state, completedAt } = expireMockTiming(session.timing, session.timingPosition, now);
  if (completedAt !== undefined) return { ...session, remainingSeconds: 0, finishedAt: completedAt };
  const { deadline } = mockTimingDeadlines(session.timing, state);
  const remainingSeconds = Math.ceil((deadline - now) / 1000);
  if (state === session.timingPosition && remainingSeconds === session.remainingSeconds) return session;
  return { ...session, timingPosition: state, currentQuestionIndex: state.ordinal, remainingSeconds };
}

/**
 * Full-screen Pearson-style single mock test runner supporting onboarding alerts,
 * Personal Introduction, Part tables, Speaking countdown & waveform capture, Exam Centre
 * Noise modal, Light/Dark theme toggle, validation/confirmation dialogs, and Save & Exit.
 */
export default function MockTestExamShell({
  initialSession,
  staffReview = false,
  isCore,
  trackLabel,
  viewScoreRoute,
  onPersistSession,
  onFinishAttempt,
  onSaveAndExit,
}) {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => {
    if (initialSession.mode !== 'timed' || initialSession.stage !== 'questions' || initialSession.deadline) return initialSession;
    const savedAt = Date.parse(initialSession.updatedAt) || Date.now();
    return { ...initialSession, deadline: savedAt + initialSession.remainingSeconds * 1000 };
  });
  const [completedScore, setCompletedScore] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [noticeMessage, setNoticeMessage] = useState('');
  const [confirmNextOpen, setConfirmNextOpen] = useState(false);
  const [noiseModalOpen, setNoiseModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [personalIntroSeconds, setPersonalIntroSeconds] = useState(25);
  const [partIntroSeconds, setPartIntroSeconds] = useState(116);
  const [pendingPartIntro, setPendingPartIntro] = useState(null);
  const [busyRecorder, setBusyRecorder] = useState(null);
  const finished = useRef(false);

  const testItem = session.testItem;
  const darkMode = Boolean(session.darkMode);
  const examNoise = session.examNoise || DEFAULT_EXAM_NOISE;

  const breakdown = useMemo(() => getMockTestPartBreakdown(testItem, isCore), [testItem, isCore]);
  const questionQueue = useMemo(() => buildMockExamQueue(testItem, isCore), [testItem, isCore]);
  const part1Spec = useMemo(() => getPartIntroSpec(1, testItem, isCore), [testItem, isCore]);
  const part2Spec = useMemo(() => getPartIntroSpec(2, testItem, isCore), [testItem, isCore]);
  const part3Spec = useMemo(() => getPartIntroSpec(3, testItem, isCore), [testItem, isCore]);

  const activeQuestionItem =
    questionQueue[Math.min(session.currentQuestionIndex || 0, Math.max(0, questionQueue.length - 1))];
  const isPersonalIntro = session.stage === 'onboarding' && session.onboardingStep === 6;
  const activeRecorder = session.stage === 'questions' ? activeQuestionItem?.index : isPersonalIntro ? 'intro' : null;
  const recording = activeRecorder != null && busyRecorder === activeRecorder;
  const currentAnswer = session.answersByIndex?.[session.currentQuestionIndex];
  const answered = isPersonalIntro ? Boolean(session.personalIntroRecorded)
    : hasCustomMockAnswer(activeQuestionItem, currentAnswer);
  const needsResponse = !staffReview && (isPersonalIntro || (session.stage === 'questions' && activeQuestionItem && !pendingPartIntro));
  const waitingForAudio = needsResponse && !isPersonalIntro && activeQuestionItem.skillGroup === 'Listening' && !currentAnswer?.clipPlayed;
  const responseHint = waitingForAudio ? 'Wait for the question audio to finish.'
    : needsResponse && !answered ? MOCK_ANSWER_REQUIRED : '';

  const sectionCounterLabel = useMemo(() => {
    if (!activeQuestionItem) return '1 of 1';
    const sameGroup = questionQueue.filter((q) => q.skillGroup === activeQuestionItem.skillGroup);
    const idxInGroup = sameGroup.findIndex((q) => q.index === activeQuestionItem.index);
    return `${idxInGroup >= 0 ? idxInGroup + 1 : 1} of ${sameGroup.length || 1}`;
  }, [activeQuestionItem, questionQueue]);

  const complete = useCallback((current) => {
    if (finished.current) return;
    finished.current = true;
    const result = buildMockAttemptScore(testItem, current, trackLabel, isCore);
    setCompletedScore(result);
    setConfirmNextOpen(false);
    setSession((previous) => ({ ...previous, stage: 'completed' }));
    onFinishAttempt(result);
  }, [isCore, onFinishAttempt, testItem, trackLabel]);

  useEffect(() => {
    if (session.stage === 'questions' && (session.finishedAt || (session.deadline && Date.now() >= session.deadline))) {
      complete({ ...session, remainingSeconds: 0 });
    }
  }, [complete, session]);

  useEffect(() => {
    if (session.stage === 'completed' || completedScore) return;
    onPersistSession(session);
  }, [session, completedScore, onPersistSession]);

  // Live exam countdown & per-question elapsed time during question stage
  useEffect(() => {
    if (session.stage !== 'questions' || session.modalStep < 2 || Boolean(pendingPartIntro)) {
      return undefined;
    }
    const timer = setInterval(() => {
      setSession((prev) => {
        if (prev.stage !== 'questions') return prev;
        if (prev.timingPosition) {
          if (prev.finishedAt) return prev;
          const now = Date.now();
          const current = syncLocalMockClock(prev, now);
          if (current === prev || current.currentQuestionIndex !== prev.currentQuestionIndex || current.finishedAt) return current;
          const qIdx = current.currentQuestionIndex;
          return { ...current, answersByIndex: { ...current.answersByIndex, [qIdx]: {
            ...current.answersByIndex[qIdx], timeSpentSeconds: Math.floor((now - current.timingPosition.questionStartedAt) / 1000),
          } } };
        }
        const qIdx = prev.currentQuestionIndex || 0;
        const curAns = prev.answersByIndex?.[qIdx] || {};
        const remainingSeconds = prev.deadline ? Math.max(0, Math.ceil((prev.deadline - Date.now()) / 1000))
          : Math.max(0, (prev.remainingSeconds || 0) - 1);
        if (prev.deadline && remainingSeconds === prev.remainingSeconds) return prev;
        return {
          ...prev,
          remainingSeconds,
          answersByIndex: {
            ...prev.answersByIndex,
            [qIdx]: {
              ...curAns,
              timeSpentSeconds: (curAns.timeSpentSeconds || 0) + 1,
            },
          },
        };
      });
    }, session.deadline || session.timing ? 250 : 1000);
    return () => clearInterval(timer);
  }, [session.stage, session.modalStep, pendingPartIntro, session.deadline, session.timing]);

  useEffect(() => {
    if (!session.timing) return;
    setConfirmNextOpen(false);
    setNoticeMessage('');
  }, [session.currentQuestionIndex, session.timing]);

  // Personal Introduction & Part Intro short header countdowns
  useEffect(() => {
    if (session.modalStep < 2) return undefined;
    const isPersonalIntro = session.stage === 'onboarding' && session.onboardingStep === 6;
    const isPartIntro =
      (session.stage === 'onboarding' && session.onboardingStep === 8) || Boolean(pendingPartIntro);
    if (!isPersonalIntro && !isPartIntro) return undefined;

    const timer = setInterval(() => {
      if (isPersonalIntro) {
        setPersonalIntroSeconds((s) => Math.max(0, s - 1));
      } else {
        setPartIntroSeconds((s) => Math.max(0, s - 1));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [session.stage, session.modalStep, session.onboardingStep, pendingPartIntro]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useExamCentreNoise(examNoise, session.stage === 'questions' && activeQuestionItem ? {
    index: session.currentQuestionIndex,
    skill: activeQuestionItem.taskMeta.skill,
    taskSlug: activeQuestionItem.taskMeta.slug,
  } : null);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleToggleDarkMode = () => {
    setSession((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  };

  const handleAcknowledgeModal = () => {
    setSession((prev) => ({
      ...prev,
      modalStep: Math.min(2, (prev.modalStep || 0) + 1),
    }));
  };

  function handleRecordingBusy(busy) {
    setBusyRecorder(busy ? activeRecorder : null);
  }

  const performAdvanceStep = () => {
    setConfirmNextOpen(false);
    if (responseHint || (recording && !staffReview)) return;

    if (session.deadline && Date.now() >= session.deadline) {
      complete({ ...session, remainingSeconds: 0 });
      return;
    }

    if (pendingPartIntro) {
      if (pendingPartIntro === '3-headset') {
        setPendingPartIntro(3);
        return;
      }
      setPendingPartIntro(null);
      return;
    }

    if (session.stage === 'onboarding') {
      if (session.onboardingStep < 8) {
        setSession((prev) => ({ ...prev, onboardingStep: prev.onboardingStep + 1 }));
        return;
      }
      const now = Date.now();
      setSession((prev) => {
        const next = { ...prev, stage: 'questions', currentQuestionIndex: 0 };
        if (prev.timing) return syncLocalMockClock({ ...next, examStartedAt: now,
          timingPosition: advanceMockTiming(prev.timing, {}, 0, now),
        }, now);
        return prev.mode === 'timed' ? { ...next, deadline: now + prev.remainingSeconds * 1000 } : next;
      });
      return;
    }

    if (session.stage === 'questions') {
      const now = Date.now();
      if (session.timingPosition) {
        const live = syncLocalMockClock(session, now);
        if (live.finishedAt || live.currentQuestionIndex !== session.currentQuestionIndex) { setSession(live); return; }
      }
      if (session.currentQuestionIndex < questionQueue.length - 1) {
        const currentItem = questionQueue[session.currentQuestionIndex];
        const nextIdx = session.currentQuestionIndex + 1;
        const nextItem = questionQueue[nextIdx];

        if (!session.timing && currentItem && nextItem && currentItem.partLabel !== nextItem.partLabel) {
          setPartIntroSeconds(119);
          setPendingPartIntro(nextItem.skillGroup === 'Reading' ? 2 : '3-headset');
        }

        setSession((prev) => {
          if (prev.currentQuestionIndex !== session.currentQuestionIndex || prev.finishedAt) return prev;
          const next = {
            ...prev, currentQuestionIndex: nextIdx,
            answersByIndex: {
              ...prev.answersByIndex,
              [prev.currentQuestionIndex]: { ...prev.answersByIndex?.[prev.currentQuestionIndex], visited: true },
            },
          };
          return prev.timingPosition ? syncLocalMockClock({ ...next,
            timingPosition: advanceMockTiming(prev.timing, prev.timingPosition, nextIdx, now),
          }, now) : next;
        });
        return;
      }

      complete(session);
    }
  };

  const handleClickNextButton = () => {
    if (pendingPartIntro) {
      performAdvanceStep();
      return;
    }

    if (session.stage === 'onboarding') {
      if (session.onboardingStep === 5 && !session.writingStyle && !staffReview) {
        setNoticeMessage('Please select a writing style before continuing.');
        return;
      }
      if (isPersonalIntro && answered) setConfirmNextOpen(true);
      else performAdvanceStep();
      return;
    }

    if (session.stage === 'questions' && activeQuestionItem && !responseHint && (staffReview || !recording)) {
      if (staffReview && !answered) performAdvanceStep();
      else setConfirmNextOpen(true);
    }
  };

  const handleUpdateNoise = (nextNoise) => {
    setSession((prev) => ({
      ...prev,
      examNoise: {
        ...nextNoise,
        targetQuestionIndex: prev.currentQuestionIndex,
        targetTaskSlug: activeQuestionItem?.taskMeta?.slug || null,
      },
    }));
  };

  const bodySurfaceClass = darkMode ? 'bg-[#333333] text-zinc-100' : 'bg-white text-slate-800';

  const showTopCounterHUD =
    session.stage === 'questions' ||
    Boolean(pendingPartIntro) ||
    (session.stage === 'onboarding' &&
      (session.onboardingStep === 6 || session.onboardingStep === 8));

  const topTimerDisplay =
    pendingPartIntro
      ? formatCountdownHMS(partIntroSeconds)
      : session.stage === 'questions'
        ? formatCountdownHMS(session.remainingSeconds)
        : session.onboardingStep === 6
          ? formatCountdownHMS(personalIntroSeconds)
          : formatCountdownHMS(partIntroSeconds);

  const topCounterLabel =
    pendingPartIntro
      ? null
      : session.stage === 'questions'
        ? sectionCounterLabel
        : session.onboardingStep === 6
          ? '1 of 1'
          : null;

  return (
    <div data-mock-exam-workspace data-page-scroll-lock="always" className="fixed inset-0 z-50 flex flex-col font-sans select-none">
      {/* Pre-Exam Important Alert Popups */}
      {session.modalStep < 2 && (
        <ImportantExamModal modalStep={session.modalStep} onAcknowledge={handleAcknowledgeModal} />
      )}

      {/* Validation Notice / Question Confirmation Popups */}
      {noticeMessage && (
        <ExamNoticeDialog
          message={noticeMessage}
          onClose={() => setNoticeMessage('')}
          darkMode={darkMode}
        />
      )}

      {confirmNextOpen && (
        <ExamNextConfirmDialog
          onClose={() => setConfirmNextOpen(false)}
          onConfirmNext={performAdvanceStep}
          darkMode={darkMode}
        />
      )}

      {noiseModalOpen && (
        <ExamCentreNoiseModal
          noiseState={examNoise}
          onUpdateNoise={handleUpdateNoise}
          onClose={() => setNoiseModalOpen(false)}
          darkMode={darkMode}
        />
      )}

      {reportModalOpen && (
        <MockReportIssueModal
          contextTitle={testItem.title}
          onClose={() => setReportModalOpen(false)}
          onSubmitted={() => {
            setToastMessage('Issue reported successfully!');
            setTimeout(() => setToastMessage(''), 3200);
          }}
        />
      )}

      <MockActionToast message={toastMessage} />

      <MockExamHeader title={testItem.title}
        section={session.stage === 'questions' ? activeQuestionItem?.partLabel : session.stage === 'completed' ? 'Score Summary' : ''}
        timer={showTopCounterHUD && !completedScore ? topTimerDisplay : null} counter={topCounterLabel}
        darkMode={darkMode} isFullscreen={isFullscreen} onFullscreen={handleToggleFullscreen} onThemeChange={handleToggleDarkMode}>
        {!completedScore && !pendingPartIntro && session.stage === 'questions' && activeQuestionItem?.skillGroup === 'Speaking' && (
          <ExamCentreNoiseButton enabled={examNoise.enabled} onClick={() => setNoiseModalOpen(true)} />
        )}
      </MockExamHeader>

      {/* Main Exam Content Viewport */}
      <main className={`flex-1 overflow-y-auto px-5 sm:px-10 py-6 sm:py-8 ${bodySurfaceClass}`}>
        {completedScore ? (
          <MockExamCompletedScreen
            darkMode={darkMode}
            onContinue={() => {
              onSaveAndExit(null);
              const target = viewScoreRoute
                ? `${viewScoreRoute}/${completedScore.id}`
                : `/v1/mock-test/mock-test-result-list/view-score/${completedScore.id}`;
              navigate(target);
            }}
            onOpenReport={() => setReportModalOpen(true)}
          />
        ) : pendingPartIntro === '3-headset' ? (
          <HeadphoneReminderScreen darkMode={darkMode} />
        ) : pendingPartIntro ? (
          <PartIntroScreen
            partSpec={pendingPartIntro === 2 ? part2Spec : part3Spec}
            darkMode={darkMode}
          />
        ) : session.stage === 'onboarding' ? (
          <>
            {session.onboardingStep === 0 && (
              <PartsOverviewScreen breakdown={breakdown} darkMode={darkMode} />
            )}
            {session.onboardingStep === 1 && (
              <TestIntroductionScreen
                isCore={isCore}
                totalQuestions={questionQueue.length}
                darkMode={darkMode}
              />
            )}
            {session.onboardingStep === 2 && <HeadphoneCheckScreen darkMode={darkMode} />}
            {session.onboardingStep === 3 && <MicrophoneCheckScreen darkMode={darkMode} />}
            {session.onboardingStep === 4 && <SpeakingTipsScreen darkMode={darkMode} />}
            {session.onboardingStep === 5 && (
              <WritingInstructionsScreen
                writingStyle={session.writingStyle}
                onSelectWritingStyle={(style) => setSession((prev) => ({ ...prev, writingStyle: style }))}
                darkMode={darkMode}
              />
            )}
            {session.onboardingStep === 6 && (
              <PersonalIntroductionScreen
                darkMode={darkMode}
                staffReview={staffReview}
                initialCompleted={session.personalIntroRecorded}
                onRecordingBusy={handleRecordingBusy}
                onCompleteRecording={() => setSession((previous) => previous.stage === 'onboarding' && previous.onboardingStep === 6
                  ? { ...previous, personalIntroRecorded: true } : previous)}
              />
            )}
            {session.onboardingStep === 7 && <ReadyToStartTestScreen darkMode={darkMode} />}
            {session.onboardingStep === 8 && (
              <PartIntroScreen partSpec={part1Spec} darkMode={darkMode} />
            )}
          </>
        ) : (
          activeQuestionItem && (
              <MockExamQuestionStage
                key={activeQuestionItem.index}
                activeItem={activeQuestionItem}
                savedAnswer={session.answersByIndex?.[activeQuestionItem.index]}
                onSaveAnswer={(ansPayload) => setSession((prev) => {
                  if (prev.stage !== 'questions' || prev.finishedAt || prev.currentQuestionIndex !== activeQuestionItem.index) return prev;
                  const deadline = prev.timingPosition ? mockTimingDeadlines(prev.timing, prev.timingPosition).deadline : prev.deadline;
                  if (deadline && Date.now() >= deadline) return prev;
                  return { ...prev, answersByIndex: {
                    ...prev.answersByIndex,
                    [activeQuestionItem.index]: { ...prev.answersByIndex?.[activeQuestionItem.index], ...ansPayload },
                  } };
                })}
                onRecordingBusy={handleRecordingBusy}
                staffReview={staffReview}
                secondsLeft={session.timingPosition || session.deadline ? session.remainingSeconds : null}
                darkMode={darkMode}
              />
          )
        )}
      </main>

      {!completedScore && (
        <MockExamFooter darkMode={darkMode} onExit={() => onSaveAndExit(session)} onNext={handleClickNextButton}
          exitDisabled={recording}
          nextDisabled={session.modalStep < 2 || Boolean(responseHint || (recording && !staffReview))}
          nextLabel={session.stage === 'questions' && !pendingPartIntro && session.currentQuestionIndex === questionQueue.length - 1 ? 'Finish Test'
            : staffReview && !answered && (isPersonalIntro || (session.stage === 'questions' && !pendingPartIntro)) ? 'Skip' : 'Next'}>
          {responseHint && !recording ? <span role="status">{responseHint}</span>
            : session.stage === 'questions' && session.writingStyle && <span className="truncate">{`Writing Style: ${session.writingStyle}`}</span>}
        </MockExamFooter>
      )}
    </div>
  );
}

function hasCustomMockAnswer(item, answer) {
  if (!item || !answer) return false;
  if (item.skillGroup === 'Speaking') return Boolean(answer.recorded);
  const { slug, hasDropdownBlanks, dragDropWordBank, reorderParagraphs } = item.taskMeta;
  if (item.skillGroup === 'Writing' || ['summarize-spoken-text', 'write-from-dictation'].includes(slug)) {
    return Boolean(answer.responseText?.trim());
  }
  if (hasDropdownBlanks || dragDropWordBank || (item.skillGroup === 'Listening' && slug === 'fill-in-the-blanks')) {
    return Object.values(answer.blankSelections ?? {}).some((value) => typeof value === 'string' && value.trim());
  }
  if (reorderParagraphs) return Boolean(answer.reorderTargetIds?.length);
  if (slug === 'highlight-incorrect-words') return Boolean(answer.highlightedWords?.length);
  return Boolean(answer.selectedChoices?.length);
}
