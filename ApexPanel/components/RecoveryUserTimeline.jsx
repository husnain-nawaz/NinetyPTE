import { useId, useState } from 'react';
import { formatAccountNumber } from '../../backend/shared/accountNumber.js';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, FolderLock, History, Info, LifeBuoy, RotateCcw, Trash2, UserRound, X } from 'lucide-react';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { formatUtcTimestamp } from './adminCalendarDates';
import { TablePagination } from './PaginatedTable';
import { UserAvatar } from './UserIdentity';
import { SupportDialog, SupportError } from './support/SupportDialog';
import { BUTTON, MUTED, useSupportData } from './support/supportUi';

const actionLabels = { profile: 'Profile deletion', learning: 'Learning history reset' };
const eventTypes = {
  referred: { label: 'Referred by Support', Icon: LifeBuoy },
  case_activity: { label: 'Support case updated', Icon: LifeBuoy },
  approved: { label: 'Recovery approved', Icon: Check },
  declined: { label: 'Recovery declined', Icon: X },
  reopened: { label: 'Referral reopened', Icon: RotateCcw },
  restored: { label: 'Data restored', Icon: Check },
  expired: { label: 'Recovery window expired', Icon: Clock3 },
  purged: { label: 'Data permanently deleted', Icon: Trash2 },
};

function TimelineEntry({ item }) {
  const request = item.eventType === 'requested';
  const action = actionLabels[item.kind];
  const { label, Icon } = request
    ? { label: `${action} requested`, Icon: item.kind === 'profile' ? UserRound : FolderLock }
    : eventTypes[item.eventType];
  return <li className="relative flex gap-3 pb-5 last:pb-0 before:absolute before:bottom-0 before:start-[17px] before:top-9 before:w-px before:bg-slate-200 last:before:hidden dark:before:bg-zinc-700">
    <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-theme-accent-soft text-theme-primary dark:bg-zinc-800 dark:text-theme-dark-accent">
      <Icon aria-hidden="true" className="size-4" />
    </span>
    <article className="min-w-0 flex-1 rounded-xl border border-slate-200 p-3 dark:border-zinc-800">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-bold">{label}</h3>
        <time dateTime={item.eventAt} className="text-xs tabular-nums text-slate-600 dark:text-zinc-400">{formatUtcTimestamp(item.eventAt)}</time>
      </header>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
        <span>{request ? `Request #${item.resetId}` : `${action} #${item.resetId}`}</span>
        {item.accountNumber && <span>Account {formatAccountNumber(item.accountNumber)}</span>}
        {item.actorId > 0 && <span>{item.actorName || (request ? 'Student account' : item.actorAccountNumber ? `Staff ${formatAccountNumber(item.actorAccountNumber)}` : 'Staff account')}</span>}
        {item.caseId > 0 && <span>Support case #{item.caseId}</span>}
      </div>
      {request && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
        Recovery deadline <time dateTime={item.deadline}>{formatUtcTimestamp(item.deadline)}</time>
      </p>}
      {item.reason && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.reason}</p>}
    </article>
  </li>;
}

const stateLabels = { hiding: 'Archiving', pending: 'Archived', restoring: 'Restoring', restored: 'Restored', purging: 'Purge in progress', purged: 'Permanently deleted' };
const units = ['B', 'KB', 'MB', 'GB', 'TB'];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const formatSize = bytes => {
  const unit = bytes > 0 ? Math.min(units.length - 1, Math.floor(Math.log10(bytes) / 3)) : 0;
  return `${number.format(bytes / 1000 ** unit)} ${units[unit]}`;
};

function DetailField({ label, children }) {
  return <div className="min-w-0">
    <dt className="text-xs font-medium text-slate-600 dark:text-zinc-400">{label}</dt>
    <dd className="mt-0.5 break-words text-sm font-semibold">{children}</dd>
  </div>;
}

function DateField({ label, value }) {
  return value && <DetailField label={label}><time dateTime={value}>{formatUtcTimestamp(value)}</time></DetailField>;
}

function StorageMeasurement({ title, data, profile }) {
  if (!data) return <section className="rounded-lg border border-slate-200 p-3 dark:border-zinc-700">
    <h4 className="text-sm font-semibold">{title}</h4><p className={`${MUTED} mt-1`}>Size unavailable</p>
  </section>;
  const { recordingBytes, learningBytes, profileFileBytes, recordings, learningRecords, profileFiles,
    evaluations, practiceAttempts, mockTests, unmeasuredRecordings, unavailableSections, measuredAt } = data;
  const totalBytes = recordingBytes + learningBytes + profileFileBytes;
  return <section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-zinc-700">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h4 className="text-sm font-semibold">{title}</h4>
      <span className="text-base font-bold tabular-nums" title={`${number.format(totalBytes)} bytes`}>{formatSize(totalBytes)}</span>
    </div>
    <p className="text-xs text-slate-600 dark:text-zinc-400">Measured <time dateTime={measuredAt}>{formatUtcTimestamp(measuredAt)}</time></p>
    <dl className="grid gap-2 sm:grid-cols-2">
      <DetailField label="Recording files">{formatSize(recordingBytes)} · {number.format(recordings)} recordings</DetailField>
      <DetailField label="Learning storage">{formatSize(learningBytes)} · {number.format(learningRecords)} records</DetailField>
      {profile && <DetailField label="Profile photo and résumé files">{formatSize(profileFileBytes)} · {number.format(profileFiles)} files</DetailField>}
    </dl>
    <p className="text-xs text-slate-600 dark:text-zinc-400">
      {number.format(evaluations)} evaluations · {number.format(practiceAttempts)} practice attempts · {number.format(mockTests)} mock tests
    </p>
    {unmeasuredRecordings > 0 && <p className="text-xs text-slate-600 dark:text-zinc-400">{number.format(unmeasuredRecordings)} external or unmeasured recordings</p>}
    {Boolean(unavailableSections?.length) && <p className="text-xs text-slate-600 dark:text-zinc-400">Some storage sources were unavailable during measurement.</p>}
  </section>;
}

function ResetRecord({ item }) {
  return <article className="space-y-3">
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-bold">{actionLabels[item.kind]} · Request #{item.resetId}</h3>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold dark:bg-zinc-800">{stateLabels[item.status]}</span>
    </header>
    <dl className="grid gap-2.5 sm:grid-cols-2">
      <DetailField label="Requested by">{item.requesterName || (item.userId ? 'Student account' : 'Profile data purged')}
        {item.accountNumber && <span className="block text-xs font-normal text-slate-600 dark:text-zinc-400">Account {formatAccountNumber(item.accountNumber)}</span>}
      </DetailField>
      {item.requesterEmail && <DetailField label="Account email at request">{item.requesterEmail}</DetailField>}
      <DateField label="Requested" value={item.requestedAt} />
      <DateField label="Recovery deadline" value={item.deadline} />
      <DateField label="Restored" value={item.restoredAt} />
      <DateField label="Permanently deleted" value={item.purgedAt} />
    </dl>
    <StorageMeasurement title="Measured in archive" data={item.archiveStorage} profile={item.kind === 'profile'} />
    {(item.purgedAt || item.purgeStorage) && <StorageMeasurement title="Measured before permanent purge" data={item.purgeStorage} profile={item.kind === 'profile'} />}
    {(item.archiveStorage || item.purgeStorage) && <p className="text-xs text-slate-600 dark:text-zinc-400">
      Stored files and learning content measured in bytes. Database overhead and browser storage are excluded.
    </p>}
  </article>;
}

function Accordion({ title, Icon, expanded, onToggle, children }) {
  const id = useId();
  return <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-700">
    <h3>
      <button type="button" id={`${id}-button`} aria-controls={id} aria-expanded={expanded} onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left text-sm font-bold hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary dark:hover:bg-zinc-800">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" />{title}
        <ChevronDown aria-hidden="true" className={`ms-auto size-4 motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
    </h3>
    <div id={id} role="region" aria-labelledby={`${id}-button`} aria-hidden={!expanded} inert={!expanded}
      className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-in-out ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="min-h-0 overflow-hidden">
        <div className="space-y-3 border-t border-slate-200 p-3 dark:border-zinc-700 sm:p-4">{children}</div>
      </div>
    </div>
  </section>;
}

export default function RecoveryUserTimeline({ row, onClose }) {
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineVisited, setTimelineVisited] = useState(false);
  const [detailsPage, setDetailsPage] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const path = `/api/learning-data/recovery/users/${row.resetId}`;
  const details = useSupportData(`${path}/details?page=${detailsPage}`);
  const { data, pending, error } = useSupportData(timelineVisited ? `${path}/timeline?page=${page}&pageSize=${pageSize}` : null);
  const account = details.data?.account ?? row;
  const current = details.data?.page ?? detailsPage;
  const reset = details.data?.items[0];
  return <SupportDialog title="Recovery activity" fixedHeight onClose={onClose}>
    <div className="flex items-center gap-3 border-b border-slate-200 pb-3 dark:border-zinc-800">
      <UserAvatar account={account} className="size-10 text-sm" />
      <div className="min-w-0">
        <p className="break-words text-sm font-bold">{account.name}</p>
        <p className="break-all text-xs text-slate-600 dark:text-zinc-400">{account.email}</p>
        {account.accountNumber && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
          Account {formatAccountNumber(account.accountNumber)}
        </p>}
      </div>
    </div>
    <Accordion title="Reset details" Icon={Info} expanded={detailsOpen} onToggle={() => setDetailsOpen(open => !open)}>
      <SupportError>{details.error?.message}</SupportError>
      {details.pending && <ListRowsSkeleton label="Loading reset details" count={4} />}
      {reset && <ResetRecord item={reset} />}
      {details.data?.total === 0 && <p className={MUTED}>No reset details are available.</p>}
      {details.data?.total > 1 && <nav aria-label="Reset requests" className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-zinc-700">
        <button type="button" className={`${BUTTON} size-11 p-0`} aria-label="Newer reset request" disabled={details.pending || current <= 1}
          onClick={() => setDetailsPage(current - 1)}><ChevronLeft aria-hidden="true" className="size-4" /></button>
        <p className={`${MUTED} tabular-nums`} role="status">Request {current} of {details.data.total}</p>
        <button type="button" className={`${BUTTON} size-11 p-0`} aria-label="Older reset request" disabled={details.pending || current >= details.data.total}
          onClick={() => setDetailsPage(current + 1)}><ChevronRight aria-hidden="true" className="size-4" /></button>
      </nav>}
    </Accordion>
    <Accordion title="Timeline" Icon={History} expanded={timelineOpen} onToggle={() => {
      setTimelineVisited(true);
      setTimelineOpen(open => !open);
    }}>
      <SupportError>{error?.message}</SupportError>
      {pending && <ListRowsSkeleton label="Loading recovery timeline" count={5} />}
      {data?.items.length === 0 && <p className={MUTED}>No recovery activity has been recorded for this user.</p>}
      {Boolean(data?.items.length) && <ol aria-label="Recovery events, newest first">
        {data.items.map(item => <TimelineEntry key={item.id} item={item} />)}
      </ol>}
      <TablePagination label="Recovery timeline pages" itemName="event" page={data?.page ?? page} pageSize={pageSize} data={data}
        loading={pending} error={error} pageSizeLabel="Events per page" hideSinglePage onPageChange={setPage}
        onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
    </Accordion>
  </SupportDialog>;
}
