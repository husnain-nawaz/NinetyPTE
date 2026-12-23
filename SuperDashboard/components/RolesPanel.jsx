import { useEffect, useRef, useState } from 'react';
import { Eye, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { DASHBOARD_PERMISSIONS } from '../../backend/shared/dashboardPermissions.js';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import RoleRemovalDialog from './RoleRemovalDialog';
import PermanentDeleteButton from './recycle-bin/PermanentDeleteButton';
import RecycleBinConfirmation from './recycle-bin/RecycleBinConfirmation';
import RecycleBinToggle from './recycle-bin/RecycleBinToggle';
import useRecycleBin from './recycle-bin/useRecycleBin';
import {
  deleteDashboardRole, fetchDashboardRoles, fetchDashboardRoleUsers, fetchTrashedDashboardRoles, purgeDashboardRole, restoreDashboardRole, saveDashboardRole, setDashboardRoleAssignment,
} from '../services/superAdminApi';

const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
const FIELD = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const BUTTON = 'inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-45 dark:border-zinc-700 dark:hover:bg-zinc-800';
const PRIMARY = 'inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-700 px-3 py-1.5 text-sm font-bold text-white hover:bg-cyan-800 disabled:cursor-default disabled:opacity-45';
const MUTED = 'text-sm text-slate-600 dark:text-zinc-400';
const ERROR = 'text-sm text-rose-700 dark:text-rose-400';
const NEW_ROLE = { id: null, name: '', permissions: [] };
const roleRecycleBin = { read: fetchTrashedDashboardRoles, restore: restoreDashboardRole, purge: purgeDashboardRole };

function RoleAssignments({ role }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [pendingUserId, setPendingUserId] = useState(null);
  const [removalTarget, setRemovalTarget] = useState(null);
  const [notice, setNotice] = useState(null);
  const loading = !result || result.search !== search || result.page !== page || result.revision !== revision;

  useEffect(() => {
    const request = new AbortController();
    fetchDashboardRoleUsers(role.id, { search, page, signal: request.signal }).then((data) => {
      if (request.signal.aborted) return;
      if (!data.items.length && page > 1) setPage(page - 1);
      else setResult({ search, page, revision, data });
    }, (error) => {
      if (!request.signal.aborted) setResult({ search, page, revision, error: error.message });
    });
    return () => request.abort();
  }, [role.id, search, page, revision]);

  function searchUsers(event) {
    event.preventDefault();
    setNotice(null);
    setSearch(query.trim());
    setPage(1);
  }

  async function changeAssignment(user, assigned) {
    setNotice(null);
    setPendingUserId(user.id);
    try {
      await setDashboardRoleAssignment(role.id, user.id, assigned);
      setNotice({ text: `${role.name} ${assigned ? 'assigned to' : 'removed from'} ${user.name}.` });
      setRevision((previous) => previous + 1);
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setPendingUserId(null);
    }
  }

  return (
    <section className={`${CARD} space-y-4`} aria-labelledby="role-users-heading">
      <h2 id="role-users-heading" className="font-bold">Role assignments</h2>
      <form onSubmit={searchUsers} className="flex flex-wrap items-center gap-2">
        <label className="min-w-40 flex-1">
          <span className="sr-only">Find a user by name or email</span>
          <input type="search" maxLength={190} className={FIELD} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a user by name or email" />
        </label>
        <button type="submit" className={BUTTON} disabled={Boolean(pendingUserId)}><Search aria-hidden="true" className="size-4" /> Search</button>
        {search && <button type="button" className={BUTTON} disabled={Boolean(pendingUserId)} onClick={() => { setQuery(''); setSearch(''); setPage(1); }}>Assigned users</button>}
      </form>

      {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? ERROR : MUTED}>{notice.text}</p>}
      {loading && <p role="status" className="sr-only">Loading users…</p>}
      {!loading && result.error && <p role="alert" className={ERROR}>{result.error} <button type="button" className="underline" onClick={() => setRevision((previous) => previous + 1)}>Retry</button></p>}
      {!loading && result.data?.items.length === 0 && <p className={MUTED}>{search ? 'No users match this search.' : 'No users have this role yet.'}</p>}
      {!loading && result.data?.items.length > 0 && (
        <ul aria-label={search ? 'Matching users' : 'Assigned users'} className="divide-y divide-slate-100 dark:divide-zinc-800">
          {result.data.items.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0 break-words">
                <p className="text-sm font-semibold">{user.name}</p>
                <p className={MUTED}>{user.email}</p>
              </div>
              <button
                type="button"
                disabled={Boolean(pendingUserId)}
                aria-label={`${user.assigned ? 'Remove role from' : 'Assign role to'} ${user.email}`}
                aria-haspopup={user.assigned ? 'dialog' : undefined}
                className={BUTTON}
                onClick={() => { if (user.assigned) setRemovalTarget(user); else changeAssignment(user, true); }}
              >
                {pendingUserId === user.id ? 'Saving…' : user.assigned ? 'Remove role' : 'Assign role'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && result.data && (page > 1 || result.data.hasMore) && (
        <div className="flex items-center gap-3">
          <button type="button" className={BUTTON} disabled={page === 1 || Boolean(pendingUserId)} onClick={() => setPage(page - 1)}>Previous</button>
          <span className={MUTED}>Page {page}</span>
          <button type="button" className={BUTTON} disabled={!result.data.hasMore || Boolean(pendingUserId)} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {removalTarget && (
        <RoleRemovalDialog
          user={removalTarget}
          roleNames={[role.name]}
          onCancel={() => setRemovalTarget(null)}
          onConfirm={() => {
            setRemovalTarget(null);
            changeAssignment(removalTarget, false);
          }}
        />
      )}
    </section>
  );
}

export default function RolesPanel({ darkMode }) {
  const [roles, setRoles] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState(NEW_ROLE);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [archivedRoleId, setArchivedRoleId] = useState(null);
  const [notice, setNotice] = useState(null);
  const bin = useRecycleBin(showDeleted, roleRecycleBin, (role, action) => {
    setNotice({ text: action === 'restore' ? `Restored “${role.name}”.` : `Permanently deleted “${role.name}”.` });
    if (action === 'restore') setRevision((value) => value + 1);
  });
  const displayedRoles = showDeleted ? bin.items : roles;
  const displayedError = showDeleted ? bin.error : loadError;
  const displayedRole = showDeleted ? bin.items.find(({ id }) => id === archivedRoleId) || bin.items[0] : draft;
  const selectedRole = roles?.find((role) => role.id === draft.id);
  const roleNameRef = useRef(null);

  useEffect(() => {
    const request = new AbortController();
    fetchDashboardRoles(request.signal).then((data) => {
      if (!request.signal.aborted) setRoles(data);
    }, (error) => {
      if (!request.signal.aborted) setLoadError(error.message);
    });
    return () => request.abort();
  }, [revision]);

  function selectRole(role) {
    setDraft(role);
    setNotice(null);
    roleNameRef.current?.focus();
  }

  function togglePermission(id) {
    setDraft((previous) => ({
      ...previous,
      permissions: previous.permissions.includes(id)
        ? previous.permissions.filter((permission) => permission !== id)
        : [...previous.permissions, id],
    }));
  }

  async function saveRole(event) {
    event.preventDefault();
    if (showDeleted) return;
    setNotice(null);
    setSaving(true);
    try {
      const role = await saveDashboardRole(draft);
      setRoles((previous) => [...previous.filter(({ id }) => id !== role.id), role].sort((a, b) => a.name.localeCompare(b.name)));
      setDraft(role);
      setNotice({ text: draft.id ? 'Role changes saved.' : 'Role created.' });
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setSaving(false);
    }
  }

  async function removeRole() {
    const { id } = deleteTarget;
    setNotice(null);
    setSaving(true);
    try {
      await deleteDashboardRole(id);
      setRoles((previous) => previous.filter((role) => role.id !== id));
      setDraft((previous) => previous.id === id ? NEW_ROLE : previous);
      setNotice({ text: 'Role moved to the Recycle Bin. Its user assignments were removed.' });
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setSaving(false);
      setDeleteTarget(null);
    }
  }

  return (
    <section aria-labelledby="roles-heading" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="roles-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Roles</h1>
        <RecycleBinToggle active={showDeleted} className={BUTTON} disabled={saving} onClick={() => {
          setNotice(null);
          setShowDeleted(!showDeleted);
          if (!showDeleted) bin.reload();
        }} />
      </header>
      {(!displayedRoles || bin.loading || displayedError) && (displayedError ? (
        <p role="alert" className={ERROR}>{displayedError} <button type="button" className="underline" onClick={() => {
          if (showDeleted) bin.reload();
          else { setLoadError(''); setRevision((previous) => previous + 1); }
        }}>Retry</button></p>
      ) : <p role="status" className="sr-only">Loading roles…</p>)}
      {displayedRoles && !bin.loading && !displayedError && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)]">
          <nav aria-label="Dashboard roles" className={`${CARD} space-y-2`}>
            {!showDeleted && <button type="button" className={`${BUTTON} w-full`} disabled={saving} onClick={() => selectRole(NEW_ROLE)}><Plus aria-hidden="true" className="size-4" /> New role</button>}
            {showDeleted && !displayedRoles.length && <p className={MUTED}>No deleted roles.</p>}
            <ul className="space-y-1">
              {displayedRoles.map((role) => (
                <li key={role.id} className="flex items-center gap-1">
                  <button type="button" aria-label={`${showDeleted ? 'View' : 'Edit'} role ${role.name}`} aria-controls="dashboard-role-form" aria-current={displayedRole?.id === role.id} disabled={saving} onClick={() => showDeleted ? setArchivedRoleId(role.id) : selectRole(role)} className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold hover:bg-slate-100 aria-[current=true]:bg-cyan-50 aria-[current=true]:text-cyan-800 dark:hover:bg-zinc-800 dark:aria-[current=true]:bg-cyan-950 dark:aria-[current=true]:text-cyan-200">
                    <span className="min-w-0 break-words">{role.name}</span>
                    <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 dark:text-zinc-400">{showDeleted ? <><Eye className="size-3" /> View</> : <><Pencil className="size-3" /> Edit</>}</span>
                  </button>
                  {showDeleted ? <>
                    <button type="button" className={BUTTON} aria-haspopup="dialog" aria-label={`Restore role ${role.name}`} onClick={() => bin.requestRestore(role)}>
                      <RotateCcw aria-hidden="true" className="size-3.5" /> Restore
                    </button>
                    <PermanentDeleteButton label={`role ${role.name}`} onClick={() => bin.requestPurge(role)} />
                  </> : <button type="button" disabled={saving} aria-label={`Delete role ${role.name}`} onClick={() => setDeleteTarget(role)} className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-45 dark:text-rose-400 dark:hover:bg-rose-950/50">
                    <Trash2 aria-hidden="true" className="size-3.5" /> Delete
                  </button>}
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-4">
            {displayedRole && <form id="dashboard-role-form" onSubmit={saveRole} className={`${CARD} space-y-4`}>
              <h2 className="font-bold">{showDeleted ? 'Role details' : draft.id ? 'Edit role' : 'Create role'}</h2>
              <label className="block text-sm font-semibold">
                Role name
                <input ref={roleNameRef} className={`${FIELD} mt-1`} value={displayedRole.name} required maxLength={80} disabled={saving} readOnly={showDeleted} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <fieldset disabled={saving || showDeleted} className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-bold">Dashboard permissions</legend>
                {DASHBOARD_PERMISSIONS.map(({ id, label, description }) => (
                  <label key={id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-cyan-500 dark:border-zinc-800 dark:hover:border-cyan-500">
                    <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-cyan-700" checked={displayedRole.permissions.includes(id)} onChange={() => togglePermission(id)} />
                    <span><span className="block text-sm font-semibold">{label}</span><span className={`mt-0.5 block ${MUTED}`}>{description}</span></span>
                  </label>
                ))}
              </fieldset>
              {!showDeleted && <button type="submit" className={PRIMARY} disabled={saving || !draft.name.trim() || !draft.permissions.length}>{draft.id ? 'Save changes' : 'Create role'}</button>}
              {!showDeleted && notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? ERROR : MUTED}>{notice.text}</p>}
            </form>}
            {showDeleted && notice && <p role="status" className={MUTED}>{notice.text}</p>}
            {!showDeleted && selectedRole && <RoleAssignments key={selectedRole.id} role={selectedRole} />}
          </div>
        </div>
      )}
      <ConfirmDeleteModal open={Boolean(deleteTarget)} title="Move role to Recycle Bin?" message="The role and its permission settings will be recoverable. Its user assignments will be removed and can be added again after restore." itemLabel={deleteTarget?.name} confirmLabel="Move to Recycle Bin" darkMode={darkMode} busy={saving} onCancel={() => setDeleteTarget(null)} onConfirm={removeRole} />
      <RecycleBinConfirmation bin={bin} restoreMessage="The role and its permission settings will return. Assign it to users when you are ready." />
    </section>
  );
}
