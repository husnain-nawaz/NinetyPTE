import { Fragment } from 'react';
import { BarChart2, ChevronLeft, ChevronRight, CircleHelp, ClipboardCheck, FileText, Layers, Plus, Search, ShoppingBag, Sliders } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds';
import { MOCK_TEST_MODES } from './mockTestsData';

export const mockCatalogPanel = 'border-theme-primary/15 bg-[var(--theme-light-surface,#fff)] dark:border-[var(--theme-dark-border,#283354)] dark:bg-[var(--theme-dark-surface,#101526)]';
export const mockCatalogInk = 'text-theme-secondary dark:text-[var(--theme-dark-text,#f8fafc)]';
export const mockCatalogControlTone = `${mockCatalogPanel} ${mockCatalogInk} hover:border-theme-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary dark:hover:border-theme-primary/65`;

export function MockCatalogHeading({ student = false }) {
  return <div className="flex items-center gap-3">
    <span className={`grid shrink-0 place-items-center rounded-full bg-theme-primary/10 text-theme-secondary dark:text-theme-dark-accent ${student ? 'size-12 sm:size-14' : 'size-10'}`}>
      <ClipboardCheck aria-hidden="true" className={student ? 'size-6' : 'size-5'} />
    </span>
    <h1 className={`text-lg font-extrabold ${student ? 'sm:text-2xl' : 'sm:text-xl'} ${mockCatalogInk}`}>Mock Tests</h1>
  </div>;
}

export function MockCatalogSurface({ children }) {
  return <section className={`min-w-0 space-y-5 rounded-2xl border p-4 shadow-2xs sm:p-6 ${mockCatalogPanel}`}>
    {children}
  </section>;
}

export function MockCatalogToolbar({ mode, modes = MOCK_TEST_MODES, onSelectMode, children, segmented = false }) {
  return <div className={`flex flex-wrap items-center justify-between gap-3 ${segmented ? '' : `rounded-xl border px-3 py-2.5 ${mockCatalogPanel}`}`}>
    <nav aria-label="Mock test types" className={segmented
      ? `grid w-full grid-cols-3 gap-1 rounded-2xl border p-1 lg:w-auto ${mockCatalogPanel}`
      : 'flex flex-wrap items-center gap-1.5'}>
      {modes.map(({ id, label }) => <button type="button" key={id} aria-pressed={mode === id} onClick={() => onSelectMode(id)}
        className={`cursor-pointer rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${segmented ? 'min-h-11 px-2 py-1.5 text-xs leading-tight sm:px-4 sm:text-sm' : 'px-4 py-2 text-xs'} ${mode === id
          ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
          : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>{label}</button>)}
    </nav>
    {children}
  </div>;
}

export function MockCatalogSearch({ value, onChange, placeholder = 'Search...', stretch = false }) {
  return <div className={`relative min-w-0 ${stretch ? 'grow basis-24 sm:basis-44 xl:max-w-80' : ''}`}>
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
    <input type="search" aria-label="Search mock tests" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)}
      className={`max-w-full rounded-full border py-1.5 pl-8.5 pr-3.5 text-xs outline-none focus:border-theme-primary dark:focus:border-theme-primary ${stretch ? 'min-h-11 w-full sm:text-sm' : 'w-40 sm:w-48'} ${mockCatalogPanel} ${mockCatalogInk}`} />
  </div>;
}

export const mockCatalogAction = `inline-flex min-h-9 max-w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-[border-color] motion-reduce:transition-none disabled:cursor-default disabled:opacity-45 ${mockCatalogControlTone}`;

export function MockCatalogKinds({ filters, onChange }) {
  return <fieldset className={`flex flex-wrap items-center gap-x-2.5 text-xs ${mockCatalogInk}`}>
    <legend className="sr-only">Mock categories</legend>
    {['prediction', 'preset'].map((kind) => <label key={kind} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={filters[kind]} className="size-4 rounded accent-theme-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary"
        onChange={(event) => onChange(kind, event.target.checked)} />
      {MOCK_CATALOG_KINDS[kind]}
    </label>)}
  </fieldset>;
}

export function MockCatalogCard({ kind, icon: Icon = FileText, number, title, detail, children, metadata, actions, student = false, joined = false, ...events }) {
  const featured = Boolean(kind);
  const background = kind === 'create'
    ? (student ? 'border-theme-primary/25 bg-theme-primary/8 dark:bg-theme-primary/15' : 'border-theme-primary/20 bg-theme-primary/5 dark:bg-theme-primary/10')
    : kind === 'free'
      ? `border-theme-primary/30 ${student ? 'bg-theme-secondary/5 dark:bg-theme-primary/8' : 'bg-theme-primary/5 dark:bg-theme-primary/10'}`
      : `${mockCatalogPanel} hover:border-theme-primary/35 dark:hover:border-theme-primary/55`;
  return <div {...events} className={`flex min-w-0 justify-between gap-3 px-4 transition-[border-color] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-theme-primary data-[mock-draggable=true]:cursor-grab data-[mock-draggable=true]:select-none data-[mock-dragging=true]:cursor-grabbing data-[mock-dragging=true]:opacity-60 data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-theme-primary ${joined ? '' : 'rounded-xl border'} ${student ? 'flex-col py-3 sm:flex-row sm:flex-wrap sm:items-center lg:min-h-19 lg:px-5' : `flex-wrap items-center ${featured ? 'py-3.5' : 'py-3'}`} ${background}`}>
    <div className="flex min-w-0 items-center gap-3">
      {children}
      <span className={`grid shrink-0 place-items-center text-xs font-bold tabular-nums text-theme-secondary dark:text-theme-dark-accent ${student
        ? `size-11 rounded-xl lg:size-13 ${featured ? mockCatalogPanel : 'bg-theme-primary/10'}`
        : featured ? `size-10 rounded-xl border ${mockCatalogPanel}` : 'size-9 rounded-lg bg-theme-primary/10'}`}>
        {number ?? <Icon aria-hidden="true" className={student ? 'size-5 lg:size-6' : featured ? 'size-5' : 'size-4'} />}
      </span>
      <div className="min-w-0">
        <div className={`font-bold wrap-anywhere ${student ? 'text-sm lg:text-base' : `text-xs ${featured ? 'sm:text-sm' : 'sm:text-[13px]'}`} ${mockCatalogInk}`}>{title}</div>
        {detail && <p className={`mt-0.5 text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)] ${student ? 'text-xs sm:text-sm' : 'text-[11px]'}`}>{detail}</p>}
        {metadata && <div className={`mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)] ${student ? 'text-xs' : 'text-[11px]'}`}>{metadata}</div>}
      </div>
    </div>
    {actions && <div className={`flex min-w-0 flex-wrap items-center gap-2 sm:gap-3 ${student ? 'sm:ml-auto sm:justify-end' : 'ml-auto justify-end'}`}>{actions}</div>}
  </div>;
}

export function MockCatalogQuestionCount({ count }) {
  return <span className="inline-flex items-center gap-1"><CircleHelp aria-hidden="true" className="size-3" />Questions: {count}</span>;
}

export function MockCatalogAttempts({ count }) {
  return <span className="inline-flex items-center gap-1"><BarChart2 aria-hidden="true" className="size-3" />Attempt(s): {count}</span>;
}

export function MockCatalogBadges({ track, difficulty, timed = false }) {
  return <>
    {track && <span className={`text-[11px] font-semibold ${mockCatalogInk}`}>{track}</span>}
    {timed && <span className={`text-[11px] font-semibold ${mockCatalogInk}`}>Timed Mock Test</span>}
    {difficulty && <span className="rounded-md bg-theme-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-theme-secondary dark:text-theme-dark-accent">{difficulty}</span>}
  </>;
}

const catalogPrimaryAction = 'inline-flex items-center justify-center gap-1.5 bg-theme-secondary px-4 py-1.5 text-xs font-bold text-theme-on-secondary shadow-2xs hover:bg-theme-secondary-hover hover:text-theme-on-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary';

export function MockCatalogBuyLink({ to, title }) {
  return <Link to={to} className={`${catalogPrimaryAction} min-h-11 rounded-lg sm:min-w-24 sm:text-sm`} aria-label={`Buy access to ${title}`}>
    <ShoppingBag aria-hidden="true" className="size-3.5" />Buy
  </Link>;
}

export function MockCatalogCreate({ title = 'Create Your Own Mock Test', detail, range, label = 'Create', onCreate, student = false }) {
  return <MockCatalogCard kind="create" icon={student ? Layers : Sliders} title={title} detail={detail} student={student}
    actions={<>
      {range && <span className={`font-medium ${student ? 'text-xs sm:text-sm' : 'text-[11px]'} ${mockCatalogInk}`}>{range}</span>}
      <button type="button" onClick={onCreate} className={`${catalogPrimaryAction} cursor-pointer rounded-full ${student ? 'min-h-11 sm:min-w-28 sm:text-sm' : 'min-h-10'}`}>
        <Plus aria-hidden="true" className="size-3.5" />{label}
      </button>
    </>} />;
}

export function MockCatalogPagination({ page, totalPages, onChange, compact = false }) {
  if (totalPages <= 1) return null;
  let pages;
  if (!compact || totalPages <= 5) pages = Array.from({ length: totalPages }, (_, index) => index + 1);
  else if (page <= 3) pages = [1, 2, 3, totalPages];
  else if (page >= totalPages - 2) pages = [1, totalPages - 2, totalPages - 1, totalPages];
  else pages = [1, page - 1, page, page + 1, totalPages];
  const arrow = `flex size-8 cursor-pointer items-center justify-center rounded-lg hover:bg-theme-primary/10 disabled:cursor-default disabled:opacity-40 ${mockCatalogInk}`;
  return <nav aria-label="Mock test pages" className="flex flex-wrap items-center justify-center gap-1.5 pt-2 sm:gap-2">
    <button type="button" className={arrow} onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft aria-hidden="true" className="size-4" /></button>
    {pages.map((number, index) => <Fragment key={number}>
      {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true" className={`px-1 text-sm ${mockCatalogInk}`}>…</span>}
      <button type="button" aria-current={page === number ? 'page' : undefined} onClick={() => onChange(number)}
        className={`cursor-pointer rounded-full text-xs font-bold ${compact ? 'size-9 sm:size-10' : 'size-8'} ${page === number
          ? 'bg-theme-primary text-theme-on-primary'
          : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>{number}</button>
    </Fragment>)}
    <button type="button" className={arrow} onClick={() => onChange(page + 1)} disabled={page === totalPages} aria-label="Next page"><ChevronRight aria-hidden="true" className="size-4" /></button>
  </nav>;
}
