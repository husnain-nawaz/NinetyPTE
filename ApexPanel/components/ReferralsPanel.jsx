import { useEffect, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { TableViewport } from './PaginatedTable';

const cellClass = 'px-2 py-2 sm:px-4';
const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';
const skeletonCells = ['w-10', 'w-24 max-w-full', 'w-5', 'w-5', 'w-5'];

export default function ReferralsPanel() {
  const [search, setSearch] = useState('');
  const [request, setRequest] = useState({ search: '', beforeId: null });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (request.search) query.set('search', request.search);
    if (request.beforeId) query.set('beforeId', request.beforeId);

    apiRequest(`/api/promo/referrals/admin?${query}`, { signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return;
      setData(previous => request.beforeId ? { ...page, items: [...previous.items, ...page.items] } : page);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message || 'Unable to load referrals.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [request]);

  function load(nextRequest) {
    setError('');
    setLoading(true);
    setRequest(nextRequest);
  }

  return (
    <section aria-labelledby="referrals-heading" className="space-y-4">
      <ApexPanelPageHeading id="referrals-heading" className="text-2xl font-bold sm:text-3xl">Referrals</ApexPanelPageHeading>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#14171c]">
        <form className="flex gap-2 border-b border-slate-200 p-3 dark:border-zinc-800" onSubmit={(event) => {
          event.preventDefault();
          load({ search: search.trim(), beforeId: null });
        }}>
          <label className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500" />
            <input type="search" aria-label="Search by referral code or account ID" placeholder="Referral code or account ID"
              value={search} maxLength={32} onChange={event => setSearch(event.target.value)}
              className="h-11 w-full rounded-lg border border-slate-200 py-2 pr-2 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-900" />
          </label>
          <button type="submit" aria-label="Search referrals" className={`${buttonClass} min-w-11 cursor-pointer`}>
            <Search aria-hidden="true" className="size-4 sm:hidden" /><span className="hidden sm:inline">Search</span>
          </button>
        </form>
        {error && <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm text-red-700 dark:text-red-300">
          {error}<button type="button" className={`${buttonClass} cursor-pointer`} onClick={() => load({ ...request })}>Retry</button>
        </div>}
        <TableViewport label="Referral profiles" loading={loading && !request.beforeId} fitContent>
          {loading && <p role="status" className="sr-only">Loading referrals</p>}
          <table aria-busy={loading} className="w-full table-fixed text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <tr>
                <th scope="col" className={`${cellClass} w-[22%]`}>Account</th>
                <th scope="col" className={cellClass}>Code</th>
                <th scope="col" className={`${cellClass} w-[15%] text-right`}>Invited</th>
                <th scope="col" className={`${cellClass} w-[15%] text-right`}>Points</th>
                <th scope="col" className="w-14 sm:w-28"><span className="sr-only">History</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-zinc-800">
              {data?.items.map((profile) => (
                <tr key={profile.userId}>
                  <td className={`${cellClass} break-all font-semibold`}>#{profile.userId}</td>
                  <td className={`${cellClass} break-all font-mono text-xs sm:text-sm`}>{profile.referralCode}</td>
                  <td className={`${cellClass} text-right`}>{profile.totalInvited}</td>
                  <td className={`${cellClass} text-right`}>{profile.pointsBalance}</td>
                  <td className="px-1 text-right sm:px-3">
                    <Link to={`?view=users&account=${profile.userId}&tab=support&section=referrals`}
                      aria-label={`View referral history for account ${profile.userId}`} title="View referral history"
                      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-xs font-semibold text-cyan-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 sm:px-2 dark:text-cyan-300 dark:hover:bg-zinc-800">
                      <span className="hidden sm:inline">History</span><ChevronRight aria-hidden="true" className="size-4" />
                    </Link>
                  </td>
                </tr>
              ))}
              {loading && !data?.items.length && <TableRowsSkeleton cells={skeletonCells} cellClassName="h-11 px-2 sm:px-4" />}
              {loading && request.beforeId && <TableRowsSkeleton cells={skeletonCells} count={2} cellClassName="h-11 px-2 sm:px-4" />}
              {!loading && !error && !data?.items.length && <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
                  {request.search ? 'No matching referral profiles.' : 'No referral profiles yet.'}
                </td>
              </tr>}
            </tbody>
          </table>
        </TableViewport>
        {data?.nextBeforeId && <div className="flex justify-center border-t border-slate-200 p-3 dark:border-zinc-800">
          <button type="button" disabled={loading || Boolean(error)} className={`${buttonClass} cursor-pointer`}
            onClick={() => load({ ...request, beforeId: data.nextBeforeId })}>Load more</button>
        </div>}
      </div>
    </section>
  );
}
