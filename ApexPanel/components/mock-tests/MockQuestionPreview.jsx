import { ChevronDown, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { findPracticeTaskMeta } from '../../../backend/shared/practiceTasksMeta.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import PublishedMockQuestion from '../../../PTEDashboard/mock-tests/exam-runner/PublishedMockQuestion';
import QuestionScriptPanel from '../../../PTEDashboard/shared/QuestionScriptPanel';
import AudioWaveformPlayer from '../../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import { apiRequest } from '../../services/adminApiRequest';
import DifficultyBadge from '../DifficultyBadge';
import PredictionBadge from '../PredictionBadge';
import MockDialog from './MockDialog';
import { QuestionPreviewSkeleton } from './MockPreviewSkeleton';
import { actionButton } from './mockTestControls';

export function mockBankPreviewUrl(form, mode, questionId) {
  const { track, skillSection } = form;
  const params = new URLSearchParams({ track, mode, skillSection });
  return `/api/mock-tests/drafts/questions/${questionId}?${params}`;
}

function AudioScriptDisclosure({ script }) {
  return <details className="apex-mock-audio-script group overflow-hidden rounded-xl border border-theme-primary/20 dark:border-theme-dark-accent/25">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold transition-colors hover:bg-theme-primary/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary dark:hover:bg-theme-dark-accent/10 dark:focus-visible:outline-theme-dark-accent [&::-webkit-details-marker]:hidden">
      <FileText aria-hidden="true" className="size-4" />
      Audio script
      <ChevronDown aria-hidden="true" className="ms-auto size-4 motion-safe:transition-transform group-open:rotate-180" />
    </summary>
    <QuestionScriptPanel script={script} embedded />
  </details>;
}

export default function MockQuestionPreview({ question, url, track, onClose }) {
  const { portalDarkMode } = usePortal();
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState({});

  useEffect(() => {
    const request = new AbortController();
    apiRequest(url, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult({ data });
    }, (error) => {
      if (!request.signal.aborted) setResult({ error: error.message });
    });
    return () => request.abort();
  }, [url, retry]);

  const reference = getQuestionReference(question);
  const task = findPracticeTaskMeta(question.skill, question.taskSlug);
  return <MockDialog layout="question" title={question.title} description={
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span>{[reference, task.title].filter(Boolean).join(' · ')}</span>
      <DifficultyBadge difficulty={question.difficulty} fallback="Unrated" />
      {question.isPrediction && <PredictionBadge />}
    </span>}
    closeLabel="Close question preview" onClose={onClose}>
    <div className="apex-mock-dialog-scroll p-4 sm:p-6" aria-busy={!result}>
      {!result && <QuestionPreviewSkeleton task={task} />}
      {result?.error && <div role="alert" className="space-y-2 text-sm">
        <p>{result.error}</p>
        <button type="button" className={actionButton} onClick={() => { setResult(null); setRetry(retry + 1); }}>Retry</button>
      </div>}
      {result?.data && <PublishedMockQuestion preview track={track} darkMode={portalDarkMode} question={result.data} response={response}
        renderAudio={(audioUrl) => <AudioWaveformPlayer key={audioUrl} audioUrl={audioUrl} audioLabel="question audio" compact preview preload="metadata" />}
        mediaSupplement={Object.hasOwn(result.data, 'audioScript') ? <AudioScriptDisclosure script={result.data.audioScript} /> : null}
        onChange={(patch) => setResponse((previous) => ({ ...previous, ...patch }))} />}
    </div>
  </MockDialog>;
}
