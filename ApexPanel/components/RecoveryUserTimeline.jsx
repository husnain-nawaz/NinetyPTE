import { useState } from 'react';
import { ArrowUpRight, Check, Clock3, FolderLock, LifeBuoy, RotateCcw, Trash2, UserRound, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ListRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { formatUtcTimestamp } from './adminCalendarDates';
import { TablePagination } from './PaginatedTable';
import { UserAvatar } from './UserIdentity';
import { SupportDialog, SupportError } from './support/SupportDialog';
import { MUTED, useSupportData } from './support/supportUi';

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

function TimelineEntry({ item, params }) {
  const request = item.eventType === 'requested';
  const action = actionLabels[item.kind];
  const { label, Icon } = request
    ? { label: `${action} requested`, Icon: item.kind === 'profile' ? UserRound : FolderLock }
    : eventTypes[item.eventType];
  const review = new URLSearchParams(params);
  review.set('review', item.resetId);
  review.set('reviewTab', 'support');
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
        {item.userId && <span>Account #{item.userId}</span>}
        {item.actorId > 0 && <span>{item.actorName || `Staff #${item.actorId}`}</span>}
      </div>
      {request && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
        Recovery deadline <time dateTime={item.deadline}>{formatUtcTimestamp(item.deadline)}</time>
      </p>}
      {item.reason && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.reason}</p>}
      {item.caseId > 0 && (request || item.eventType === 'referred') && <Link to={`?${review}`}
        className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md text-xs font-semibold text-theme-primary underline-offset-4 hover:underline dark:text-theme-dark-accent">
        Review case #{item.caseId}<ArrowUpRight aria-hidden="true" className="size-3.5" />
      </Link>}
    </article>
  </li>;
}

export default function RecoveryUserTimeline({ row, params, onClose }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { data, pending, error } = useSupportData(`/api/learning-data/recovery/users/${row.resetId}/timeline?page=${page}&pageSize=${pageSize}`);
  const account = data?.account ?? row;
  return <SupportDialog title="Recovery timeline" fixedHeight scrollKey={`${page}:${pageSize}`} onClose={onClose}>
    <div className="flex items-center gap-3 border-b border-slate-200 pb-3 dark:border-zinc-800">
      <UserAvatar account={account} className="size-10 text-sm" />
      <div className="min-w-0">
        <p className="break-words text-sm font-bold">{account.name}</p>
        <p className="break-all text-xs text-slate-600 dark:text-zinc-400">{account.email}</p>
        {account.currentUserId && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
          {account.currentUserId === account.userId ? 'Account' : 'Current account'} #{account.currentUserId}
        </p>}
      </div>
    </div>
    <SupportError>{error?.message}</SupportError>
    {pending && <ListRowsSkeleton label="Loading recovery timeline" count={5} />}
    {data?.items.length === 0 && <p className={MUTED}>No recovery activity has been recorded for this user.</p>}
    {Boolean(data?.items.length) && <ol aria-label="Recovery events, newest first">
      {data.items.map(item => <TimelineEntry key={item.id} item={item} params={params} />)}
    </ol>}
    <TablePagination label="Recovery timeline pages" itemName="event" page={data?.page ?? page} pageSize={pageSize} data={data}
      loading={pending} error={error} pageSizeLabel="Events per page" hideSinglePage onPageChange={setPage}
      onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
  </SupportDialog>;
}
