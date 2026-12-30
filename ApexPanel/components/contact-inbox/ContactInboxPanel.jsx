import { useEffect, useState } from 'react';
import { ArrowDownUp, ArrowUpRight, CheckCheck, ChevronLeft, ChevronRight, Clock3, Inbox, Mail, MailOpen, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { CONTACT_CATEGORIES, CONTACT_STATUSES, contactReference } from '../../../backend/shared/contactMessages.js';
import { LoadingNumber, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { fieldClass, recordIconButton } from '../commerce/recordDisplay';
import useSuccessNotice from '../useSuccessNotice';
import { listInboxMessages } from './contactInboxApi';
import { ContactStatus, formatInboxDate, inboxButton } from './contactInboxDisplay';
import ContactMessageDrawer from './ContactMessageDrawer';

const initialFilters = { box: 'inbox', status: '', category: '', search: '', sort: 'newest', page: 1, pageSize: 20 };
const statusFilters = [
  { key: 'new', Icon: Mail, tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  { key: 'in_progress', Icon: Clock3, tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { key: 'replied', Icon: MailOpen, tone: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' },
  { key: 'resolved', Icon: CheckCheck, tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
];
const skeletonColumns = ['w-5/6 max-w-28', 'w-4/5 max-w-52', 'w-16', 'w-16', 'w-6'];
const skeletonColumnClasses = ['hidden sm:table-cell', '', 'hidden md:table-cell', 'hidden xl:table-cell', ''];
const number = new Intl.NumberFormat();

export default function ContactInboxPanel({ canPurge }) {
  const [filters, setFilters] = useState(initialFilters);
  const [search, setSearch] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [preview, setPreview] = useState(null);
  const [notice, setNotice] = useSuccessNotice();
  const inTrash = filters.box === 'trash';
  const data = snapshot?.box === filters.box ? snapshot.data : null;
  const refreshing = loading || Boolean(data && snapshot.filters !== filters && !error);
  const filtered = Boolean(filters.search || filters.status || filters.category);
  const counts = snapshot?.data.counts;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const term = search.trim();
      setFilters((current) => current.search === term ? current : { ...current, search: term, page: 1 });
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listInboxMessages(filters, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setSnapshot({ box: filters.box, data: result, filters }); })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.name === 'TimeoutError' ? 'The inbox took too long to load. Try refreshing.' : failure.message || 'Couldn’t load contact messages.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, version]);

  function refresh() {
    setVersion((current) => current + 1);
  }

  function filterBy(changes) {
    setFilters((current) => ({ ...current, page: 1, ...changes }));
  }

  function clearFilters() {
    setSearch('');
    filterBy({ search: '', status: '', category: '' });
  }

  function changed(action, id) {
    if (action !== 'update') {
      setSnapshot((current) => current && ({
        ...current, data: { ...current.data, items: current.data.items.filter((item) => item.id !== id) },
      }));
    }
    setNotice({
      update: 'Changes saved.',
      trash: 'Message moved to the Recycle Bin.',
      restore: 'Message restored to the inbox.',
      purge: 'Message permanently deleted.',
    }[action]);
    refresh();
  }

  const total = data?.total ?? 0;
  const page = data?.page ?? 1;
  const pageSize = data?.pageSize ?? filters.pageSize;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section aria-labelledby="contact-inbox-heading" className="mx-auto w-full max-w-[94rem] space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-theme-accent-soft text-theme-secondary sm:grid dark:bg-white/10 dark:text-theme-dark-accent">
            <Mail aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h1 id="contact-inbox-heading" tabIndex={-1} className="text-2xl font-extrabold tracking-tight focus:outline-none sm:text-3xl">Contact Us</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Review and manage messages from the website contact form.</p>
          </div>
        </div>
        <button type="button" onClick={refresh} disabled={refreshing} title="Refresh messages"
          className={`${inboxButton} max-sm:size-11 max-sm:px-0`}>
          <RefreshCw aria-hidden="true" className={`size-4 ${refreshing ? 'motion-safe:animate-spin' : ''}`} />
          <span className="sr-only sm:not-sr-only">Refresh</span>
        </button>
      </header>

      {!inTrash && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4" role="group" aria-label="Quick status filters">
          {statusFilters.map(({ key, Icon, tone }) => (
            <button type="button" key={key} aria-pressed={filters.status === key}
              onClick={() => filterBy({ status: filters.status === key ? '' : key })}
              className={`flex min-h-20 min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border bg-white p-2.5 text-left transition-colors hover:border-theme-primary/60 focus-visible:outline-2 focus-visible:outline-theme-primary sm:gap-3 sm:p-3 dark:bg-zinc-900 ${filters.status === key
                ? 'border-theme-primary ring-1 ring-theme-primary/35' : 'border-slate-200 dark:border-zinc-800'}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-10 ${tone}`}><Icon aria-hidden="true" className="size-4" /></span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-600 dark:text-zinc-400">{CONTACT_STATUSES[key]}</span>
                <span className="block min-h-7 text-lg font-black tabular-nums"><LoadingNumber loading={!counts && !error} value={counts && number.format(counts[key])} /></span>
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="space-y-3 border-b border-slate-200 p-3 sm:p-4 dark:border-zinc-800">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Contact mailboxes">
            {[{ box: 'inbox', label: 'Inbox', Icon: Inbox }, { box: 'trash', label: 'Recycle Bin', Icon: Trash2 }].map(({ box, label, Icon }) => (
              <button type="button" key={box} aria-pressed={filters.box === box}
                onClick={() => { if (filters.box !== box) filterBy({ box, status: '' }); }}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-theme-primary sm:px-3 ${filters.box === box
                  ? 'bg-theme-primary/10 text-theme-secondary dark:text-theme-dark-accent' : 'text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800'}`}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
                <span className="min-w-[3ch] rounded-md bg-slate-100 px-1 text-center text-xs tabular-nums text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <LoadingNumber loading={!counts && !error} value={counts && number.format(counts[box])} />
                </span>
              </button>
            ))}
          </div>
          <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(15rem,1fr)_minmax(9rem,0.52fr)_minmax(11rem,0.7fr)_minmax(8.5rem,0.42fr)]">
            <div className="relative min-w-0">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500 dark:text-zinc-400" />
              <input aria-label="Search contact messages" type="text" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120}
                placeholder="Search name, email, message or reference" className={`${fieldClass} mt-0! pl-9 pr-10`} />
              {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className={`${recordIconButton} absolute inset-y-0 right-0`}>
                <X aria-hidden="true" className="size-4" />
              </button>}
            </div>
            <select aria-label="Filter by status" className={`${fieldClass} mt-0!`} value={filters.status} onChange={(event) => filterBy({ status: event.target.value })}>
              <option value="">All statuses</option>
              {statusFilters.map(({ key }) => <option value={key} key={key}>{CONTACT_STATUSES[key]}</option>)}
            </select>
            <select aria-label="Filter by category" className={`${fieldClass} mt-0!`} value={filters.category} onChange={(event) => filterBy({ category: event.target.value })}>
              <option value="">All categories</option>
              {CONTACT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              <option value="uncategorized">Uncategorized</option>
            </select>
            <div className="relative min-w-0">
              <ArrowDownUp aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500 dark:text-zinc-400" />
              <select aria-label="Sort messages" className={`${fieldClass} mt-0! pl-9`} value={filters.sort} onChange={(event) => filterBy({ sort: event.target.value })}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
          </div>
          <div role="status" className={notice ? 'rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300' : 'sr-only'}>{notice}</div>
          {error && <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>}
          {refreshing && <span className="sr-only" role="status">Loading messages</span>}
        </div>

        <table aria-label={inTrash ? 'Messages in the Recycle Bin' : 'Contact messages'} aria-busy={refreshing} className="w-full table-fixed text-left">
          <thead className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold text-slate-600 dark:border-zinc-800 dark:bg-zinc-950/45 dark:text-zinc-400">
            <tr>
              <th scope="col" className="hidden w-[24%] px-4 py-3 sm:table-cell">Sender</th>
              <th scope="col" className="px-3 py-3 sm:px-4">Message</th>
              <th scope="col" className="hidden w-29 px-3 py-3 md:table-cell">Status</th>
              <th scope="col" className="hidden w-31 px-3 py-3 xl:table-cell">{inTrash ? 'Moved to bin' : 'Received'}</th>
              <th scope="col" className="w-13 py-3"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {data?.items.map((item) => (
              <MessageRow key={item.id} item={item} inTrash={inTrash} onOpen={() => setPreview(item)} />
            ))}
            {refreshing && !data?.items.length && <TableRowsSkeleton cells={skeletonColumns} count={4}
              columnClassNames={skeletonColumnClasses} cellClassName="h-20 px-3 py-3 sm:px-4" />}
          </tbody>
        </table>
        {!refreshing && !error && !data?.items.length && (
          <div className="grid min-h-56 place-items-center px-6 py-8 text-center">
            <div className="mx-auto max-w-sm">
              <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                {filtered ? <Search aria-hidden="true" className="size-5" /> : inTrash ? <Trash2 aria-hidden="true" className="size-5" /> : <Inbox aria-hidden="true" className="size-5" />}
              </span>
              <p className="text-base font-extrabold">{filtered ? 'No matching messages' : inTrash ? 'Recycle Bin is empty' : 'No contact messages yet'}</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                {filtered ? 'Try a different search or clear the filters.' : inTrash ? 'Deleted messages appear here and can be restored.' : 'New submissions from the website appear here.'}
              </p>
              {filtered && <button type="button" onClick={clearFilters} className={`${inboxButton} mt-3`}>Clear filters</button>}
            </div>
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-600 sm:px-4 dark:border-zinc-800 dark:text-zinc-400">
          <p className="min-w-[12ch] tabular-nums">
            {data ? total ? `${number.format((page - 1) * pageSize + 1)}–${number.format(Math.min(page * pageSize, total))} of ${number.format(total)}` : '0 messages' : <LoadingNumber loading={refreshing} />}
          </p>
          <div className="flex items-center gap-1.5">
            <select aria-label="Messages per page" value={filters.pageSize} onChange={(event) => filterBy({ pageSize: Number(event.target.value) })}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
              {[10, 20, 50].map((size) => <option key={size} value={size}>{size} per page</option>)}
            </select>
            <button type="button" className={recordIconButton} aria-label="Previous page" disabled={refreshing || Boolean(error) || page <= 1}
              onClick={() => filterBy({ page: page - 1 })}><ChevronLeft aria-hidden="true" className="size-4" /></button>
            <button type="button" className={recordIconButton} aria-label="Next page" disabled={refreshing || Boolean(error) || page >= pages}
              onClick={() => filterBy({ page: page + 1 })}><ChevronRight aria-hidden="true" className="size-4" /></button>
          </div>
        </footer>
      </div>

      {preview && <ContactMessageDrawer key={preview.id} preview={preview} canPurge={canPurge} onClose={() => setPreview(null)} onChange={changed} />}
    </section>
  );
}

function MessageRow({ item, inTrash, onOpen }) {
  const date = inTrash ? item.trashedAt : item.createdAt;
  return (
    <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/45">
      <td className="hidden px-4 py-3.5 align-top sm:table-cell">
        <p className="truncate text-sm font-extrabold" title={item.name}>{item.name}</p>
        <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-zinc-400" title={item.email}>{item.email}</p>
      </td>
      <td className="px-3 py-3.5 align-top sm:px-4">
        <p className="mb-1 truncate text-xs font-semibold text-slate-600 sm:hidden dark:text-zinc-400">{item.name}</p>
        <button type="button" onClick={onOpen} title={item.subject}
          className="block min-h-11 max-w-full cursor-pointer truncate rounded text-left text-sm font-extrabold hover:underline focus-visible:outline-2 focus-visible:outline-theme-primary sm:min-h-6">
          {item.subject}
        </button>
        <p className="line-clamp-2 break-words text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{item.preview}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
          <span className="font-mono">{contactReference(item.id)}</span>
          {item.category && <span>{item.category}</span>}
          <span className="xl:hidden">{formatInboxDate(date)}</span>
          <span className="md:hidden"><ContactStatus status={item.status} /></span>
        </div>
      </td>
      <td className="hidden px-3 py-3.5 align-top md:table-cell"><ContactStatus status={item.status} /></td>
      <td className="hidden px-3 py-4 align-top text-xs text-slate-600 xl:table-cell dark:text-zinc-400">{formatInboxDate(date)}</td>
      <td className="py-2 pr-1.5 align-top">
        <button type="button" onClick={onOpen} className={recordIconButton} title="Open message" aria-label={`Open ${contactReference(item.id)} from ${item.name}`}>
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </button>
      </td>
    </tr>
  );
}
