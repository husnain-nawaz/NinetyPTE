import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MOCK_SKILLS } from '../../../backend/shared/mockTestPlans.js';
import { hasPublishedMockAnswer, MOCK_ANSWER_REQUIRED } from '../../../backend/shared/mockAnswerRules.js';
import { mockExamRequest, readManagedResume, startPublishedMock, writeManagedResume } from '../managedMockApi';
import { formatCountdownHMS, mockExamPartLabel } from './mockTestSessionStore';
import { MockExamFooter, MockExamHeader } from './MockExamChrome';
import ExamCentreNoiseModal, { ExamCentreNoiseButton } from './ExamCentreNoiseModal';
import useExamCentreNoise, { DEFAULT_EXAM_NOISE } from './useExamCentreNoise';
import {
  HeadphoneCheckScreen, MicrophoneCheckScreen, PartsOverviewScreen, ReadyToStartTestScreen, SpeakingTipsScreen, TestIntroductionScreen,
} from './MockExamOnboardingScreens';
import PublishedMockQuestion from './PublishedMockQuestion';

const button = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:border-cyan-500 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700';
const primary = 'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-cyan-700 px-4 text-sm font-bold text-white hover:bg-cyan-800 disabled:cursor-default disabled:opacity-50';
const api = '/runs';
const setupSteps = {
  full: ['intro', 'headphones', 'microphone', 'speaking', 'ready'],
  speaking: ['intro', 'headphones', 'microphone', 'speaking', 'ready'],
  listening: ['intro', 'headphones', 'ready'],
};

function secondsRemaining(end) {
  return end === null ? null : Math.max(0, Math.ceil((end - Date.now()) / 1000));
}

function localDeadline(run) {
  return run?.deadline == null ? null : Date.now() + Math.max(0, run.deadline - run.serverNow);
}

function Result({ report, progress, retry, onRetry, viewScoreRoute }) {
  if (!report) return retry ? <button type="button" className={button} onClick={onRetry}>Retry score report</button>
    : <p role="status">Loading score report…</p>;
  return <div className="space-y-4">
    <h3 className="text-xl font-bold">Practice score report</h3>
    <dl className="flex flex-wrap gap-3">
      {Object.entries({ overall: 'Overall', ...MOCK_SKILLS }).filter(([key]) => report[key] !== null).map(([key, label]) =>
        <div key={key} className="min-w-24 rounded-xl bg-slate-100 p-3 dark:bg-zinc-800"><dt className="text-xs font-semibold">{label}</dt>
          <dd className="text-xl font-bold tabular-nums">{report[key]}</dd></div>)}
    </dl>
    {progress && <p role="status">{progress}</p>}
    {report.pending.length > 0 && <p className="text-sm">{report.pending.length} responses still need scoring. Displayed scores are based on the questions graded so far.</p>}
    <div className="flex flex-wrap gap-2">
      {retry && <button type="button" className={button} onClick={onRetry}>Retry pending scores</button>}
      <Link className={primary} to={`${viewScoreRoute}/${report.id}`}>View score details</Link>
    </div>
  </div>;
}

export default function PublishedMockExam({ track, item, resume, darkMode, staffReview = false, onThemeChange, onClose, onReport, viewScoreRoute }) {
  const workspace = useRef(null);
  const content = useRef(null);
  const starting = useRef(null);
  const live = useRef(null);
  const [step, setStep] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [response, setResponse] = useState({});
  const responseRef = useRef(response);
  const dirty = useRef(0);
  const savedVersion = useRef(0);
  const autoSaving = useRef(false);
  const actionInFlight = useRef(false);
  const queue = useRef(Promise.resolve());
  const [run, setRun] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [busy, setBusy] = useState(resume?.id ? 'resume' : '');
  const [recording, setRecording] = useState(false);
  const [noisePanelOrdinal, setNoisePanelOrdinal] = useState(null);
  const [examNoise, setExamNoise] = useState(DEFAULT_EXAM_NOISE);
  const [checkpoint, setCheckpoint] = useState('');
  const [issue, setIssue] = useState('');
  const [report, setReport] = useState(null);
  const [progress, setProgress] = useState('');
  const [gradeRetry, setGradeRetry] = useState(0);
  const [canRetry, setCanRetry] = useState(false);
  const [resumeRetry, setResumeRetry] = useState(0);
  const lastDeadlineCheck = useRef(0);
  const selectedSteps = setupSteps[item.mode === 'full' ? 'full' : item.skillSection] ?? ['intro', 'ready'];
  const steps = item.parts?.length ? ['overview', ...selectedSteps] : selectedSteps;
  const currentStep = steps[step];
  useExamCentreNoise(examNoise, run?.question);

  useEffect(() => {
    const element = workspace.current;
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === element);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => {
      starting.current?.abort();
      document.removeEventListener('fullscreenchange', syncFullscreen);
      if (document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const panel = content.current;
    panel.scrollTop = 0;
    panel.focus({ preventScroll: true });
  }, [run?.ordinal, run?.status, step]);

  const setCurrent = useCallback((next) => {
    const current = live.current;
    live.current = next;
    setRun(next);
    const end = localDeadline(next);
    setDeadline(end);
    setSecondsLeft(secondsRemaining(end));
    if (!current || current.ordinal !== next.ordinal || current.status !== next.status || next.response) {
      const saved = next.response ?? {};
      responseRef.current = saved;
      setResponse(saved);
      savedVersion.current = dirty.current;
      setRecording(false);
    }
  }, []);

  useEffect(() => {
    if (!resume?.id) return;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]);
    mockExamRequest(`${api}/${resume.id}`, { signal }).then((next) => {
      if (!request.signal.aborted) { setCurrent(next); setBusy(''); }
    }, (error) => {
      if (!request.signal.aborted) { setIssue(error.name === 'TimeoutError' ? 'Opening the saved attempt took too long. Try again.' : error.message); setBusy(''); }
    });
    return () => request.abort();
  }, [resume?.id, resumeRetry, setCurrent]);

  async function nextSetupStep() {
    if (starting.current) return;
    if (currentStep !== 'ready') {
      setStep((value) => value + 1);
      return;
    }
    const request = new AbortController();
    starting.current = request;
    setBusy('start');
    setIssue('');
    try {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]);
      const next = await startPublishedMock(track, item, signal);
      if (!request.signal.aborted) setCurrent(next);
    } catch (error) {
      if (!request.signal.aborted) setIssue(error.name === 'TimeoutError' ? 'Starting the exam took too long. Try again.' : error.message);
    } finally {
      if (starting.current === request) starting.current = null;
      if (!request.signal.aborted) setBusy('');
    }
  }

  const sendProgress = useCallback((payload) => {
    const id = live.current.id;
    const action = queue.current.catch(() => {}).then(() =>
      mockExamRequest(`${api}/${id}/progress`, { method: 'PUT', body: payload }));
    queue.current = action;
    return action;
  }, []);

  useEffect(() => {
    if (run?.status !== 'in_progress') return;
    const interval = setInterval(async () => {
      const current = live.current;
      if (current?.status !== 'in_progress' || actionInFlight.current || autoSaving.current || dirty.current === savedVersion.current ||
          (deadline !== null && Date.now() >= deadline)) return;
      autoSaving.current = true;
      const version = dirty.current;
      setCheckpoint('Saving…');
      try {
        const next = await sendProgress({ ordinal: current.ordinal, response: responseRef.current });
        if (next.ordinal !== current.ordinal || next.status !== current.status) setCurrent(next);
        savedVersion.current = version;
        setCheckpoint('Saved');
      } catch {
        setCheckpoint('Response pending. Retrying…');
      } finally {
        autoSaving.current = false;
      }
    }, 350);
    return () => clearInterval(interval);
  }, [deadline, run?.status, sendProgress, setCurrent]);

  useEffect(() => {
    if (run?.status !== 'in_progress' || deadline === null) return;
    const interval = setInterval(async () => {
      const remaining = secondsRemaining(deadline);
      setSecondsLeft(remaining);
      if (remaining !== 0 || actionInFlight.current || live.current?.status !== 'in_progress' || Date.now() - lastDeadlineCheck.current < 1200) return;
      lastDeadlineCheck.current = Date.now();
      actionInFlight.current = true;
      setBusy('deadline');
      try {
        setCurrent(await mockExamRequest(`${api}/${live.current.id}`));
        setIssue('');
      } catch (error) {
        setIssue(error.message);
      } finally {
        actionInFlight.current = false;
        setBusy('');
      }
    }, 250);
    return () => clearInterval(interval);
  }, [run?.status, deadline, setCurrent]);

  useEffect(() => {
    if (run?.status !== 'completed') return;
    const request = new AbortController();
    async function grade() {
      const path = `${api}/${run.id}`;
      const { signal } = request;
      setCanRetry(false);
      setProgress('Loading score report…');
      let firstError = '';
      try {
        const initial = await mockExamRequest(`${path}/report`, { signal });
        setReport(initial);
        let quotaReached = false;
        for (const [index, ordinal] of initial.pending.entries()) {
          signal.throwIfAborted();
          const question = initial.questionResults[ordinal];
          const needsAi = question.skillGroup === 'Speaking' || question.skillGroup === 'Writing' || question.slug === 'summarize-spoken-text';
          if (quotaReached && needsAi) continue;
          setProgress(`Scoring response ${index + 1} of ${initial.pending.length}…`);
          try {
            const result = await mockExamRequest(`${path}/grade`, { method: 'POST', body: { ordinal }, signal });
            if (result.busy && !firstError) firstError = 'Some responses are already being scored. You can reopen this report to check their progress.';
          } catch (error) {
            if (signal.aborted) return;
            if (error.status === 429 && needsAi) quotaReached = true;
            firstError ||= error.message;
          }
        }
        const latest = initial.pending.length ? await mockExamRequest(`${path}/report`, { signal }) : initial;
        setReport(latest);
        if (!latest.pending.length && readManagedResume(track)?.id === run.id) writeManagedResume(track, null);
        onReport(latest);
        setIssue(firstError);
        setCanRetry(latest.pending.length > 0);
      } catch (error) {
        if (!signal.aborted) { setIssue(error.message); setCanRetry(true); }
      } finally {
        if (!signal.aborted) setProgress('');
      }
    }
    grade();
    return () => request.abort();
  }, [run?.status, run?.id, gradeRetry, onReport, track]);

  async function move(action) {
    if (actionInFlight.current || (recording && (!staffReview || action === 'exit'))) return;
    const current = live.current;
    if (current?.status !== 'in_progress') { onClose(); return; }
    if (action !== 'exit' && !staffReview && !hasPublishedMockAnswer(current.question, responseRef.current)) {
      setIssue(MOCK_ANSWER_REQUIRED);
      return;
    }
    actionInFlight.current = true;
    setBusy(action);
    setIssue('');
    const version = dirty.current;
    try {
      const next = await sendProgress({
        ordinal: current.ordinal, response: responseRef.current, advance: action === 'next', finish: action === 'finish',
      });
      savedVersion.current = version;
      setCurrent(next);
      if (action === 'exit') onClose();
    } catch (error) {
      setIssue(error.message);
    } finally {
      actionInFlight.current = false;
      setBusy('');
    }
  }

  function updateAnswer(patch) {
    if (live.current?.status !== 'in_progress' || actionInFlight.current || (deadline != null && Date.now() >= deadline)) return;
    const next = { ...responseRef.current, ...patch };
    responseRef.current = next;
    dirty.current += 1;
    setResponse(next);
  }

  const finished = run?.status === 'completed';
  const timeUp = run && secondsLeft === 0 && !finished;
  const canExit = !recording && (!busy || finished);
  const preparing = !run && !resume?.id;
  const timer = run && !finished && secondsLeft !== null ? formatCountdownHMS(secondsLeft) : null;
  const counter = run?.question ? `${run.skillQuestionNumber || run.ordinal + 1} of ${run.skillQuestionCount || run.questionCount}` : null;
  const lastQuestion = run && run.ordinal + 1 === run.questionCount;
  const answered = hasPublishedMockAnswer(run?.question, response);
  const needsAnswer = Boolean(run?.question && !staffReview && !answered);
  const skipping = Boolean(run?.question && staffReview && !answered && !lastQuestion);
  const skill = MOCK_SKILLS[run?.question?.skill];
  const sectionLabel = run?.mode === 'sectional' ? `${item.skill || skill} Sectional Test`
    : run?.mode === 'timed_sectional' ? `${item.skill || skill} Timed Test`
      : skill ? mockExamPartLabel(skill) : '';

  function toggleFullscreen() {
    const request = document.fullscreenElement === workspace.current
      ? document.exitFullscreen() : workspace.current.requestFullscreen();
    void request.catch(() => {});
  }

  return (
    <div ref={workspace} data-mock-exam-workspace data-page-scroll-lock="always"
      className={`fixed left-0 top-0 z-50 flex h-dvh w-dvw flex-col font-sans ${darkMode ? 'bg-[#333333] text-zinc-100' : 'bg-white text-slate-800'}`}>
      {noisePanelOrdinal === run?.ordinal && run?.question?.skill === 'speaking' && (
        <ExamCentreNoiseModal darkMode={darkMode} noiseState={examNoise} onClose={() => setNoisePanelOrdinal(null)}
          onUpdateNoise={(settings) => setExamNoise({ ...settings, targetQuestionIndex: run.ordinal, targetTaskSlug: run.question.taskSlug })} />
      )}
      <MockExamHeader title={run?.title || item.title} section={finished ? 'Score Summary' : sectionLabel}
        timer={timer} counter={counter} darkMode={darkMode} isFullscreen={isFullscreen}
        onFullscreen={document.fullscreenEnabled ? toggleFullscreen : undefined} onThemeChange={onThemeChange}>
        {run?.question?.skill === 'speaking' && <ExamCentreNoiseButton enabled={examNoise.enabled} onClick={() => setNoisePanelOrdinal(run.ordinal)} />}
      </MockExamHeader>
      <main ref={content} tabIndex={-1} aria-label={run?.question?.taskTitle} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 outline-none sm:px-10 sm:py-8">
        {issue && <p role="alert" className="mb-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-200">{issue}</p>}
        {finished ? <Result report={report} progress={progress} retry={canRetry} viewScoreRoute={viewScoreRoute}
          onRetry={() => setGradeRetry((value) => value + 1)} /> : run?.question ? (
          <PublishedMockQuestion key={run.ordinal} question={run.question} response={response} onChange={updateAnswer}
            staffReview={staffReview} onBusy={setRecording} darkMode={darkMode} track={track}
            secondsLeft={secondsLeft} disabled={Boolean(busy || timeUp)} />
        ) : preparing ? (
          <PreparationStep step={currentStep} item={item} isCore={track === 'core'} darkMode={darkMode} />
        ) : busy ? <p role="status">Opening saved mock…</p> : (
          <button type="button" className={primary} onClick={() => {
            setIssue(''); setBusy('resume'); setResumeRetry((value) => value + 1);
          }}>Retry opening mock</button>
        )}
      </main>
      <MockExamFooter darkMode={darkMode} onExit={() => move('exit')} exitDisabled={!canExit}
        exitLabel={run?.question ? 'Save & Exit' : 'Back to Mock Tests'}
        onNext={preparing ? nextSetupStep : run?.question ? () => move(lastQuestion ? 'finish' : 'next') : null}
        nextDisabled={Boolean(busy || (!staffReview && recording) || timeUp || needsAnswer)}
        nextLabel={busy === 'start' ? 'Starting…' : preparing && currentStep === 'ready' ? 'Start Test' : lastQuestion ? 'Finish Test' : skipping ? 'Skip' : 'Next'}>
        <span role="status" className={timeUp || (needsAnswer && !recording) ? 'truncate' : 'sr-only'}>
          {timeUp ? 'Time is up. Checking the next question…' : needsAnswer && !recording ? 'Answer before Next' : checkpoint}
        </span>
      </MockExamFooter>
    </div>
  );
}

function PreparationStep({ step, item, isCore, darkMode }) {
  if (step === 'overview') return <PartsOverviewScreen darkMode={darkMode} breakdown={{
    totalMinutes: item.durationMinutes,
    rows: item.parts.map(({ label, minutes }, index) => ({ part: `Part ${index + 1}`, content: label || item.skill, minutes })),
  }} />;
  if (step === 'headphones') return <HeadphoneCheckScreen darkMode={darkMode} />;
  if (step === 'microphone') return <MicrophoneCheckScreen darkMode={darkMode} />;
  if (step === 'speaking') return <SpeakingTipsScreen darkMode={darkMode} />;
  if (step === 'ready') return <ReadyToStartTestScreen darkMode={darkMode} nextLabel="Start Test" />;
  if (item.mode === 'full') return <TestIntroductionScreen isCore={isCore} totalQuestions={item.questions} darkMode={darkMode} />;
  return (
    <div className="max-w-2xl space-y-4 text-sm leading-relaxed">
      <h2 className="font-bold">Test Introduction</h2>
      <p>{item.skill} · {item.questions} questions · {item.durationMinutes} minutes</p>
      <p>The exam timer starts when you select Start Test. Select Next to save your answer and move forward.</p>
    </div>
  );
}
