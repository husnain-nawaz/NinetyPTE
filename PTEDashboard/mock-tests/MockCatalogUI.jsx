import { BarChart2, ChevronLeft, ChevronRight, ClipboardCheck, Clock, FileText, LockKeyhole, Plus, Search, Sliders } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds';
import { MOCK_TEST_MODES } from './mockTestsData';

const difficultyPills = {
  Easy: 'bg-emerald-50 text-emerald-500',
  Medium: 'bg-amber-50 text-amber-500',
  Difficult: 'bg-rose-50 text-rose-500',
};

export function MockCatalogHeading({ darkMode }) {
  return <div className="flex items-center gap-3">
    <span className={`grid size-10 shrink-0 place-items-center rounded-full ${darkMode ? 'bg-[#1a2433] text-[#4ea5f5]' : 'bg-[#e6eef6] text-[#0b4a7b]'}`}>
      <ClipboardCheck aria-hidden="true" className="size-5" />
    </span>
    <h1 className={`text-lg font-extrabold sm:text-xl ${darkMode ? 'text-[#4ea5f5]' : 'text-[#0b4a7b]'}`}>Mock Tests</h1>
  </div>;
}

export function MockCatalogSurface({ darkMode, children }) {
  return <section className={`min-w-0 space-y-5 rounded-2xl border p-4 shadow-2xs sm:p-6 ${darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-200/80 bg-white'}`}>
    {children}
  </section>;
}

export function MockCatalogToolbar({ mode, modes = MOCK_TEST_MODES, onSelectMode, darkMode, children }) {
  return <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200/80 bg-white'}`}>
    <nav aria-label="Mock test types" className="flex flex-wrap items-center gap-1.5">
      {modes.map(({ id, label }) => <button type="button" key={id} aria-pressed={mode === id} onClick={() => onSelectMode(id)}
        className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-cyan-600 ${mode === id
          ? 'bg-[#12738b] text-white shadow-2xs'
          : darkMode ? 'bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-white' : 'bg-transparent text-[#0b4a7b] hover:bg-slate-50 hover:text-[#12738b]'}`}>{label}</button>)}
    </nav>
    {children}
  </div>;
}

export function MockCatalogSearch({ value, onChange, darkMode, placeholder = 'Search...' }) {
  return <div className="relative min-w-0">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
    <input type="search" aria-label="Search mock tests" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)}
      className={`w-40 max-w-full rounded-full border py-1.5 pl-8.5 pr-3.5 text-xs outline-none focus:border-[#00b4c6] sm:w-48 ${darkMode
        ? 'border-zinc-700 bg-[#14171c] text-zinc-200 placeholder:text-zinc-500' : 'border-slate-200 bg-white text-slate-700'}`} />
  </div>;
}

export const mockCatalogAction = 'inline-flex min-h-9 max-w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-45';

export function MockCatalogKinds({ filters, onChange, darkMode }) {
  return <fieldset className={`flex flex-wrap items-center gap-x-2.5 text-xs ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
    <legend className="sr-only">Mock categories</legend>
    {['prediction', 'preset'].map((kind) => <label key={kind} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={filters[kind]} className="size-4 rounded border-slate-300 accent-[#12738b]"
        onChange={(event) => onChange(kind, event.target.checked)} />
      {MOCK_CATALOG_KINDS[kind]}
    </label>)}
  </fieldset>;
}

export function MockCatalogCard({ kind, icon: Icon = FileText, number, title, detail, children, metadata, actions, darkMode, ...events }) {
  const featured = Boolean(kind);
  const background = kind === 'create'
    ? (darkMode ? 'border-[#1f565a] bg-[#102d31]' : 'border-[#b4ece6] bg-linear-to-r from-[#e6f8f6] to-[#f4fcfb]')
    : kind === 'free'
      ? (darkMode ? 'border-[#1f565a] bg-[#0e2629]' : 'border-[#bceee9] bg-linear-to-r from-[#effcfb] to-[#f8fefe]')
      : (darkMode ? 'border-zinc-800 bg-[#181c23] hover:border-[#3dc8c1]/60' : 'border-slate-200/80 bg-white hover:border-[#9be5de]');
  return <div {...events} className={`flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border px-4 transition-colors focus-visible:outline-2 focus-visible:outline-cyan-600 data-[mock-draggable=true]:cursor-grab data-[mock-draggable=true]:select-none data-[mock-dragging=true]:cursor-grabbing data-[mock-dragging=true]:opacity-60 data-[drop-target=true]:border-[#12738b] data-[drop-target=true]:ring-1 data-[drop-target=true]:ring-[#12738b] ${featured ? 'py-3.5' : 'py-3'} ${background}`}>
    <div className="flex min-w-0 items-center gap-3">
      {children}
      <span className={`grid shrink-0 place-items-center text-xs font-bold tabular-nums ${featured
        ? `size-10 rounded-xl border ${darkMode ? 'border-[#1f565a] bg-[#143337] text-[#3dc8c1]' : 'border-[#cef2ee] bg-white text-[#1ea7a1]'}`
        : `size-9 rounded-lg ${darkMode ? 'bg-[#202632] text-[#4ea5f5]' : 'bg-[#eef3f8] text-[#0b4a7b]'}`}`}>
        {number ?? <Icon aria-hidden="true" className={featured ? 'size-5' : 'size-4'} />}
      </span>
      <div className="min-w-0">
        <div className={`text-xs font-bold wrap-anywhere ${featured ? 'sm:text-sm' : 'sm:text-[13px]'} ${darkMode ? 'text-white' : 'text-[#0b4a7b]'}`}>{title}</div>
        {detail && <p className={`mt-0.5 text-[11px] ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>{detail}</p>}
        {metadata && <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">{metadata}</div>}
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
    {track && <span className="text-[11px] font-semibold text-[#1ea7a1]">{track}</span>}
    {timed && <span className="text-[11px] font-semibold text-[#1ea7a1]">Timed Mock Test</span>}
    {difficulty && <span className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${difficultyPills[difficulty] || 'bg-slate-100 text-slate-600'}`}>{difficulty}</span>}
  </>;
}

export function MockCatalogCreate({ darkMode, title = 'Create Your Own Mock Test', detail, range, label = 'Create', onCreate, lockedHref, checkingAccess }) {
  const action = 'inline-flex min-h-9 items-center gap-1 rounded-full bg-[#0b4a7b] px-4 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#08385f] focus-visible:outline-2 focus-visible:outline-cyan-600';
  return <MockCatalogCard kind="create" icon={Sliders} darkMode={darkMode} title={title} detail={detail}
    actions={<>
      {range && <span className={`text-[11px] font-medium ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>{range}</span>}
      {checkingAccess ? <span aria-hidden="true" className="loading-shimmer loading-shimmer--block h-9 w-18 rounded-full" /> :
      lockedHref ? <Link to={lockedHref} className={action}><LockKeyhole aria-hidden="true" className="size-3.5" />Unlock</Link> :
      <button type="button" onClick={onCreate} className={`${action} cursor-pointer`}>
        <Plus aria-hidden="true" className="size-3.5" />{label}
      </button>}
    </>} />;
}

export function MockCatalogPagination({ page, totalPages, onChange, darkMode }) {
  if (totalPages <= 1) return null;
  const arrow = 'flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:cursor-default disabled:opacity-40 dark:hover:bg-zinc-800';
  return <nav aria-label="Mock test pages" className="flex flex-wrap items-center justify-center gap-2 pt-2">
    <button type="button" className={arrow} onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft aria-hidden="true" className="size-4" /></button>
    {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => <button key={number} type="button"
      aria-current={page === number ? 'page' : undefined} onClick={() => onChange(number)}
      className={`size-8 cursor-pointer rounded-full text-xs font-bold transition-colors ${page === number
        ? darkMode ? 'border border-[#3dc8c1] bg-[#143337] text-[#3dc8c1]' : 'border border-[#bceee9] bg-[#e6f7f6] text-[#1ea7a1]'
        : darkMode ? 'text-zinc-400 hover:bg-zinc-800' : 'text-slate-600 hover:bg-slate-100'}`}>{number}</button>)}
    <button type="button" className={arrow} onClick={() => onChange(page + 1)} disabled={page === totalPages} aria-label="Next page"><ChevronRight aria-hidden="true" className="size-4" /></button>
  </nav>;
}
