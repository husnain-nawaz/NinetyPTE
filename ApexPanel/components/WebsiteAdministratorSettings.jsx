import { useEffect, useState } from 'react';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../services/adminApiRequest';
import AccountConfirmationDialog from './AccountConfirmationDialog';

const endpoint = '/api/auth/website-administrators';
const secondaryButton = 'min-h-11 cursor-pointer rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

function AccountIdentity({ account }) {
  return (
    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      <p className="text-sm font-semibold">{account.name}</p>
      <p className="text-xs text-slate-600 dark:text-zinc-400">{account.email}{account.accountNumber && ` · ${formatAccountNumber(account.accountNumber)}`}</p>
    </div>
  );
}

export default function WebsiteAdministratorSettings() {
  const [accounts, setAccounts] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [email, setEmail] = useState('');
  const [working, setWorking] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    apiRequest(endpoint, { signal: request.signal }).then((result) => {
      if (request.signal.aborted) return;
      setAccounts(result);
      setLoadError('');
    }, (err) => {
      if (!request.signal.aborted) setLoadError(err.message);
    });
    return () => request.abort();
  }, [revision]);

  async function findAccount(event) {
    event.preventDefault();
    if (!accounts || working || !email.trim()) return;
    setWorking(true);
    setMessage('');
    setError('');
    try {
      const query = new URLSearchParams({ email: email.trim() });
      const account = await apiRequest(`${endpoint}/candidate?${query}`);
      setConfirmation({ account, enabled: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  }

  async function saveChange() {
    const { account, enabled } = confirmation;
    setConfirmation(null);
    setWorking(true);
    setMessage('');
    setError('');
    try {
      const saved = await apiRequest(`${endpoint}/${account.id}`, {
        method: 'PATCH', body: JSON.stringify({ enabled, version: account.version }),
      });
      if (enabled) setEmail('');
      setMessage(`${saved.name} ${enabled ? 'now has' : 'no longer has'} website administrator access.`);
      setRevision((value) => value + 1);
    } catch (err) {
      setError(err.message);
      if (err.status === 409 || err.status === 404) setRevision((value) => value + 1);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">Grant full ApexPanel access to an existing NinetyPTE account.</p>
      {accounts && (
        <ul aria-label="Website administrators" className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-800">
          <li className="flex flex-wrap items-center gap-3 px-3 py-2">
            <AccountIdentity account={accounts.owner} />
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">Website owner</span>
          </li>
          {accounts.administrators.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <AccountIdentity account={account} />
              <button type="button" disabled={working} className={`${secondaryButton} text-rose-700 dark:text-rose-300`}
                aria-label={`Remove administrator access for ${account.name}`}
                onClick={() => setConfirmation({ account, enabled: false })}>
                Remove access
              </button>
            </li>
          ))}
        </ul>
      )}
      {!accounts && !loadError && <ListRowsSkeleton label="Loading administrators" count={2} />}
      {loadError && <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
        <button type="button" onClick={() => { setLoadError(''); setRevision((value) => value + 1); }} className={secondaryButton}>Reload administrators</button>
      </div>}
      <form onSubmit={findAccount} className="space-y-1.5">
        <label htmlFor="apex-administrator-email" className="block text-sm font-semibold">Account email</label>
        <div className="flex flex-wrap gap-2">
          <input id="apex-administrator-email" type="email" inputMode="email" autoComplete="off" maxLength={190} required value={email}
            onChange={(event) => setEmail(event.target.value)} disabled={!accounts || working}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-950 dark:focus-visible:outline-cyan-400" />
          <button type="submit" disabled={!accounts || working} className="min-h-11 cursor-pointer rounded-lg bg-cyan-700 px-3 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-default disabled:opacity-50">Find account</button>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
      {confirmation && (
        <AccountConfirmationDialog
          title={confirmation.enabled ? 'Grant website administrator access?' : 'Remove website administrator access?'}
          description={confirmation.enabled
            ? 'This account will gain full access to ApexPanel and will need to sign in again.'
            : 'This account will lose website administrator access and be signed out.'}
          confirmLabel={confirmation.enabled ? 'Grant access' : 'Remove access'}
          danger={!confirmation.enabled}
          onCancel={() => setConfirmation(null)}
          onConfirm={saveChange}
        >
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-800"><AccountIdentity account={confirmation.account} /></div>
        </AccountConfirmationDialog>
      )}
    </div>
  );
}
