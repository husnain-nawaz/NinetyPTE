import { useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import AccountConfirmationDialog from '../AccountConfirmationDialog';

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
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100"
    >
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-zinc-700">
          <h2 id={titleId} className="text-base font-extrabold">{title}</h2>
          <button type="button" onClick={close} disabled={saving} aria-label="Close editor" className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
          <fieldset disabled={saving} className="space-y-4">
            <Fields draft={draft} update={update} record={record} />
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-700 dark:text-rose-400">{error}</p>}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-zinc-700">
          <button type="button" onClick={close} disabled={saving} className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-theme-primary px-4 py-2 text-sm font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50">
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
