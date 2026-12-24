import { useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { ExternalLink, LockKeyhole } from 'lucide-react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT, TAWK_INBOX_URL } from '../../../backend/shared/siteSupport.js';
import { apiRequest } from '../../services/adminApiRequest';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { SupportDialog, SupportError } from './SupportDialog';
import { BUTTON, FIELD, MUTED, PRIMARY, SUPPORT_API, useSupportData } from './supportUi';

function ConnectionSettings({ record, onSaved, setBusy }) {
  const [connection, setConnection] = useState(record);
  const [draft, setDraft] = useState(record);
  const [editing, setEditing] = useState(!record.chatUrl);
  const [confirmEdit, setConfirmEdit] = useState(false);
  const [busy, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (!editing || busy) return;
    const chatUrl = getTawkChatUrl(draft.chatUrl);
    if (!chatUrl && (draft.chatUrl.trim() || draft.isEnabled)) {
      setError('Enter a valid tawk.to widget code or direct chat link.');
      return;
    }
    setSaving(true);
    setBusy(true);
    setError('');
    try {
      const saved = await apiRequest(SITE_SUPPORT_ENDPOINT, {
        method: 'PUT', body: JSON.stringify({ isEnabled: draft.isEnabled, config: { chatUrl, revision: connection.revision } }),
      });
      setConnection(saved);
      setDraft(saved);
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Website chat connection</h3>
        {!editing && <button type="button" className={BUTTON} onClick={() => setConfirmEdit(true)}>
          <LockKeyhole aria-hidden="true" className="size-4" /> Edit connection
        </button>}
      </div>
      <label className="block text-sm font-semibold">tawk.to widget code or direct chat link
        <textarea className={`${FIELD} read-only:bg-slate-100 dark:read-only:bg-zinc-800`} rows={3} maxLength={16000}
          value={draft.chatUrl} readOnly={!editing || busy} onChange={(event) => setDraft({ ...draft, chatUrl: event.target.value })} />
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-4 accent-cyan-700" checked={draft.isEnabled} disabled={!editing || busy}
          onChange={(event) => setDraft({ ...draft, isEnabled: event.target.checked })} />
        Show chat on the public website
      </label>
      {editing && <div className="flex flex-wrap gap-2">
        <button type="submit" className={PRIMARY} disabled={busy}>{busy ? 'Saving…' : 'Save and lock'}</button>
        <button type="button" className={BUTTON} disabled={busy} onClick={() => { setDraft(connection); setError(''); setEditing(false); }}>Cancel edit</button>
      </div>}
      <SupportError>{error}</SupportError>
      {confirmEdit && <AccountConfirmationDialog title="Unlock chat settings?" confirmLabel="Unlock settings" icon={LockKeyhole}
        description="Saving a different widget link will change the chat visitors see on NinetyPTE."
        onCancel={() => setConfirmEdit(false)} onConfirm={() => { setConfirmEdit(false); setEditing(true); }} />}
    </form>
  );
}

function AdminConnectionSettings(props) {
  const [attempt, setAttempt] = useState(0);
  const { data, error, pending } = useSupportData(`${SUPPORT_API}/connection`, attempt);
  if (pending) return <CyanBarsLoader compact label="Loading chat settings" />;
  if (error) return <div className="space-y-2"><SupportError>{error.message}</SupportError>
    <button type="button" className={BUTTON} onClick={() => setAttempt(attempt + 1)}>Retry</button></div>;
  return data && <ConnectionSettings record={data} {...props} />;
}

export default function SupportInboxDialog({ isAdmin, connected, onClose, onSaved }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <SupportDialog title="Support inbox" busy={busy} onClose={onClose}>
      <div className="space-y-2">
        <p className={MUTED}>{connected ? 'Use your own tawk.to account to read and reply to chats.' : 'An ApexPanel administrator must connect the website chat before opening the inbox here.'}</p>
        <button type="button" className={PRIMARY} disabled={!connected || busy} onClick={() => setConfirmOpen(true)}>
          <ExternalLink aria-hidden="true" className="size-4" /> Open tawk.to inbox
        </button>
      </div>
      {isAdmin && <AdminConnectionSettings setBusy={setBusy} onSaved={onSaved} />}
      {confirmOpen && <AccountConfirmationDialog title="Open the tawk.to inbox?" confirmLabel="Open inbox" icon={ExternalLink}
        description="The tawk.to dashboard will open in a new tab."
        onCancel={() => setConfirmOpen(false)} onConfirm={() => {
          setConfirmOpen(false);
          window.open(TAWK_INBOX_URL, '_blank', 'noopener,noreferrer');
        }} />}
    </SupportDialog>
  );
}
