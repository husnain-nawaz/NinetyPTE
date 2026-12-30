import { useEffect, useId, useRef, useState } from 'react';
import { Clock3, Mail, Phone, RotateCcw, Trash2, X } from 'lucide-react';
import { CONTACT_LIMITS, CONTACT_STATUSES, contactReference } from '../../../backend/shared/contactMessages.js';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { fieldClass, labelClass, recordDrawerClass, recordIconButton, recordPrimaryButton } from '../commerce/recordDisplay';
import useRecordDrawer from '../commerce/useRecordDrawer';
import { changeInboxMessage, readInboxMessage } from './contactInboxApi';
import { ContactStatus, formatInboxDate, inboxButton } from './contactInboxDisplay';

const prompts = {
  trash: { title: 'Move message to the Recycle Bin?', label: 'Move to Recycle Bin', icon: Trash2, danger: true },
  restore: { title: 'Restore this message?', label: 'Restore to inbox', icon: RotateCcw, danger: false },
  purge: { title: 'Permanently delete this message?', label: 'Delete permanently', icon: Trash2, danger: true },
};

function eventLabel(event) {
  if (event.action === 'status') return `Status changed from ${CONTACT_STATUSES[event.from]} to ${CONTACT_STATUSES[event.to]}`;
  return {
    note: 'Internal note updated',
    clear_note: 'Internal note cleared',
    trash: 'Moved to Recycle Bin',
    restore: 'Restored to inbox',
  }[event.action];
}

export default function ContactMessageDrawer({ preview, canPurge, onClose, onChange }) {
  const { dialogRef, close } = useRecordDrawer(onClose);
  const headingId = useId();
  const footerFormId = useId();
  const [record, setRecord] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const mutating = useRef(false);
  const item = record ?? preview;
  const inTrash = Boolean(item.trashedAt);
  const reference = contactReference(item.id);
  const dirty = Boolean(record && draft && (draft.status !== record.status || draft.note.trim() !== record.note));
  const blocked = loading || Boolean(pending) || error?.reload;
  const prompt = prompts[confirmation];
  const phoneLink = record?.phone?.replace(/[ ().-]/g, '');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    readInboxMessage(preview.id, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setRecord(next);
        setDraft({ status: next.status, note: next.note });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError({
          message: failure.name === 'TimeoutError' ? 'This message took too long to load.' : failure.message || 'Couldn’t load this message.',
          reload: true,
        });
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [preview.id, version]);

  async function change(action) {
    if (!record || blocked || mutating.current) return;
    mutating.current = true;
    setPending(action);
    setError(null);
    setSaved(false);
    try {
      const next = await changeInboxMessage(record.id, action, {
        revision: record.revision, ...(action === 'update' && draft),
      });
      if (action === 'update') {
        setRecord(next);
        setDraft({ status: next.status, note: next.note });
        setSaved(true);
        onChange(action, record.id);
      } else {
        close(() => {
          onClose();
          onChange(action, record.id);
          document.getElementById('contact-inbox-heading')?.focus({ preventScroll: true });
        });
      }
    } catch (failure) {
      setError({
        message: failure.name === 'TimeoutError' ? 'We couldn’t confirm the change. Reload the message before trying again.' : failure.message || 'Couldn’t update this message.',
        reload: [404, 409].includes(failure.status) || failure.name === 'TimeoutError',
      });
    } finally {
      mutating.current = false;
      setPending('');
    }
  }

  function update(event) {
    const { name, value } = event.target;
    setSaved(false);
    if (!error?.reload) setError(null);
    setDraft((previous) => ({ ...previous, [name]: value }));
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={headingId} className={recordDrawerClass}
      onCancel={(event) => { event.preventDefault(); if (!pending && !confirmation) close(); }}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 dark:border-zinc-800">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-theme-accent-soft text-theme-secondary dark:bg-white/10 dark:text-theme-dark-accent">
            <Mail aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-lg font-extrabold tracking-tight">{inTrash ? 'Recycled message' : 'Contact message'}</h2>
            <p className="font-mono text-xs text-slate-600 dark:text-zinc-400">{reference}</p>
          </div>
          <button type="button" onClick={() => close()} disabled={Boolean(pending)} aria-label="Close message"
            className={recordIconButton}><X aria-hidden="true" className="size-5" /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex flex-wrap items-center gap-2">
              <ContactStatus status={item.status} />
              {item.category && <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">{item.category}</span>}
            </div>
            <h3 className="mt-3 text-xl font-black tracking-tight [overflow-wrap:anywhere] sm:text-2xl">{item.subject}</h3>
            <dl className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-zinc-800">
              <Detail label="Sender">{item.name}</Detail>
              <Detail label="Email">{item.email}</Detail>
              <Detail label="Phone or WhatsApp">
                {loading && !record ? <Shimmer className="mt-1 h-4 w-26" /> : record?.phone || '—'}
              </Detail>
              <Detail label="Received">{formatInboxDate(item.createdAt, true)}</Detail>
              {item.trashedAt && <Detail label="Moved to Recycle Bin">{formatInboxDate(item.trashedAt, true)}</Detail>}
            </dl>
            {record && !inTrash && <div className="mt-4 flex flex-wrap gap-2">
              <a href={`mailto:${encodeURIComponent(record.email).replace('%40', '@')}?subject=${encodeURIComponent(`Re: [${reference}] ${record.subject}`)}`} className={inboxButton}>
                <Mail aria-hidden="true" className="size-4" /> Reply by email
              </a>
              {/^\+?\d{5,20}$/.test(phoneLink ?? '') && <a href={`tel:${phoneLink}`} className={inboxButton}>
                <Phone aria-hidden="true" className="size-4" /> Call
              </a>}
            </div>}
          </section>

          <section aria-busy={loading}>
            <h3 className="mb-2 text-sm font-extrabold">Message</h3>
            {record || !loading
              ? <p className="whitespace-pre-wrap rounded-2xl border border-slate-200 px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere] dark:border-zinc-800">{record?.message ?? preview.preview}</p>
              : <div role="status" aria-label="Loading full message" className="space-y-2 rounded-2xl border border-slate-200 px-4 py-3 dark:border-zinc-800">
                <Shimmer className="h-4 w-full" /><Shimmer className="h-4 w-5/6" /><Shimmer className="h-4 w-2/3" />
              </div>}
          </section>

          {error && <div role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-800 dark:text-rose-200">
            <p>{error.message}</p>
            {error.reload && <button type="button" onClick={() => { setSaved(false); setVersion((current) => current + 1); }}
              className={`${inboxButton} mt-2`}>Reload message</button>}
          </div>}

          {record && draft && (
            <>
              <form id={footerFormId} onSubmit={(event) => { event.preventDefault(); if (dirty) void change('update'); }}>
                <fieldset disabled={inTrash || blocked} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-zinc-800">
                  <legend className="px-1 text-sm font-extrabold">Staff follow-up</legend>
                  {!inTrash && <label className={labelClass}>Status
                    <select name="status" value={draft.status} onChange={update} className={fieldClass}>
                      {['new', 'in_progress', 'replied', 'resolved'].map((status) => <option key={status} value={status}>{CONTACT_STATUSES[status]}</option>)}
                    </select>
                  </label>}
                  {inTrash ? <dl><Detail label="Internal note"><span className="whitespace-pre-wrap">{record.note || '—'}</span></Detail></dl> : (
                    <label className={labelClass}>Internal note <span className="font-normal text-slate-500 dark:text-zinc-400">(staff only)</span>
                      <textarea name="note" rows={3} value={draft.note} maxLength={CONTACT_LIMITS.note} onChange={update} className={`${fieldClass} resize-y`} />
                    </label>
                  )}
                </fieldset>
                <p role="status" className={saved ? 'mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300' : 'sr-only'}>{saved ? 'Changes saved.' : ''}</p>
              </form>
              <section>
                <h3 className="flex items-center gap-2 text-sm font-extrabold"><Clock3 aria-hidden="true" className="size-4" /> Recent activity</h3>
                <ol className="ml-2 mt-3 space-y-3 border-l border-slate-200 pl-4 dark:border-zinc-800">
                  {record.events.map((event) => (
                    <Activity key={event.id} label={eventLabel(event)} detail={`${event.actor} · ${formatInboxDate(event.createdAt, true)}`} />
                  ))}
                  <Activity label="Message received" detail={formatInboxDate(record.createdAt, true)} />
                </ol>
              </section>
            </>
          )}
        </div>

        {record && <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-zinc-800">
          {inTrash ? <>
            <button type="button" onClick={() => setConfirmation('restore')} disabled={blocked} className={recordPrimaryButton}>
              <RotateCcw aria-hidden="true" className="size-4" />{pending === 'restore' ? 'Restoring…' : 'Restore to inbox'}
            </button>
            {canPurge && <button type="button" onClick={() => setConfirmation('purge')} disabled={blocked} className={`${inboxButton} text-rose-800 dark:text-rose-300`}>
              <Trash2 aria-hidden="true" className="size-4" />{pending === 'purge' ? 'Deleting…' : 'Delete permanently'}
            </button>}
          </> : <>
            {dirty ? <button type="button" disabled={blocked} className={inboxButton}
              onClick={() => setDraft({ status: record.status, note: record.note })}>Discard changes</button>
              : <button type="button" onClick={() => setConfirmation('trash')} disabled={blocked} className={inboxButton}>
                <Trash2 aria-hidden="true" className="size-4" />{pending === 'trash' ? 'Moving…' : 'Move to Recycle Bin'}
              </button>}
            <button type="submit" form={footerFormId} disabled={blocked || !dirty} className={recordPrimaryButton}>
              {pending === 'update' ? 'Saving…' : 'Save changes'}
            </button>
          </>}
        </footer>}
      </div>
      {prompt && <AccountConfirmationDialog title={prompt.title} confirmLabel={prompt.label} danger={prompt.danger} icon={prompt.icon}
        description={{
          trash: `${reference} will leave the inbox and can be restored from the Recycle Bin.`,
          restore: `${reference} will return to the inbox with its original status.`,
          purge: `${reference}, its internal note, and its activity will be removed permanently.`,
        }[confirmation]}
        onCancel={() => setConfirmation('')}
        onConfirm={() => { const action = confirmation; setConfirmation(''); void change(action); }} />}
    </dialog>
  );
}

function Detail({ label, children }) {
  return <div className="min-w-0">
    <dt className="text-xs font-semibold text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold [overflow-wrap:anywhere]">{children}</dd>
  </div>;
}

function Activity({ label, detail }) {
  return <li className="relative min-w-0 break-words before:absolute before:-left-[21px] before:top-1.5 before:size-2.5 before:rounded-full before:border-2 before:border-white before:bg-theme-primary dark:before:border-zinc-900">
    <p className="text-sm font-semibold">{label}</p>
    <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{detail}</p>
  </li>;
}
