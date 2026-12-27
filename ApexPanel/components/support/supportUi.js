import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/adminApiRequest';

export const SUPPORT_API = '/api/support';
export const CARD = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
export const FIELD = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const CONTROL = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-default disabled:opacity-50';
export const BUTTON = `${CONTROL} border border-slate-300 hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800`;
export const PRIMARY = `${CONTROL} bg-cyan-700 text-white hover:bg-cyan-800`;
export const DANGER = `${CONTROL} bg-rose-700 text-white hover:bg-rose-800`;
export const MUTED = 'text-sm text-slate-600 dark:text-zinc-400';

export const STATUS_LABELS = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
export const KIND_LABELS = { chat: 'Tawk chat', ticket: 'Support ticket' };
export const RETENTION_LABELS = {
  recycle_bin: 'In Recycle Bin',
  admin_review: 'Awaiting administrator review',
  final_bin: 'Ready for permanent deletion',
};

export function useSupportData(path, revision = 0, keepOnError = false) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return;
    const request = new AbortController();
    apiRequest(path, { signal: request.signal }).then((data) => {
      if (!request.signal.aborted) setResult({ path, revision, data });
    }, (error) => {
      if (!request.signal.aborted) setResult(previous => ({
        path, revision, error, data: keepOnError && previous?.path === path ? previous.data : undefined,
      }));
    });
    return () => request.abort();
  }, [path, revision, keepOnError]);
  const current = result?.path === path ? result : null;
  return { data: current?.data, error: current?.revision === revision ? current.error : null, pending: Boolean(path) && current?.revision !== revision };
}
