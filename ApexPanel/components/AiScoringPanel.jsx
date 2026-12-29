import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Play, Save, ShieldAlert } from 'lucide-react';
import { FREE_DAILY_PRACTICE_LIMIT } from '../../backend/shared/practiceSubmissionLimit.js';
import { notify } from '../../frontend/src/notifications';
import {
  fetchAiScoringStatus,
  runAiScoringSampleTest,
  saveAiScoringSettings,
} from '../services/apexPanelApi';
import useSuccessNotice from './useSuccessNotice';

/**
 * ApexPanel settings for Gemini status, the mock AI limit,
 * and a quick evaluation tester backed by `u340392193_npte_ai_eval`.
 */
export default function AiScoringPanel({ darkMode }) {
  const [status, setStatus] = useState();
  const [dailyLimitInput, setDailyLimitInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [samplePrompt, setSamplePrompt] = useState(
    'Some cities offer free public transportation to cut traffic congestion and carbon emissions.'
  );
  const [sampleResponse, setSampleResponse] = useState(
    'Providing free public transit encourages commuters to leave private cars at home, lowering urban congestion and emissions while improving regional mobility over time.'
  );
  const [testResult, setTestResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useSuccessNotice();
  const [error, setError] = useState('');
  const statusRequest = useRef(null);
  const statusPending = status === undefined;
  const dailyLimit = status?.quota?.dailyLimit;

  const loadStatus = useCallback(async (signal) => {
    try {
      const data = await fetchAiScoringStatus({ signal });
      if (signal?.aborted) return;
      setStatus(data ?? null);
      if (data?.quota?.dailyLimit != null) {
        setDailyLimitInput(String(data.quota.dailyLimit));
      }
    } catch (err) {
      if (!signal?.aborted) {
        setStatus((previous) => previous ?? null);
        setError(err.message || 'Unable to inspect AI scoring status.');
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    statusRequest.current = controller;
    loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus]);

  const handleSaveLimit = async (e) => {
    e.preventDefault();
    if (statusPending || busy || !dailyLimitInput) return;
    setNotice('');
    setError('');
    setBusy(true);
    try {
      const updated = await saveAiScoringSettings({
        ...(apiKeyInput.trim() ? { geminiApiKey: apiKeyInput.trim() } : {}),
        geminiModel: 'gemini-3.5-flash-lite',
        freeDailyLimit: Math.max(1, Number(dailyLimitInput) || 10),
      });
      setStatus(updated);
      setApiKeyInput('');
      setNotice('Saved Gemini configuration and the mock AI daily cap.');
      notify.updated('Saved Gemini AI scoring configuration.', { recordAdmin: true, section: 'AI Scoring' });
    } catch (err) {
      setError(err.message || 'Failed to save AI configuration.');
      notify.error(err.message || 'Failed to save AI configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestScore = async () => {
    if (statusPending || busy) return;
    setNotice('');
    setError('');
    setTestResult(null);
    setBusy(true);
    try {
      const res = await runAiScoringSampleTest({
        track: 'academic',
        skill: 'writing',
        taskSlug: 'summarize-written-text',
        taskTitle: 'Summarize Written Text',
        questionId: 'admin-test-1',
        promptText: samplePrompt,
        response: { responseText: sampleResponse },
      });
      setTestResult(res);
      await loadStatus(statusRequest.current?.signal);
    } catch (err) {
      setError(err.message || 'Gemini test call failed.');
    } finally {
      setBusy(false);
    }
  };

  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';
  const inputClass = darkMode
    ? 'w-full rounded-xl border border-zinc-700 bg-[#0d0f12] px-3.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-cyan-400'
    : 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-cyan-500';

  return (
    <div className="space-y-6">
      <div>
        <ApexPanelPageHeading className={`text-lg font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
          AI Scoring Engine (Gemini Free / Low-Cost)
        </ApexPanelPageHeading>
        <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
          Speaking and Writing use Gemini (`gemini-3.5-flash-lite`); Reading and objective Listening score locally at $0 cost.
        </p>
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-500">
          {notice}
        </div>
      )}
      {error && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
          <p role="alert">{error}</p>
          {status === null && <button type="button" className="cursor-pointer underline" onClick={() => {
            setStatus(undefined);
            setError('');
            loadStatus(statusRequest.current?.signal);
          }}>Retry status</button>}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={cardClass} aria-busy={statusPending}>
          <p className="text-[11px] font-bold uppercase text-cyan-500">Provider Status</p>
          <div className="mt-2 flex min-h-5 items-center gap-2">
            {status && (status.configured ? (
              <CheckCircle2 aria-hidden="true" className="w-5 h-5 text-emerald-500" />
            ) : (
              <ShieldAlert aria-hidden="true" className="w-5 h-5 text-amber-500" />
            ))}
            <span className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {statusPending ? 'Checking status…' : status?.configured ? 'Gemini Key Active' : status ? 'Key Missing' : 'Status unavailable'}
            </span>
          </div>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Model: {status?.model || 'gemini-3.5-flash-lite'}
            {status?.maskedKey ? ` · ${status.maskedKey}` : ''}
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-[11px] font-bold uppercase text-cyan-500">Objective Tasks Cost</p>
          <p className={`text-xl font-black mt-2 ${darkMode ? 'text-white' : 'text-slate-900'}`}>$0.00</p>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Reading MCQ, Reorder, FIB, HIW & WFD scored deterministically in Node.
          </p>
        </div>

        <div className={cardClass} aria-busy={statusPending}>
          <p className="text-[11px] font-bold uppercase text-cyan-500">Free Mock AI Daily Cap</p>
          <p className={`mt-2 min-h-7 text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            {!statusPending && (dailyLimit == null ? 'Unavailable' : `${dailyLimit} / day`)}
          </p>
          <p className={`mt-1 min-h-4 text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            {!statusPending && `Key Source: ${status?.keySource ?? 'Unavailable'}`}
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveLimit} className={`${cardClass} space-y-3`}>
        <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
          Gemini Key & Daily Quota Settings (Stored Privately in Admin DB)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label htmlFor="apexpanel-gemini-key" className="block text-[11px] font-bold mb-1 opacity-80">
              Gemini API Key {!statusPending && (status?.maskedKey ? `(Current: ${status.maskedKey})` : '(Required on Hostinger)')}
            </label>
            <input
              id="apexpanel-gemini-key"
              type="password"
              disabled={statusPending}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste new AIza... key only to update"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1 opacity-80">Model (Locked)</label>
            <input
              type="text"
              readOnly
              value="gemini-3.5-flash-lite"
              className={`${inputClass} opacity-75 cursor-not-allowed`}
            />
          </div>
          <div>
            <label htmlFor="apexpanel-ai-daily-cap" className="block text-[11px] font-bold mb-1 opacity-80">Free Mock AI Daily Cap</label>
            <div className="flex items-center gap-2">
              <input
                id="apexpanel-ai-daily-cap"
                type="number"
                min="1"
                max="200"
                required
                disabled={statusPending}
                value={dailyLimitInput}
                onChange={(e) => setDailyLimitInput(e.target.value)}
                className={inputClass}
              />
              <button
                type="submit"
                disabled={busy || statusPending || !dailyLimitInput}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-bold shrink-0 cursor-pointer disabled:cursor-default disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>
        </div>
        <p className="text-xs opacity-80">Free Practice Arena accounts have {FREE_DAILY_PRACTICE_LIMIT} submissions per day.</p>
      </form>

      <div className={`${cardClass} space-y-4`}>
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cyan-500" />
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Live Test Gemini Scorer
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold mb-1 opacity-80">Sample Passage</label>
            <textarea
              rows={3}
              value={samplePrompt}
              onChange={(e) => setSamplePrompt(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold mb-1 opacity-80">Sample Student Response</label>
            <textarea
              rows={3}
              value={sampleResponse}
              onChange={(e) => setSampleResponse(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleTestScore}
          disabled={busy || statusPending}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-black cursor-pointer disabled:opacity-60"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{busy ? 'Scoring with Gemini...' : 'Run Live Scoring Test'}</span>
        </button>

        {testResult && (
          <div
            className={`rounded-xl border p-4 space-y-2 text-xs ${
              darkMode ? 'border-zinc-700 bg-[#0d0f12]' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3 font-bold">
              <span className="text-cyan-500">Overall: {testResult.overallScore}/90</span>
              <span>Content: {testResult.contentScore}</span>
              <span>Grammar: {testResult.grammarScore}</span>
              <span>Vocab: {testResult.vocabularyScore}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                {testResult.modelVersion}
              </span>
            </div>
            <p className={darkMode ? 'text-zinc-300' : 'text-slate-700'}>{testResult.feedbackSummary}</p>
          </div>
        )}
      </div>
    </div>
  );
}
