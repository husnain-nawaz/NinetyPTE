import { BarChart2, ChevronLeft, ChevronRight, ClipboardCheck, Clock, FileText, Plus, Search, ShoppingBag, Sliders } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds';
import { MOCK_TEST_MODES } from './mockTestsData';

export const mockCatalogPanel = 'border-theme-primary/15 bg-[var(--theme-light-surface,#fff)] dark:border-[var(--theme-dark-border,#283354)] dark:bg-[var(--theme-dark-surface,#101526)]';
export const mockCatalogInk = 'text-theme-secondary dark:text-[var(--theme-dark-text,#f8fafc)]';
export const mockCatalogControlTone = `${mockCatalogPanel} ${mockCatalogInk} hover:border-theme-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary dark:hover:border-theme-primary/65`;

export function MockCatalogHeading() {
  return <div className="flex items-center gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-theme-primary/10 text-theme-secondary dark:text-theme-dark-accent">
      <ClipboardCheck aria-hidden="true" className="size-5" />
    </span>
    <h1 className={`text-lg font-extrabold sm:text-xl ${mockCatalogInk}`}>Mock Tests</h1>
  </div>;
}

export function MockCatalogSurface({ children }) {
  return <section className={`min-w-0 space-y-5 rounded-2xl border p-4 shadow-2xs sm:p-6 ${mockCatalogPanel}`}>
    {children}
  </section>;
}

export function MockCatalogToolbar({ mode, modes = MOCK_TEST_MODES, onSelectMode, children }) {
  return <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${mockCatalogPanel}`}>
    <nav aria-label="Mock test types" className="flex flex-wrap items-center gap-1.5">
      {modes.map(({ id, label }) => <button type="button" key={id} aria-pressed={mode === id} onClick={() => onSelectMode(id)}
        className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${mode === id
          ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
          : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>{label}</button>)}
    </nav>
    {children}
  </div>;
}

export function MockCatalogSearch({ value, onChange, placeholder = 'Search...' }) {
  return <div className="relative min-w-0">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
    <input type="search" aria-label="Search mock tests" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)}
      className={`w-40 max-w-full rounded-full border py-1.5 pl-8.5 pr-3.5 text-xs outline-none focus:border-theme-primary sm:w-48 dark:focus:border-theme-primary ${mockCatalogPanel} ${mockCatalogInk}`} />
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

export function MockCatalogCard({ kind, icon: Icon = FileText, number, title, detail, children, metadata, actions, ...events }) {
  const featured = Boolean(kind);
  const background = kind === 'create'
    ? 'border-theme-primary/20 bg-theme-primary/5 dark:bg-theme-primary/10'
    : kind === 'free'
      ? 'border-theme-primary/30 bg-theme-primary/5 dark:bg-theme-primary/10'
      : `${mockCatalogPanel} hover:border-theme-primary/35 dark:hover:border-theme-primary/55`;
  return <div {...events} className={`flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border px-4 transition-[border-color] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-theme-primary data-[mock-draggable=true]:cursor-grab data-[mock-draggable=true]:select-none data-[mock-dragging=true]:cursor-grabbing data-[mock-dragging=true]:opacity-60 data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-theme-primary ${featured ? 'py-3.5' : 'py-3'} ${background}`}>
    <div className="flex min-w-0 items-center gap-3">
      {children}
      <span className={`grid shrink-0 place-items-center text-xs font-bold tabular-nums text-theme-secondary dark:text-theme-dark-accent ${featured
        ? `size-10 rounded-xl border ${mockCatalogPanel}` : 'size-9 rounded-lg bg-theme-primary/10'}`}>
        {number ?? <Icon aria-hidden="true" className={featured ? 'size-5' : 'size-4'} />}
      </span>
      <div className="min-w-0">
        <div className={`text-xs font-bold wrap-anywhere ${featured ? 'sm:text-sm' : 'sm:text-[13px]'} ${mockCatalogInk}`}>{title}</div>
        {detail && <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)]">{detail}</p>}
        {metadata && <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-[var(--theme-dark-muted-text,#94a3b8)]">{metadata}</div>}
      </div>
    </div>
    {actions && <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">{actions}</div>}
  </div>;
}

export function MockCatalogQuestionCount({ count }) {
  return <span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3" />Questions: {count}</span>;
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

const catalogPrimaryAction = 'inline-flex min-h-10 items-center justify-center gap-1.5 bg-theme-secondary px-4 py-1.5 text-xs font-bold text-theme-on-secondary shadow-2xs hover:bg-theme-secondary-hover hover:text-theme-on-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary';

export function MockCatalogBuyLink({ to, title }) {
  return <Link to={to} className={`${catalogPrimaryAction} rounded-lg`} aria-label={`Buy access to ${title}`}>
    <ShoppingBag aria-hidden="true" className="size-3.5" />Buy
  </Link>;
}

export function MockCatalogCreate({ title = 'Create Your Own Mock Test', detail, range, label = 'Create', onCreate, buyHref, checkingAccess }) {
  return <MockCatalogCard kind="create" icon={Sliders} title={title} detail={detail}
    actions={<>
      {range && <span className={`text-[11px] font-medium ${mockCatalogInk}`}>{range}</span>}
      {checkingAccess ? <span aria-hidden="true" className="loading-shimmer loading-shimmer--block h-10 w-18 rounded-lg" /> :
      buyHref ? <MockCatalogBuyLink to={buyHref} title={title} /> : onCreate &&
      <button type="button" onClick={onCreate} className={`${catalogPrimaryAction} cursor-pointer rounded-full`}>
        <Plus aria-hidden="true" className="size-3.5" />{label}
      </button>}
    </>} />;
}

export function MockCatalogPagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  const arrow = `flex size-8 cursor-pointer items-center justify-center rounded-lg hover:bg-theme-primary/10 disabled:cursor-default disabled:opacity-40 ${mockCatalogInk}`;
  return <nav aria-label="Mock test pages" className="flex flex-wrap items-center justify-center gap-2 pt-2">
    <button type="button" className={arrow} onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft aria-hidden="true" className="size-4" /></button>
    {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <button key={number} type="button"
      aria-current={page === number ? 'page' : undefined} onClick={() => onChange(number)}
      className={`size-8 cursor-pointer rounded-full text-xs font-bold ${page === number
        ? 'bg-theme-primary text-theme-on-primary'
        : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>{number}</button>)}
    <button type="button" className={arrow} onClick={() => onChange(page + 1)} disabled={page === totalPages} aria-label="Next page"><ChevronRight aria-hidden="true" className="size-4" /></button>
  </nav>;
}
