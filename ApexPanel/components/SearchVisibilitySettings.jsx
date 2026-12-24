import { useEffect, useState } from 'react';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Search, SearchX } from 'lucide-react';
import { SITE_SEARCH_VISIBILITY_ENDPOINT } from '../../backend/shared/siteSearchVisibility.js';
import { apiRequest } from '../services/adminApiRequest';
import AccountConfirmationDialog from './AccountConfirmationDialog';

const buttonClass = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-50';

export default function SearchVisibilitySettings() {
  const [blocked, setBlocked] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(SITE_SEARCH_VISIBILITY_ENDPOINT, { signal: controller.signal }).then((control) => {
      if (!controller.signal.aborted) setBlocked(control?.isEnabled === true);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [retry]);

  async function saveVisibility() {
    setConfirming(false);
    setSaving(true);
    setError('');
    try {
      const control = await apiRequest(SITE_SEARCH_VISIBILITY_ENDPOINT, {
        method: 'PUT',
        body: JSON.stringify({ label: 'Prevent search indexing', isEnabled: !blocked }),
      });
      const nextBlocked = control?.isEnabled === true;
      setBlocked(nextBlocked);
      document.head.dataset.searchIndexingBlocked = String(nextBlocked);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  if (blocked === null) return error ? (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" className={`${buttonClass} border-slate-200 hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800`} onClick={() => {
        setError('');
        setRetry((attempt) => attempt + 1);
      }}>Retry</button>
    </div>
  ) : <CyanBarsLoader compact label="Loading search visibility" />;

  const action = blocked ? 'Allow search indexing' : 'Prevent search indexing';
  const Icon = blocked ? Search : SearchX;

  return (
    <div className="space-y-3">
      <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">{blocked ? 'Indexing is blocked for public pages.' : 'Indexing follows each public page’s SEO settings.'}</p>
      <button type="button" disabled={saving} onClick={() => setConfirming(true)}
        className={`${buttonClass} ${blocked ? 'border-cyan-200 text-cyan-800 hover:bg-cyan-50 dark:border-cyan-800 dark:text-cyan-300 dark:hover:bg-cyan-950' : 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950'}`}>
        <Icon aria-hidden="true" className="size-4" /> {saving ? 'Saving…' : action}
      </button>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {confirming && <AccountConfirmationDialog
        title={`${action}?`}
        description={blocked
          ? 'Search engines can index eligible public pages after they revisit the site. Each page’s SEO settings still apply.'
          : 'Search engines will be asked to remove public pages from their results as they revisit them. Visitors can still open the site.'}
        confirmLabel={action}
        danger={!blocked}
        icon={Icon}
        onCancel={() => setConfirming(false)}
        onConfirm={saveVisibility}
      />}
    </div>
  );
}
