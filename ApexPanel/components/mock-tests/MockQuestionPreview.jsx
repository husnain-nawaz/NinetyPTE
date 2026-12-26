import { useEffect, useState } from 'react';
import { MOCK_DIFFICULTY_LABELS } from '../../../backend/shared/mockTestPlans.js';
import { findPracticeTaskMeta } from '../../../backend/shared/practiceTasksMeta.js';
import { getQuestionReference } from '../../../backend/shared/questionReference.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import PublishedMockQuestion from '../../../PTEDashboard/mock-tests/exam-runner/PublishedMockQuestion';
import AudioWaveformPlayer from '../../../PTEDashboard/shared/history/AudioWaveformPlayer';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import { apiRequest } from '../../services/adminApiRequest';
import MockDialog from './MockDialog';
import { actionButton } from './mockTestControls';

export function mockBankPreviewUrl(form, mode, questionId) {
  const { track, skillSection } = form;
  const params = new URLSearchParams({ track, mode, skillSection });
  return `/api/mock-tests/drafts/questions/${questionId}?${params}`;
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
  const difficulty = MOCK_DIFFICULTY_LABELS[question.difficulty] ?? 'Unrated';
  return <MockDialog layout="question" title={question.title} description={[reference, task.title, difficulty].filter(Boolean).join(' · ')}
    closeLabel="Close question preview" onClose={onClose}>
    <div className="apex-mock-dialog-scroll p-4 sm:p-6" aria-busy={!result}>
      {!result && <ListRowsSkeleton count={2} label="Loading question preview" />}
      {result?.error && <div role="alert" className="space-y-2 text-sm">
        <p>{result.error}</p>
        <button type="button" className={actionButton} onClick={() => { setResult(null); setRetry(retry + 1); }}>Retry</button>
      </div>}
      {result?.data && <PublishedMockQuestion preview track={track} darkMode={portalDarkMode} question={result.data} response={response}
        renderAudio={(audioUrl) => <AudioWaveformPlayer key={audioUrl} audioUrl={audioUrl} audioLabel="question audio" compact preview preload="metadata" />}
        onChange={(patch) => setResponse((previous) => ({ ...previous, ...patch }))} />}
    </div>
  </MockDialog>;
}
