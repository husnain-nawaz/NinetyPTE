import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { formatUtcTimestamp } from './adminCalendarDates';
import { RecoveryStatus } from './LearningRecoveryReview';
import { TableViewport } from './PaginatedTable';
import { UserAvatar } from './UserIdentity';
import { BUTTON, MUTED } from './support/supportUi';

const actionLabel = { profile: 'Profile deletion', learning: 'Learning history reset' };
const cell = 'px-4 py-3 align-middle';

function RequestDates({ row }) {
  return <div className="text-xs tabular-nums">
    <time dateTime={row.resetAt} className="block font-medium">{formatUtcTimestamp(row.resetAt)}</time>
    <p className="mt-1 text-slate-600 dark:text-zinc-400">
      Deadline <time dateTime={row.deadline}>{formatUtcTimestamp(row.deadline)}</time>
    </p>
  </div>;
}

function RequestStatus({ row }) {
  return <div className="space-y-1">
    <RecoveryStatus record={row} showReferralState />
    {row.caseId > 0 && <p className="text-xs text-slate-600 dark:text-zinc-400">Case #{row.caseId}</p>}
  </div>;
}

export default function RecoveryUsersTable({ data, pending, sort, params }) {
  const loading = pending && !data;
  return <TableViewport label="Recovery users" fitContent loading={loading}
    className="flex h-[clamp(17rem,40svh,27rem)] flex-col">
    <table className="w-full shrink-0 table-fixed text-left text-sm" aria-busy={pending}>
      <thead className="sticky top-0 z-10 bg-slate-50 text-xs dark:bg-zinc-800">
        <tr>
          <th scope="col" className={cell}>Student</th>
          <th scope="col" className={`${cell} hidden w-36 @lg:table-cell`}>Action</th>
          <th scope="col" className={`${cell} hidden w-48 @xl:table-cell`} aria-sort={sort === 'oldest' ? 'ascending' : 'descending'}>Requested</th>
          <th scope="col" className={`${cell} hidden w-36 @md:table-cell`}>Status</th>
          <th scope="col" className="w-16 @3xl:w-28"><span className="sr-only">Review</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
        {loading ? <TableRowsSkeleton cells={['h-8 w-4/5', 'h-4 w-4/5', 'h-4 w-4/5', 'h-5 w-4/5', 'h-8 w-12']}
          columnClassNames={['', 'hidden @lg:table-cell', 'hidden @xl:table-cell', 'hidden @md:table-cell']} /> : data?.items.map(row => {
          const next = new URLSearchParams(params);
          next.set('review', row.resetId);
          return <tr key={row.resetId} className="transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/60">
            <th scope="row" className={`${cell} font-normal`}>
              <div className="flex min-w-0 items-start gap-2.5">
                <UserAvatar account={row} className="size-8 text-xs" />
                <div className="min-w-0 space-y-1">
                  <p className="break-words font-semibold">{row.name}</p>
                  <p className="break-all text-xs text-slate-600 dark:text-zinc-400">{row.email}</p>
                  <p className="text-xs tabular-nums text-slate-600 dark:text-zinc-400">Account #{row.userId}</p>
                  <p className="text-xs font-semibold @lg:hidden">{actionLabel[row.kind]}</p>
                  <div className="@xl:hidden"><RequestDates row={row} /></div>
                  <div className="@md:hidden"><RequestStatus row={row} /></div>
                </div>
              </div>
            </th>
            <td className={`${cell} hidden font-medium @lg:table-cell`}>{actionLabel[row.kind]}</td>
            <td className={`${cell} hidden @xl:table-cell`}><RequestDates row={row} /></td>
            <td className={`${cell} hidden @md:table-cell`}><RequestStatus row={row} /></td>
            <td className="px-2">
              {row.caseId > 0 && <Link to={`?${next}`} className={BUTTON} aria-label={`Review ${row.name}`}>
                <span className="hidden @3xl:inline">Review</span><ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>}
            </td>
          </tr>;
        })}
      </tbody>
    </table>
    {data && !data.items.length && <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
      <p className="font-semibold">No matching recovery activity</p>
      <p className={MUTED}>Profile deletions and learning resets appear here.</p>
    </div>}
  </TableViewport>;
}
