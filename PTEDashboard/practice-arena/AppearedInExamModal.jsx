import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { CalendarDays, Trash2, X } from 'lucide-react';
import CyanBarsLoader from '../shared/CyanBarsLoader';
import { requestQuestionAppearances } from './services/practiceApi';

const dateLabel = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const reportLabel = (count) => `${count} ${count === 1 ? 'report' : 'reports'}`;
const subtle = 'text-sm text-slate-600 dark:text-slate-300';
const secondary = 'cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800';
const primary = 'cursor-pointer rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50';

export default function AppearedInExamModal({ question, onHistory, onChanged, onClose }) {
  const dialogRef = useRef(null);
  const request = useRef(null);
  const titleId = useId();
  const inputId = useId();
  const [history, setHistory] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [examDate, setExamDate] = useState('');
  const [removeDate, setRemoveDate] = useState('');
  const historyLoaded = useEffectEvent((data) => onHistory(question, data));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    return () => request.current?.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    requestQuestionAppearances(question, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setHistory(data);
      historyLoaded(data);
    }, () => {
      if (!controller.signal.aborted) setError('Could not load appearance reports. Try again.');
    });
    return () => controller.abort();
  }, [question, retry]);

  async function updateReport(method, date) {
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const data = await requestQuestionAppearances(question, { method, examDate: date, signal: controller.signal });
      if (controller.signal.aborted) return;
      setHistory(data);
      onHistory(question, data);
      onChanged();
      if (method === 'POST') setExamDate('');
      setRemoveDate('');
      setNotice(method === 'POST' ? 'Your report was added.' : 'Your report was removed.');
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.name === 'TimeoutError' ? 'The request timed out. Reopen the history to check your report.' : failure.message);
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return <dialog ref={dialogRef} aria-labelledby={titleId} onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-hidden rounded-2xl border border-teal-100 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-0 dark:border-teal-900 dark:bg-slate-900 dark:text-slate-100">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex shrink-0 items-start gap-3 border-b border-teal-100 bg-teal-50 px-4 py-4 dark:border-teal-900 dark:bg-teal-950/50 sm:px-5">
        <CalendarDays aria-hidden="true" className="mt-1 size-5 shrink-0 text-teal-700 dark:text-teal-300" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-bold">Exam appearances</h2>
          <p className={`mt-0.5 break-words ${subtle}`}>{question.title}</p>
        </div>
        <button type="button" aria-label="Close exam appearances" onClick={() => dialogRef.current.close()}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-teal-100 dark:hover:bg-teal-900">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {!history && !error && <CyanBarsLoader label="Loading appearance reports" className="min-h-28" />}
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        {!history && error && <button type="button" className={secondary} onClick={() => { setError(''); setRetry(retry + 1); }}>Try again</button>}
        {history && <>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (!saving) updateReport('POST', examDate); }}>
            <label htmlFor={inputId} className="block text-sm font-semibold">When did this appear in your exam?</label>
            <div className="flex flex-wrap gap-2">
              <input id={inputId} type="date" value={examDate} min="2000-01-01" max={history.today} required disabled={saving}
                onChange={(event) => setExamDate(event.target.value)}
                className="min-h-10 min-w-40 flex-1 rounded-lg border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700 dark:scheme-dark" />
              <button type="submit" disabled={saving || !examDate} className={primary}>Report appearance</button>
            </div>
            <p className={subtle}>Reports are shared with other students by date and help inform predictions.</p>
          </form>
          {notice && <p role="status" className="text-sm font-medium text-teal-700 dark:text-teal-300">{notice}</p>}
          <section aria-label="Reported exam dates" className="space-y-2">
            <h3 className="text-sm font-bold">Student reports · {reportLabel(history.count)}</h3>
            {history.dates.length === 0 && <p className={subtle}>No appearances have been reported yet.</p>}
            {history.dates.length > 0 && <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {history.dates.map(({ date, count, reportedByYou }) => <li key={date} className="px-3 py-2">
                <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <time dateTime={date} className="font-semibold">{dateLabel.format(new Date(date))}</time>
                  <span className={subtle}>{reportLabel(count)}</span>
                  {reportedByYou && <>
                    <span className="ml-auto text-xs text-teal-700 dark:text-teal-300">You reported</span>
                    <button type="button" disabled={saving} aria-label={`Remove your report for ${dateLabel.format(new Date(date))}`}
                      onClick={() => setRemoveDate(date)} className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950">
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </>}
                </div>
                {removeDate === date && <div className="mt-2 flex flex-wrap items-center gap-2 pb-1 text-sm">
                  <span>Remove your report?</span>
                  <button type="button" disabled={saving} className={secondary} onClick={() => setRemoveDate('')}>Cancel</button>
                  <button type="button" disabled={saving} className={primary} onClick={() => updateReport('DELETE', date)}>Remove</button>
                </div>}
              </li>)}
            </ul>}
          </section>
        </>}
      </div>
    </div>
  </dialog>;
}
