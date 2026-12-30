import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Ticket, X } from 'lucide-react';
import AccountConfirmationDialog from '../AccountConfirmationDialog';
import { recordDrawerClass, recordIconButton, recordPrimaryButton } from './recordDisplay';

export default function CommerceRecordEditor({ record, onSave, onClose, title, saveLabel, initialDraft, prepareSave, Fields }) {
  const [draft, setDraft] = useState(() => initialDraft(record));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const dialogRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const update = (key, value) => {
    setError('');
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  async function save(fields) {
    setError('');
    setSaving(true);
    try {
      await onSave(fields, record?.id);
      close();
    } catch (failure) {
      setError(failure.message || 'Unable to save the record.');
      setSaving(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (saving || confirmation) return;
    setError('');

    const { fields, prompt, error: validationError } = prepareSave(draft, record);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (prompt) {
      setConfirmation({ ...prompt, fields });
      return;
    }
    save(fields);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving && !confirmation) close();
      }}
      className={recordDrawerClass}
    >
      <form onSubmit={submit} className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-zinc-800">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-theme-accent-soft text-theme-secondary dark:bg-white/10 dark:text-theme-dark-accent"><Ticket aria-hidden="true" className="size-5" /></span>
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-extrabold tracking-tight sm:text-xl">{title}</h2>
          <button type="button" onClick={close} disabled={saving} aria-label="Close editor" className={recordIconButton}>
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <fieldset disabled={saving} className="space-y-4">
            <Fields draft={draft} update={update} record={record} />
          </fieldset>
          {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800 dark:bg-rose-400/10 dark:text-rose-200">{error}</p>}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-zinc-800">
          <button type="button" onClick={close} disabled={saving} className="min-h-11 cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-theme-primary disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={saving} className={recordPrimaryButton}>
            {saving ? 'Saving…' : saveLabel}
          </button>
        </footer>
      </form>
      {confirmation && (
        <AccountConfirmationDialog
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel={confirmation.confirmLabel}
          icon={confirmation.icon}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            setConfirmation(null);
            save(confirmation.fields);
          }}
        />
      )}
    </dialog>
  );
}
