import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { useEffect, useRef, useState } from 'react';
import { Eye, LockKeyhole, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import AccountConfirmationDialog from './AccountConfirmationDialog';
import RolePermissionPicker from './RolePermissionPicker';
import RoleRemovalDialog from './RoleRemovalDialog';
import PermanentDeleteButton from './recycle-bin/PermanentDeleteButton';
import RecycleBinConfirmation from './recycle-bin/RecycleBinConfirmation';
import RecycleBinToggle from './recycle-bin/RecycleBinToggle';
import useRecycleBin from './recycle-bin/useRecycleBin';
import SupportRoleAssignments from './support/SupportTeamPanel';
import {
  deleteDashboardRole, fetchDashboardRoles, fetchDashboardRoleUsers, fetchTrashedDashboardRoles, purgeDashboardRole, restoreDashboardRole, saveDashboardRole, setDashboardRoleAssignment,
} from '../services/apexPanelApi';

const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-5';
const FIELD = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950';
const BUTTON = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-45 dark:border-zinc-700 dark:hover:bg-zinc-800 sm:min-h-9';
const PRIMARY = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-700 px-3 py-1.5 text-sm font-bold text-white hover:bg-cyan-800 disabled:cursor-default disabled:opacity-45 sm:min-h-9';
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
  const [assignmentTarget, setAssignmentTarget] = useState(null);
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
          <span className="sr-only">Find a user by name, email, or account number</span>
          <input type="search" maxLength={190} className={FIELD} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or account #" />
        </label>
        <button type="submit" className={BUTTON} aria-label="Search users" disabled={Boolean(pendingUserId)}>
          <Search aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Search</span>
        </button>
        {search && <button type="button" className={BUTTON} disabled={Boolean(pendingUserId)} onClick={() => { setQuery(''); setSearch(''); setPage(1); }}>Assigned users</button>}
      </form>

      {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? ERROR : MUTED}>{notice.text}</p>}
      {loading && <p role="status" className="sr-only">Loading users</p>}
      {!loading && result.error && <p role="alert" className={ERROR}>{result.error} <button type="button" className="underline" onClick={() => setRevision((previous) => previous + 1)}>Retry</button></p>}
      {!loading && result.data?.items.length === 0 && <p className={MUTED}>{search ? 'No users match this search.' : 'No users have this role yet.'}</p>}
      {!loading && result.data?.items.length > 0 && (
        <ul aria-label={search ? 'Matching users' : 'Assigned users'} className="divide-y divide-slate-100 dark:divide-zinc-800">
          {result.data.items.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0 break-words">
                <p className="text-sm font-semibold">{user.name}</p>
                <p className={MUTED}>{user.email}</p>
                {user.accountNumber && <p className={MUTED}>{formatAccountNumber(user.accountNumber)}</p>}
              </div>
              <button
                type="button"
                disabled={Boolean(pendingUserId)}
                aria-label={`${user.assigned ? 'Remove role from' : 'Assign role to'} ${user.email}`}
                aria-haspopup="dialog"
                className={BUTTON}
                onClick={() => { if (user.assigned) setRemovalTarget(user); else setAssignmentTarget(user); }}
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
      {assignmentTarget && <AccountConfirmationDialog
        title="Assign dashboard role?"
        description={<>Grant <strong>{role.name}</strong> access to <strong>{assignmentTarget.email}</strong>.</>}
        confirmLabel="Assign role"
        onCancel={() => setAssignmentTarget(null)}
        onConfirm={() => { setAssignmentTarget(null); changeAssignment(assignmentTarget, true); }}
      />}
    </section>
  );
}

export default function RolesPanel({ darkMode }) {
  const [roles, setRoles] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState(null);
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
  const roleDraft = draft ?? roles?.find((role) => role.isSupportRole) ?? roles?.[0] ?? NEW_ROLE;
  const displayedRole = showDeleted ? bin.items.find(({ id }) => id === archivedRoleId) || bin.items[0] : roleDraft;
  const selectedRole = roles?.find((role) => role.id === roleDraft.id);
  const readOnly = showDeleted || Boolean(displayedRole?.isSystem);
  const roleGroups = showDeleted ? [['Deleted roles', displayedRoles]] : [
    ['Permanent roles', roles?.filter(({ isSystem }) => isSystem)],
    ['Custom roles', roles?.filter(({ isSystem }) => !isSystem)],
  ];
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
    if (!role.isSystem) requestAnimationFrame(() => roleNameRef.current?.focus({ preventScroll: true }));
  }

  function togglePermission(id) {
    setDraft((previous) => {
      const role = previous ?? roleDraft;
      return {
        ...role,
        permissions: role.permissions.includes(id)
          ? role.permissions.filter((permission) => permission !== id)
          : [...role.permissions, id],
      };
    });
  }

  async function saveRole(event) {
    event.preventDefault();
    if (readOnly) return;
    setNotice(null);
    setSaving(true);
    try {
      const role = await saveDashboardRole(roleDraft);
      setRoles((previous) => [...previous.filter(({ id }) => id !== role.id), role].sort((a, b) => a.name.localeCompare(b.name)));
      setDraft(role);
      setNotice({ text: roleDraft.id ? 'Role changes saved.' : 'Role created.' });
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
      setDraft((previous) => previous?.id === id ? NEW_ROLE : previous);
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
        <div>
          <ApexPanelPageHeading id="roles-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Roles</ApexPanelPageHeading>
          <p className={`mt-1 ${MUTED}`}>Review feature access and assign permanent or custom roles.</p>
        </div>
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
      ) : <p role="status" className="sr-only">Loading roles</p>)}
      {displayedRoles && !bin.loading && !displayedError && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)]">
          <nav aria-label="Dashboard roles" className={`${CARD} @container space-y-3`}>
            {!showDeleted && <button type="button" className={`${BUTTON} w-full`} disabled={saving} onClick={() => selectRole(NEW_ROLE)}><Plus aria-hidden="true" className="size-4" /> New role</button>}
            {roleGroups.map(([heading, entries]) => (
              <section key={heading} aria-label={heading} className="space-y-1.5">
                <h2 className="text-xs font-bold text-slate-600 dark:text-zinc-400">{heading}</h2>
                {!entries.length && <p className={MUTED}>{showDeleted ? 'No deleted roles.' : 'No roles in this group.'}</p>}
                <ul className={showDeleted ? 'space-y-1' : 'grid gap-1 @min-[270px]:grid-cols-2'}>
                  {entries.map((role) => (
                    <li key={role.id} className="flex min-w-0 items-center gap-1">
                      <button type="button" aria-label={`${showDeleted || role.isSystem ? 'View' : 'Edit'} role ${role.name}`}
                        aria-controls="dashboard-role-form" aria-current={displayedRole?.id === role.id} disabled={saving}
                        onClick={() => showDeleted ? setArchivedRoleId(role.id) : selectRole(role)}
                        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold hover:bg-slate-100 aria-[current=true]:bg-theme-accent-soft aria-[current=true]:text-theme-primary sm:min-h-9 dark:hover:bg-zinc-800 dark:aria-[current=true]:bg-zinc-800 dark:aria-[current=true]:text-theme-dark-accent">
                        {role.isSystem ? <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
                          : showDeleted ? <Eye aria-hidden="true" className="size-3.5 shrink-0" />
                            : <Pencil aria-hidden="true" className="size-3.5 shrink-0" />}
                        <span className="min-w-0 break-words">{role.name}</span>
                      </button>
                      {showDeleted ? <>
                        <button type="button" className={BUTTON} aria-haspopup="dialog" aria-label={`Restore role ${role.name}`} onClick={() => bin.requestRestore(role)}>
                          <RotateCcw aria-hidden="true" className="size-3.5" /> Restore
                        </button>
                        <PermanentDeleteButton label={`role ${role.name}`} onClick={() => bin.requestPurge(role)} />
                      </> : !role.isSystem && <button type="button" disabled={saving} title="Move to Recycle Bin" aria-label={`Delete role ${role.name}`}
                        onClick={() => setDeleteTarget(role)}
                        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-rose-700 hover:bg-rose-50 disabled:opacity-45 sm:size-9 dark:text-rose-400 dark:hover:bg-rose-950/50">
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </button>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>

          <div className="min-w-0 space-y-4">
            {displayedRole && <form id="dashboard-role-form" onSubmit={saveRole} className={`${CARD} space-y-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">{readOnly ? displayedRole.name : roleDraft.id ? 'Edit role' : 'Create role'}</h2>
                  {displayedRole.isSystem && <p className={`mt-1 ${MUTED}`}>{displayedRole.description}</p>}
                </div>
                {displayedRole.isSystem && <span className="inline-flex items-center gap-1.5 rounded-full bg-theme-accent-soft px-2.5 py-1 text-xs font-semibold text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
                  <LockKeyhole aria-hidden="true" className="size-3" /> Permanent role
                </span>}
              </div>
              {!readOnly && <label className="block text-sm font-semibold">
                Role name
                <input ref={roleNameRef} className={`${FIELD} mt-1`} value={displayedRole.name} required maxLength={80} disabled={saving} onChange={(event) => setDraft({ ...roleDraft, name: event.target.value })} />
              </label>}
              <RolePermissionPicker key={displayedRole.id ?? 'new'} permissions={displayedRole.permissions} readOnly={readOnly} disabled={saving} onToggle={togglePermission} />
              <div className="flex flex-wrap items-center gap-2">
                {!readOnly && <button type="submit" className={PRIMARY} disabled={saving || !roleDraft.name.trim() || !roleDraft.permissions.length}>{roleDraft.id ? 'Save changes' : 'Create role'}</button>}
                {displayedRole.isSystem && !displayedRole.isSupportRole && <button type="button" className={BUTTON} onClick={() => selectRole({
                  ...NEW_ROLE, name: `${displayedRole.name} copy`, permissions: displayedRole.permissions,
                })}>Create custom copy</button>}
                {!showDeleted && selectedRole && <a href="#role-users-heading" className={BUTTON}>Manage assignments</a>}
              </div>
              {!showDeleted && notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? ERROR : MUTED}>{notice.text}</p>}
            </form>}
            {showDeleted && notice && <p role="status" className={MUTED}>{notice.text}</p>}
            {!showDeleted && selectedRole && (selectedRole.isSupportRole
              ? <SupportRoleAssignments key={selectedRole.id} roleId={selectedRole.id} />
              : <RoleAssignments key={selectedRole.id} role={selectedRole} />)}
            {!showDeleted && <details className={CARD}>
              <summary className="cursor-pointer text-sm font-bold">Website Owner and ApexPanel administrator access</summary>
              <ul className={`mt-3 list-disc space-y-1 pl-5 ${MUTED}`}>
                <li>The Website Owner manages website administrators in Settings.</li>
                <li>Administrators manage roles, Support agents and their targets, and the Tawk connection.</li>
                <li>Administrators can author, preview, publish, unpublish, and reorder mock tests.</li>
                <li>Moderate accounts, end sign-in sessions, and view security history.</li>
                <li>Change website theme, favicon, search engine visibility, or sign-up settings.</li>
                <li>Delete, restore, or permanently remove payments, voucher orders, and discounts.</li>
                <li>Manually allocate or revoke mock test vouchers. A Payment Verifier can issue paid mock vouchers by confirming the purchase.</li>
                <li>Export question banks and review webhook logs.</li>
              </ul>
            </details>}
          </div>
        </div>
      )}
      <ConfirmDeleteModal open={Boolean(deleteTarget)} title="Move role to Recycle Bin?" message="The role and its permission settings will be recoverable. Its user assignments will be removed and can be added again after restore." itemLabel={deleteTarget?.name} confirmLabel="Move to Recycle Bin" darkMode={darkMode} busy={saving} onCancel={() => setDeleteTarget(null)} onConfirm={removeRole} />
      <RecycleBinConfirmation bin={bin} restoreMessage="The role and its permission settings will return. Assign it to users when you are ready." />
    </section>
  );
}
