import { useEffect, useState } from 'react';
import { ArrowDownUp, CheckCheck, ChevronLeft, ChevronRight, Clock3, Inbox, Mail, MailOpen, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { CONTACT_CATEGORIES, CONTACT_STATUSES, contactReference } from '../../../backend/shared/contactMessages.js';
import { LoadingNumber, TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { recordIconButton } from '../commerce/recordDisplay';
import useSuccessNotice from '../useSuccessNotice';
import { listInboxMessages } from './contactInboxApi';
import { ContactStatus, formatInboxDate, inboxButton } from './contactInboxDisplay';
import ContactMessageDrawer from './ContactMessageDrawer';

const initialFilters = { box: 'inbox', status: '', category: '', search: '', sort: 'newest', page: 1, pageSize: 20 };
const mailboxes = [
  { box: 'inbox', label: 'Inbox', Icon: Inbox },
  { box: 'trash', label: 'Recycle Bin', Icon: Trash2 },
];
const statusFilters = [
  { key: 'new', Icon: Mail, tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  { key: 'in_progress', Icon: Clock3, tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { key: 'replied', Icon: MailOpen, tone: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' },
  { key: 'resolved', Icon: CheckCheck, tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
];
const skeletonColumns = ['w-5/6 max-w-28', 'w-4/5 max-w-52', 'w-16', 'w-16', 'w-6'];
const skeletonColumnClasses = ['hidden @xl:table-cell', '', 'hidden @3xl:table-cell', 'hidden @4xl:table-cell', ''];
const filterFieldClass = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-300 focus-visible:border-theme-primary focus-visible:outline-2 focus-visible:outline-theme-primary/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-500';
const number = new Intl.NumberFormat();

export default function ContactInboxPanel({ canPurge }) {
  const [filters, setFilters] = useState(initialFilters);
  const [search, setSearch] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [failedRequest, setFailedRequest] = useState(null);
  const [version, setVersion] = useState(0);
  const [preview, setPreview] = useState(null);
  const [notice, setNotice] = useSuccessNotice();
  const inTrash = filters.box === 'trash';
  const data = snapshot?.filters.box === filters.box ? snapshot.data : null;
  const error = failedRequest?.filters === filters && failedRequest.version === version ? failedRequest.message : '';
  const refreshing = !error && (snapshot?.filters !== filters || snapshot?.version !== version);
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
    listInboxMessages(filters, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSnapshot({ data: result, filters, version });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          const message = failure.name === 'TimeoutError' ? 'The inbox took too long to load. Try refreshing.' : failure.message || 'Couldn’t load contact messages.';
          setFailedRequest({ filters, version, message });
        }
      });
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
    <section aria-labelledby="contact-inbox-heading" className="@container space-y-4 @xl:space-y-5">
      <header className="relative isolate flex items-start justify-between gap-3 overflow-hidden rounded-2xl bg-slate-950 bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--color-theme-primary)_36%,transparent),transparent_65%)] px-4 py-5 text-white @xl:items-center @xl:px-6 @xl:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -top-44 -right-10 -z-10 hidden size-80 rounded-full border border-white/10 shadow-[0_0_0_26px_#ffffff0a,0_0_0_52px_#ffffff08] @xl:block" />
        <div className="flex min-w-0 items-center gap-4">
          <span className="hidden size-12 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 @xl:grid">
            <Mail aria-hidden="true" className="size-5" strokeWidth={1.75} />
          </span>
          <div>
            <h1 id="contact-inbox-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight focus:outline-none @xl:text-3xl">Contact Us</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200 @xl:text-sm">Manage messages from your website contact form.</p>
          </div>
        </div>
        <button type="button" onClick={refresh} disabled={refreshing} title="Refresh messages"
          className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 text-sm font-semibold transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default disabled:opacity-60 @xl:px-4">
          <RefreshCw aria-hidden="true" className={`size-4 ${refreshing ? 'motion-safe:animate-spin' : ''}`} />
          <span className="sr-only @xl:not-sr-only">Refresh</span>
        </button>
      </header>

      {!inTrash && (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 @xl:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-800" role="group" aria-label="Quick status filters">
          {statusFilters.map(({ key, Icon, tone }) => (
            <button type="button" key={key} aria-pressed={filters.status === key}
              onClick={() => filterBy({ status: filters.status === key ? '' : key })}
              className="flex min-h-19 min-w-0 cursor-pointer items-center gap-2.5 bg-white px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary aria-pressed:bg-theme-accent-soft aria-pressed:shadow-[inset_0_-2px_var(--color-theme-primary)] @3xl:gap-3.5 @3xl:px-5 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:aria-pressed:bg-zinc-800">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg @3xl:size-10 ${tone}`}><Icon aria-hidden="true" className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold leading-tight text-slate-600 dark:text-zinc-400">{CONTACT_STATUSES[key]}</span>
                <span className="mt-0.5 block min-h-6 break-all text-lg leading-tight font-bold tabular-nums @xl:text-xl"><LoadingNumber loading={!counts && !error} value={counts && number.format(counts[key])} /></span>
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex min-h-13 items-stretch gap-4 border-b border-slate-200 px-3 @xl:gap-6 @xl:px-5 dark:border-zinc-800" role="group" aria-label="Contact mailboxes">
          {mailboxes.map(({ box, label, Icon }) => (
            <button type="button" key={box} aria-pressed={filters.box === box} data-apex-action="navigate"
              onClick={() => { if (filters.box !== box) filterBy({ box, status: '' }); }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-0.5 text-xs font-bold whitespace-nowrap text-slate-600 transition-colors hover:text-slate-950 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-primary aria-pressed:border-theme-primary aria-pressed:text-theme-secondary @xl:gap-2 @xl:px-1 @xl:text-sm dark:text-zinc-400 dark:hover:text-white dark:aria-pressed:text-theme-dark-accent">
              <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
              <span className="min-w-[3ch] rounded-full bg-slate-100 px-1.5 py-0.5 text-center text-[11px] tabular-nums text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                <LoadingNumber loading={!counts && !error} value={counts && number.format(counts[box])} />
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-3 py-3 @xl:px-5 dark:border-zinc-800">
          <div className="grid grid-cols-2 gap-2 @4xl:grid-cols-[minmax(12rem,1fr)_minmax(8rem,0.55fr)_minmax(10rem,0.7fr)_8.75rem]">
            <div className="relative min-w-0">
              <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-slate-500 dark:text-zinc-400" />
              <input aria-label="Search contact messages" type="text" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120}
                placeholder="Search…" className={`${filterFieldClass} pl-9 placeholder:font-medium placeholder:text-slate-500 dark:placeholder:text-zinc-400 ${search ? 'pr-11' : ''}`} />
              {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className={`${recordIconButton} absolute inset-y-0 right-0 rounded-lg`}>
                <X aria-hidden="true" className="size-4" />
              </button>}
            </div>
            <InboxSelect label="Filter by status" value={filters.status} onChange={(event) => filterBy({ status: event.target.value })}>
              <option value="">All statuses</option>
              {statusFilters.map(({ key }) => <option value={key} key={key}>{CONTACT_STATUSES[key]}</option>)}
            </InboxSelect>
            <InboxSelect label="Filter by category" value={filters.category} onChange={(event) => filterBy({ category: event.target.value })}>
              <option value="">All categories</option>
              {CONTACT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              <option value="uncategorized">Uncategorized</option>
            </InboxSelect>
            <InboxSelect label="Sort messages" icon={ArrowDownUp} value={filters.sort} onChange={(event) => filterBy({ sort: event.target.value })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </InboxSelect>
          </div>
          <div role="status" className={notice ? 'rounded-xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300' : 'sr-only'}>{notice}</div>
          {error && <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>}
          {refreshing && <span className="sr-only" role="status">Loading messages</span>}
        </div>

        <table aria-label={inTrash ? 'Messages in the Recycle Bin' : 'Contact messages'} aria-busy={refreshing} className="w-full table-fixed text-left">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-600 uppercase dark:border-zinc-800 dark:bg-zinc-950/45 dark:text-zinc-400">
            <tr>
              <th scope="col" className="hidden w-[27%] px-5 py-3 @xl:table-cell">Sender</th>
              <th scope="col" className="px-3 py-3 @xl:px-5">Message</th>
              <th scope="col" className="hidden w-30 px-3 py-3 @3xl:table-cell">Status</th>
              <th scope="col" className="hidden w-31 px-3 py-3 @4xl:table-cell">{inTrash ? 'Moved to bin' : 'Received'}</th>
              <th scope="col" className="w-13 py-3 @xl:w-15"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {data?.items.map((item) => (
              <MessageRow key={item.id} item={item} inTrash={inTrash} onOpen={() => setPreview(item)} />
            ))}
            {refreshing && !data?.items.length && <TableRowsSkeleton cells={skeletonColumns} count={4}
              columnClassNames={skeletonColumnClasses} cellClassName="h-18 px-3 py-3 @xl:px-5" />}
          </tbody>
        </table>
        {!refreshing && !error && !data?.items.length && (
          <div className="grid min-h-53 place-items-center px-5 py-8 text-center">
            <div className="mx-auto max-w-sm">
              <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-theme-accent-soft text-theme-secondary ring-4 ring-slate-50 dark:bg-white/10 dark:text-theme-dark-accent dark:ring-white/5">
                {filtered ? <Search aria-hidden="true" className="size-5" /> : inTrash ? <Trash2 aria-hidden="true" className="size-5" /> : <Inbox aria-hidden="true" className="size-5" />}
              </span>
              <p className="text-base font-bold tracking-tight">{filtered ? 'No matching messages' : inTrash ? 'Recycle Bin is empty' : 'No contact messages yet'}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 @xl:text-sm dark:text-zinc-400">
                {filtered ? 'Try a different search or clear the filters.' : inTrash ? 'You can restore deleted messages from here.' : 'New contact form submissions will appear here.'}
              </p>
              {filtered && <button type="button" onClick={clearFilters} className={`${inboxButton} mt-3`}>Clear filters</button>}
            </div>
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 @xl:px-5 dark:border-zinc-800 dark:text-zinc-400">
          <p className="tabular-nums">
            {data ? total ? `${number.format((page - 1) * pageSize + 1)}–${number.format(Math.min(page * pageSize, total))} of ${number.format(total)}` : '0 messages' : <LoadingNumber loading={refreshing} />}
          </p>
          <div className="flex items-center gap-0.5 @xl:gap-1">
            <InboxSelect label="Messages per page" value={filters.pageSize} onChange={(event) => filterBy({ pageSize: Number(event.target.value) })}>
              {[10, 20, 50].map((size) => <option key={size} value={size}>{size} per page</option>)}
            </InboxSelect>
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

function InboxSelect({ label, icon: Icon, value, onChange, children }) {
  return (
    <div className="relative min-w-0">
      {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto hidden size-3.5 text-slate-500 @sm:block dark:text-zinc-400" />}
      <select aria-label={label} value={value} onChange={onChange}
        className={`${filterFieldClass} ${Icon ? '@sm:pl-8' : ''}`}>
        {children}
      </select>
    </div>
  );
}

function MessageRow({ item, inTrash, onOpen }) {
  const date = inTrash ? item.trashedAt : item.createdAt;
  const reference = contactReference(item.id);
  const initials = item.name.trim().split(/\s+/, 2).map((word) => Array.from(word)[0]).join('');
  return (
    <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/45">
      <td className="hidden px-5 py-4 align-top @xl:table-cell">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="hidden size-9 shrink-0 place-items-center rounded-full bg-theme-accent-soft text-xs font-bold text-theme-secondary uppercase @3xl:grid dark:bg-white/10 dark:text-theme-dark-accent">{initials}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold" title={item.name}>{item.name}</p>
            <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-zinc-400" title={item.email}>{item.email}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3.5 align-top @xl:px-5">
        <p className="truncate text-xs font-semibold text-slate-600 @xl:hidden dark:text-zinc-400">{item.name}</p>
        <button type="button" onClick={onOpen} title={item.subject} aria-haspopup="dialog"
          className="block min-h-11 max-w-full cursor-pointer truncate rounded text-left text-sm font-bold decoration-theme-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-theme-primary @xl:min-h-6">
          {item.subject}
        </button>
        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">{item.preview}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-zinc-800">{reference}</span>
          {item.category && <span>{item.category}</span>}
          <span className="@4xl:hidden">{formatInboxDate(date)}</span>
          <span className="@3xl:hidden"><ContactStatus status={item.status} /></span>
        </div>
      </td>
      <td className="hidden px-3 py-4 align-top @3xl:table-cell"><ContactStatus status={item.status} /></td>
      <td className="hidden px-3 py-4.5 align-top text-xs text-slate-600 @4xl:table-cell dark:text-zinc-400">{formatInboxDate(date)}</td>
      <td className="py-2 pr-1.5 align-top @xl:pr-4">
        <button type="button" onClick={onOpen} className={recordIconButton} title="Open message" aria-label={`Open ${reference} from ${item.name}`} aria-haspopup="dialog">
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </td>
    </tr>
  );
}
