import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { fetchPracticeSampleResponse } from './services/aiScoringApi';

export default function AiSampleResponseModal({ track, skill, taskSlug, questionId, questionTitle, evaluationId, studentResponse, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const canGenerate = Boolean(evaluationId && studentResponse);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (!canGenerate) return;
    const request = new AbortController();
    fetchPracticeSampleResponse({ track, skill, taskSlug, questionId, evaluationId, signal: request.signal })
      .then((sample) => {
        if (!request.signal.aborted) setResult({ sample });
      })
      .catch((error) => {
        if (!request.signal.aborted) setResult({ error: error.message });
      });
    return () => request.abort();
  }, [canGenerate, evaluationId, questionId, retry, skill, taskSlug, track]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-teal-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-teal-900 dark:bg-slate-900 dark:text-slate-100"
    >
      <div>
        <header className="flex items-start gap-3 border-b border-teal-100 bg-teal-50 px-5 py-4 dark:border-teal-900 dark:bg-teal-950/50 sm:px-6">
          <div className="rounded-xl bg-white p-2.5 text-teal-700 dark:bg-slate-900 dark:text-teal-300">
            <Sparkles aria-hidden="true" className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold">AI Sample Response</h2>
            {questionTitle && <p className="mt-0.5 break-words text-sm text-slate-600 dark:text-slate-300">{questionTitle}</p>}
          </div>
          <button type="button" aria-label="Close AI sample" onClick={() => dialogRef.current.close()}
            className="cursor-pointer rounded-full p-2 text-slate-600 hover:bg-teal-100 dark:text-slate-200 dark:hover:bg-teal-900">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="space-y-4 px-5 py-5 sm:px-6">
          {!canGenerate && (
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {evaluationId && skill === 'speaking'
                ? 'No speech was detected in your latest answer. Record and submit a new response to generate a sample.'
                : 'Submit an answer to generate a sample based on your response.'}
            </p>
          )}
          {canGenerate && !result && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-teal-700 dark:text-teal-300" />
              Generating a sample from your submitted answer…
            </p>
          )}
          {result?.error && (
            <div role="alert" className="space-y-3 text-sm">
              <p>{result.error}</p>
              <button type="button" onClick={() => { setResult(null); setRetry((value) => value + 1); }}
                className="cursor-pointer rounded-full bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800">
                Try again
              </button>
            </div>
          )}
          {result?.sample && <p aria-live="polite" className="whitespace-pre-wrap break-words leading-relaxed">{result.sample}</p>}
          {canGenerate && (
            <details className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
              <summary className="cursor-pointer text-sm font-semibold">Your submitted response</summary>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">{studentResponse}</p>
            </details>
          )}
        </div>
      </div>
    </dialog>
  );
}
