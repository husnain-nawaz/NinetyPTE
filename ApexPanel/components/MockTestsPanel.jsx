import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardList, Layers, ListOrdered, Plus, RefreshCw, Search, Timer, X } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { MOCK_MODE_LABELS, MOCK_DIFFICULTY_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import { LoadingNumber, TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { getMockTestsDataset } from '../../PTEDashboard/mock-tests/mockTestsData';
import { apiRequest } from '../services/adminApiRequest';
import MockTestBuilder from './mock-tests/MockTestBuilder';
import MockCatalogOrder from './mock-tests/MockCatalogOrder';
import { actionButton, field, iconButton, panel, primaryButton, SelectFilter } from './mock-tests/mockTestControls';
import { TablePagination, TableViewport } from './PaginatedTable';

const categories = [
  { mode: 'full', title: 'Full Mock Test', Icon: ClipboardList, tone: 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200' },
  { mode: 'sectional', title: 'Sectional Mock Test', Icon: Layers, tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200' },
  { mode: 'timed_sectional', title: 'Timed Sectional Mock Test', Icon: Timer, tone: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200' },
];
const skills = { all: 'All sections', ...MOCK_SKILLS };
const sortOrders = { catalog: 'Catalog order', nameAsc: 'Name A–Z', nameDesc: 'Name Z–A' };
const defaultFilters = { search: '', track: '', skillSection: '', sort: 'catalog', status: '' };
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const presetTests = Object.keys(QUESTION_TRACK_LABELS).flatMap((track) => {
  const { freeFullTest, fullTests, sectionalBySkill, timedBySkill } = getMockTestsDataset(track);
  return [freeFullTest, ...fullTests, ...Object.values(sectionalBySkill).flat(), ...Object.values(timedBySkill).flat()]
    .map(({ id, title, mode, skill, questions, durationMinutes }) => ({
      blueprintCode: id, title, track, mode: mode === 'timed' ? 'timed_sectional' : mode,
      skillSection: skill?.toLowerCase() ?? 'all', questionCount: questions, durationMinutes,
    }));
});

const cell = 'px-2 py-3 sm:px-3';
const firstCell = 'py-3 pl-4 pr-2 sm:pl-5 sm:pr-3';
const lastCell = 'py-3 pl-2 pr-4 sm:pl-3 sm:pr-5';
const desktopCell = 'hidden sm:table-cell';
const smallText = 'text-xs text-slate-600 dark:text-zinc-400';
const trackStyles = {
  academic: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200',
  core: 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-200',
};

function MockTestList({ mode, title, tests, pending, error, notice, onRefresh, onCreate, onEdit, onArrange }) {
  const headingId = 'mock-test-category-heading';
  const showSkill = mode !== 'full';
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const matches = tests.filter((test) =>
      (!filters.track || test.track === filters.track) &&
      (!filters.skillSection || test.skillSection === filters.skillSection) &&
      (!filters.status || filters.status === (test.isManaged ? test.isPublished ? 'published' : 'drafts' : 'catalog')) &&
      (!search || test.title.toLowerCase().includes(search) || test.blueprintCode.toLowerCase().includes(search)));
    const sign = filters.sort === 'nameDesc' ? -1 : 1;
    return filters.sort === 'catalog' ? matches : matches.sort((a, b) => sign * titleOrder.compare(a.title, b.title));
  }, [tests, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);
  const data = { items, total: filtered.length, totalPages, page: currentPage, pageSize };
  const waitingForRows = pending && !items.length;
  const skeletonCells = ['w-3/4', 'w-20', ...(showSkill ? ['w-16'] : []), 'ml-auto w-8', 'ml-auto w-10'];
  const skeletonColumns = ['', desktopCell, ...(showSkill ? [desktopCell] : [])];

  function updateFilter(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  }

  function clearFilters() {
    setFilters(defaultFilters);
    setPage(1);
  }

  return (
    <section aria-labelledby={headingId} className={panel}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-4 sm:px-5">
        <h2 id={headingId} className="text-lg font-bold tracking-tight">{title}</h2>
        {onCreate && <div className="flex flex-wrap gap-2">
          <button type="button" className={actionButton} onClick={onArrange} disabled={!tests.some((test) => test.isPublished)}>
            <ListOrdered aria-hidden="true" className="size-4" /> Student order
          </button>
          <button type="button" className={primaryButton} onClick={onCreate}><Plus aria-hidden="true" className="size-4" /> New mock</button>
        </div>}
        {error && <p role="status" className="w-full text-xs text-rose-700 dark:text-rose-300">{error}</p>}
        {notice && <p role="status" className="w-full text-xs text-emerald-700 dark:text-emerald-300">{notice}</p>}
      </header>
      <div role="group" aria-label="Mock test filters" className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-zinc-800">
        <div className="flex min-w-0 grow basis-56 items-end gap-2">
          <label className="min-w-0 flex-1 space-y-1 text-xs font-semibold">
            <span className="block">Search mock tests</span>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-4 text-slate-500" />
              <input type="search" className={`${field} pl-9 pr-2 sm:pr-3`} placeholder="Name or test code" value={filters.search}
                onChange={(event) => updateFilter('search', event.target.value)} />
            </span>
          </label>
          <button type="button" aria-label="Clear filters" title="Clear filters" className={iconButton} onClick={clearFilters}>
            <X aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label="Refresh mock tests" title={error || 'Refresh mock tests'} className={iconButton}
            disabled={pending} onClick={onRefresh}>
            <RefreshCw aria-hidden="true" className={`size-4 ${pending ? 'motion-safe:animate-spin' : ''}`} />
          </button>
        </div>
        <div className={`grid min-w-0 grow basis-64 gap-2 ${showSkill || onEdit ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <SelectFilter label="Exam track" options={QUESTION_TRACK_LABELS} placeholder="All tracks" value={filters.track}
            onChange={(value) => updateFilter('track', value)} />
          {showSkill && <SelectFilter label="Skill" options={skills} placeholder="All skills" value={filters.skillSection}
            onChange={(value) => updateFilter('skillSection', value)} />}
          {onEdit && <SelectFilter label="Status" options={{ drafts: 'Drafts', published: 'Published', catalog: 'Presets' }} placeholder="All statuses"
            value={filters.status} onChange={(value) => updateFilter('status', value)} />}
          <SelectFilter label="Sort by" options={sortOrders} value={filters.sort}
            onChange={(value) => updateFilter('sort', value)} />
        </div>
      </div>
      <TableViewport key={currentPage} label={`${title} catalog`} loading={waitingForRows} className="isolate">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-700 shadow-[0_1px_0_var(--color-slate-200)] dark:bg-zinc-800 dark:text-zinc-200 dark:shadow-[0_1px_0_var(--color-zinc-700)]">
            <tr>
              <th scope="col" className={firstCell}>Mock test</th>
              <th scope="col" className={`w-32 ${desktopCell} ${cell}`}>Track</th>
              {showSkill && <th scope="col" className={`w-24 ${desktopCell} ${cell}`}>Skill</th>}
              <th scope="col" className={`w-20 text-right sm:w-24 ${cell}`}>Questions</th>
              <th scope="col" className={`w-18 text-right sm:w-28 ${lastCell}`}>Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
            {waitingForRows ? (
              <TableRowsSkeleton cells={skeletonCells} columnClassNames={skeletonColumns} cellClassName="h-16 px-2 sm:px-3" />
            ) : items.map((test) => (
              <tr key={test.blueprintCode} className="transition-colors hover:bg-slate-50 motion-reduce:transition-none dark:hover:bg-zinc-800/60">
                <th scope="row" className={`font-semibold [overflow-wrap:anywhere] ${firstCell}`}>
                  {test.isManaged && onEdit ? (
                    <button type="button" onClick={() => onEdit(test.blueprintCode)} aria-label={`Edit mock ${test.title}`}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-left text-cyan-800 hover:underline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-cyan-300">
                      {test.isPublished && <span className="mr-2 rounded-md bg-cyan-500/10 px-2 py-1 text-xs tabular-nums">{test.displayOrder}</span>}{test.title}
                    </button>
                  ) : test.title}
                  <span className={`mt-0.5 block font-normal ${smallText}`}>
                    {test.isManaged ? `${test.isPublished ? 'Published' : 'Draft'} · ${MOCK_DIFFICULTY_LABELS[test.difficulty]}` : test.blueprintCode}
                    {test.isPublished && Number(test.revision) !== Number(test.publishedRevision) && ' · Draft changes'}
                  </span>
                  <span className={`mt-1 block font-normal sm:hidden ${smallText}`}>
                    {QUESTION_TRACK_LABELS[test.track]}{showSkill && ` · ${skills[test.skillSection]}`}
                  </span>
                </th>
                <td className={`${desktopCell} ${cell}`}>
                  <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${trackStyles[test.track]}`}>{QUESTION_TRACK_LABELS[test.track]}</span>
                </td>
                {showSkill && <td className={`${desktopCell} ${cell}`}>{skills[test.skillSection]}</td>}
                <td className={`text-right tabular-nums ${cell}`}>{test.questionCount}</td>
                <td className={`text-right whitespace-nowrap tabular-nums ${lastCell}`}>{test.durationMinutes} min</td>
              </tr>
            ))}
            {!waitingForRows && !items.length && <tr><td colSpan={skeletonCells.length} className="py-12 text-center text-slate-600 dark:text-zinc-400">No mock tests match these filters.</td></tr>}
          </tbody>
        </table>
      </TableViewport>
      <TablePagination label="Mock test pages" itemName="mock test" data={waitingForRows ? null : data} page={currentPage} pageSize={pageSize}
        loading={waitingForRows} hideSinglePage onPageChange={setPage} onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }} />
    </section>
  );
}

export default function MockTestsPanel() {
  const [params] = useSearchParams();
  const requestedMode = params.get('mockType');
  const category = categories.find(({ mode }) => mode === requestedMode) ?? categories[0];
  const mode = requestedMode === 'custom' ? 'custom' : category.mode;
  const title = mode === 'custom' ? 'Custom Mock Tests' : category.title;
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState({ items: [], drafts: [] });
  const [builder, setBuilder] = useState(null);
  const [notice, setNotice] = useState('');
  const canBuild = Object.hasOwn(MOCK_MODE_LABELS, mode);
  const pending = catalog.revision !== revision;
  const error = pending ? '' : catalog.error;

  useEffect(() => {
    const request = new AbortController();
    const options = { signal: request.signal };
    Promise.allSettled([
      apiRequest('/api/mock-tests/blueprints', options),
      apiRequest('/api/mock-tests/drafts', options),
    ]).then(([items, drafts]) => {
      if (request.signal.aborted) return;
      setCatalog((previous) => ({
        items: items.status === 'fulfilled' ? items.value : previous.items,
        drafts: drafts.status === 'fulfilled' ? drafts.value : previous.drafts,
        revision,
        error: [
          items.status === 'rejected' && 'Could not refresh the mock test catalog.',
          drafts.status === 'rejected' && 'Could not refresh mock drafts.',
        ].filter(Boolean).join(' '),
      }));
    });
    return () => request.abort();
  }, [revision]);

  const byMode = useMemo(() => {
    const byCode = new Map(presetTests.map((test) => [test.blueprintCode, test]));
    for (const test of catalog.items) byCode.set(test.blueprintCode, test);
    const groups = Object.create(null);
    const sorted = [...catalog.drafts].sort((a, b) => Number(b.isPublished) - Number(a.isPublished) || a.displayOrder - b.displayOrder);
    for (const test of sorted) (groups[test.mode] ??= []).push(test);
    for (const test of byCode.values()) (groups[test.mode] ??= []).push(test);
    return groups;
  }, [catalog.items, catalog.drafts]);

  function openBuilder(code) {
    setNotice('');
    setBuilder({ mode, code });
  }

  function handleSaved(test, action) {
    const { questions: _questions, ...summary } = test;
    setCatalog((previous) => ({
      ...previous,
      drafts: [{
        ...previous.drafts.find(({ blueprintCode }) => blueprintCode === test.blueprintCode),
        ...summary,
        ...(action === 'publish' && {
          publishedTitle: test.title, publishedDifficulty: test.difficulty, publishedQuestionCount: test.questionCount,
        }),
      }, ...previous.drafts.filter(({ blueprintCode }) => blueprintCode !== test.blueprintCode)],
    }));
    setRevision((current) => current + 1);
    const verb = action === 'publish' ? 'Published' : action === 'unpublish' ? 'Unpublished' : 'Saved';
    setNotice(`${verb} ${test.title}.`);
  }

  function categoryUrl(nextMode) {
    const next = new URLSearchParams(params);
    next.set('mockType', nextMode);
    return `?${next}`;
  }

  return (
    <section aria-labelledby="mock-tests-heading" className="space-y-4">
      <header className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h1 id="mock-tests-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Mock Tests</h1>
        {(byMode.custom?.length > 0 || mode === 'custom') && (
          <Link to={categoryUrl('custom')} aria-current={mode === 'custom' ? 'page' : undefined}
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-theme-primary hover:bg-theme-accent-soft focus-visible:outline-2 focus-visible:outline-cyan-600 dark:text-theme-dark-accent">
            Custom Mock Tests
          </Link>
        )}
      </header>
      <nav aria-label="Mock test types" className="grid gap-2 md:grid-cols-3 md:gap-3">
        {categories.map(({ mode: type, title: label, Icon, tone }) => (
          <Link key={type} to={categoryUrl(type)} aria-current={mode === type ? 'page' : undefined}
            className="flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xs transition-colors hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-[current=page]:border-cyan-600 aria-[current=page]:bg-cyan-50/70 motion-reduce:transition-none sm:min-h-20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-cyan-500 dark:aria-[current=page]:border-cyan-500 dark:aria-[current=page]:bg-cyan-950/40">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug font-bold">{label}</span>
            <span className="inline-flex min-w-9 shrink-0 justify-center rounded-full bg-slate-100 px-1.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
              <LoadingNumber loading={pending} value={byMode[type]?.length ?? 0} className="w-5" />
            </span>
          </Link>
        ))}
      </nav>
      {canBuild && builder?.mode === mode && (builder.order ? (
        <MockCatalogOrder mode={mode} tests={byMode[mode] ?? []} onClose={() => setBuilder(null)}
          onSaved={(ordered) => {
            const positions = new Map(ordered.map(({ blueprintCode }, index) => [blueprintCode, index + 1]));
            setCatalog((current) => ({
              ...current,
              drafts: current.drafts.map((test) => positions.has(test.blueprintCode) ? { ...test, displayOrder: positions.get(test.blueprintCode) } : test),
            }));
            setNotice('Student catalog order saved.');
            setRevision((current) => current + 1);
          }} />
      ) : (
        <MockTestBuilder key={builder.code ?? 'new'} mode={mode} code={builder.code} onClose={() => setBuilder(null)} onSaved={handleSaved} />
      ))}
      <MockTestList key={mode} mode={mode} title={title} tests={byMode[mode] ?? []} pending={pending} error={error}
        notice={canBuild ? notice : ''} onCreate={canBuild ? () => openBuilder(null) : undefined} onEdit={canBuild ? openBuilder : undefined}
        onArrange={canBuild ? () => setBuilder({ mode, order: true }) : undefined}
        onRefresh={() => setRevision((current) => current + 1)} />
    </section>
  );
}
