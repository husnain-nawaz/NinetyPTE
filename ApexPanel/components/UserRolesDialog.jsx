import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { fetchUserDashboardRoles, updateUserDashboardRoles } from '../services/apexPanelApi';
import AccountConfirmationDialog from './AccountConfirmationDialog';
import RoleRemovalDialog from './RoleRemovalDialog';

export default function UserRolesDialog({ user, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const headingId = useId();
  const [roles, setRoles] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [addition, setAddition] = useState(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    fetchUserDashboardRoles(user.id, request.signal).then((data) => {
      if (request.signal.aborted) return;
      setRoles(data);
      setSelected(new Set(data.filter(({ assigned }) => assigned).map(({ id }) => id)));
    }, (err) => {
      if (!request.signal.aborted) setError({ message: err.message, reload: true });
    });
    return () => request.abort();
  }, [user.id, revision]);

  const addRoleIds = roles?.filter(({ id, assigned }) => !assigned && selected.has(id)).map(({ id }) => id) ?? [];
  const rolesToRemove = roles?.filter(({ id, assigned }) => assigned && !selected.has(id)) ?? [];
  const canSave = Boolean(addRoleIds.length || rolesToRemove.length) && !saving && !error?.reload;
  const loadingRoles = roles === null && !error;

  function toggleRole(id, checked) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function reloadRoles() {
    setError(null);
    setRoles(null);
    setRevision((previous) => previous + 1);
  }

  function closeDialog() {
    if (saving) return;
    dialogRef.current.close();
    onClose();
  }

  function submitChanges(event) {
    event.preventDefault();
    if (!canSave || removal || addition) return;
    const changes = { addRoleIds, removeRoleIds: rolesToRemove.map(({ id }) => id) };
    if (rolesToRemove.length) {
      setRemoval({ changes, roleNames: rolesToRemove.map(({ name }) => name) });
      return;
    }
    setAddition({ changes, roleNames: roles.filter(({ id }) => addRoleIds.includes(id)).map(({ name }) => name) });
  }

  async function saveRoles(changes) {
    setSaving(true);
    setError(null);
    try {
      const assignment = await updateUserDashboardRoles(user.id, changes);
      dialogRef.current?.close();
      onSaved(assignment);
    } catch (err) {
      setError({ message: err.message, reload: err.status === 409 });
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        closeDialog();
      }}
      className="apexpanel-panel-enter fixed inset-0 m-auto h-[min(38rem,calc(100svh-2rem))] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <form onSubmit={submitChanges} className="flex h-full flex-col">
        <header className="shrink-0 space-y-1 border-b border-slate-200 p-5 dark:border-zinc-700">
          <h2 id={headingId} className="text-base font-bold">Manage dashboard roles</h2>
          <p className="break-words text-sm font-semibold">{user.name}</p>
          <p className="break-all text-sm text-slate-600 dark:text-zinc-400">{user.email}</p>
        </header>
        <div aria-busy={loadingRoles} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5 [scrollbar-gutter:stable]">
          <fieldset disabled={saving} className="min-w-0 space-y-2">
            <legend className="mb-2 text-sm font-semibold">Dashboard roles</legend>
            {loadingRoles && <ListRowsSkeleton label="Loading dashboard roles" count={5} />}
            {roles?.length === 0 && <p className="text-sm text-slate-600 dark:text-zinc-400">Create a dashboard role in Roles to assign it here.</p>}
            {roles?.map(({ id, name, isSystem, description }) => (
              <label key={id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm hover:border-cyan-600 dark:border-zinc-700 dark:hover:border-cyan-600">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-cyan-700" checked={selected.has(id)} onChange={(event) => toggleRole(id, event.target.checked)} />
                <span className="min-w-0 break-words">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                    {name}
                    {isSystem && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      <LockKeyhole aria-hidden="true" className="size-3" /> Permanent
                    </span>}
                  </span>
                  {description && <span className="mt-0.5 block text-xs text-slate-600 dark:text-zinc-400">{description}</span>}
                </span>
              </label>
            ))}
          </fieldset>
          {error && (
            <div className="space-y-1 text-sm text-rose-700 dark:text-rose-300">
              <p role="alert">{error.message}</p>
              {error.reload && <button type="button" onClick={reloadRoles} className="cursor-pointer font-semibold underline">Reload roles</button>}
            </div>
          )}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 p-4 dark:border-zinc-700">
          <button type="button" disabled={saving} onClick={closeDialog} className="min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" disabled={!canSave} className="min-h-11 min-w-24 cursor-pointer rounded-lg bg-cyan-700 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-default disabled:opacity-50">{saving ? 'Saving…' : 'Save roles'}</button>
        </footer>
      </form>
      {removal && (
        <RoleRemovalDialog
          user={user}
          roleNames={removal.roleNames}
          hasAdditions={removal.changes.addRoleIds.length > 0}
          onCancel={() => setRemoval(null)}
          onConfirm={() => {
            setRemoval(null);
            saveRoles(removal.changes);
          }}
        />
      )}
      {addition && (
        <AccountConfirmationDialog
          title="Assign dashboard roles?"
          description={<>Confirm access for <strong className="font-semibold">{user.email}</strong>.</>}
          confirmLabel="Assign roles"
          onCancel={() => setAddition(null)}
          onConfirm={() => {
            setAddition(null);
            saveRoles(addition.changes);
          }}
        >
          <ul aria-label="Roles to assign" className="list-disc space-y-1 rounded-lg bg-slate-50 py-2 pr-3 pl-8 text-sm [overflow-wrap:anywhere] dark:bg-zinc-800">
            {addition.roleNames.map((name) => <li key={name}>{name}</li>)}
          </ul>
        </AccountConfirmationDialog>
      )}
    </dialog>
  );
}
