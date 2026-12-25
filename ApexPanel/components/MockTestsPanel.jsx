import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { TableRowsSkeleton } from '../../frontend/src/components/common/LoadingSkeleton';
import { getMockTestsDataset } from '../../PTEDashboard/mock-tests/mockTestsData';
import { apiRequest } from '../services/adminApiRequest';
import { TablePagination, TableViewport } from './PaginatedTable';

const modes = { full: 'Full', sectional: 'Sectional', timed_sectional: 'Timed sectional', custom: 'Custom' };
const skills = { all: 'All sections', speaking: 'Speaking', writing: 'Writing', reading: 'Reading', listening: 'Listening' };
const sortOrders = { catalog: 'Catalog order', nameAsc: 'Name A–Z', nameDesc: 'Name Z–A' };
const defaultFilters = { search: '', track: '', mode: '', skillSection: '', sort: 'catalog' };
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const presetTests = Object.keys(QUESTION_TRACK_LABELS).flatMap((track) => {
  const { freeFullTest, fullTests, sectionalBySkill, timedBySkill } = getMockTestsDataset(track);
  return [freeFullTest, ...fullTests, ...Object.values(sectionalBySkill).flat(), ...Object.values(timedBySkill).flat()]
    .map(({ id, title, mode, skill, questions, durationMinutes }) => ({
      blueprintCode: id, title, track, mode: mode === 'timed' ? 'timed_sectional' : mode,
      skillSection: skill?.toLowerCase() ?? 'all', questionCount: questions, durationMinutes,
    }));
});

const field = 'h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
const iconButton = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-cyan-500 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300';
const cell = 'px-3 py-3';

function SelectFilter({ label, options, placeholder, value, onChange }) {
  return (
    <label className="min-w-0 space-y-1 text-xs font-semibold">
      <span className="block">{label}</span>
      <select className={field} value={value} onChange={(event) => onChange(event.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

export default function MockTestsPanel() {
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState({ items: [] });
  const pending = catalog.revision !== revision;
  const error = pending ? '' : catalog.error;

  useEffect(() => {
    const request = new AbortController();
    apiRequest('/api/mock-tests/blueprints', { signal: request.signal }).then((items) => {
      if (!request.signal.aborted) setCatalog({ items, revision });
    }, () => {
      if (!request.signal.aborted) setCatalog((previous) => ({ ...previous, revision, error: 'Could not refresh saved mock tests.' }));
    });
    return () => request.abort();
  }, [revision]);

  const allTests = useMemo(() => {
    const byCode = new Map(presetTests.map((test) => [test.blueprintCode, test]));
    for (const test of catalog.items) byCode.set(test.blueprintCode, test);
    return [...byCode.values()];
  }, [catalog.items]);

  const filtered = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    const matches = allTests.filter((test) =>
      (!filters.track || test.track === filters.track) &&
      (!filters.mode || test.mode === filters.mode) &&
      (!filters.skillSection || test.skillSection === filters.skillSection) &&
      (!search || test.title.toLowerCase().includes(search) || test.blueprintCode.toLowerCase().includes(search)));
    const sign = filters.sort === 'nameDesc' ? -1 : 1;
    return filters.sort === 'catalog' ? matches : matches.sort((a, b) => sign * titleOrder.compare(a.title, b.title));
  }, [allTests, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);
  const data = { items, total: filtered.length, totalPages, page: currentPage, pageSize };
  const waitingForRows = pending && !items.length;

  function updateFilter(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  }

  function clearFilters() {
    setFilters(defaultFilters);
    setPage(1);
  }

  return (
    <section aria-labelledby="mock-tests-heading" className="space-y-4">
      <header className="grid grid-cols-2 items-center gap-2">
        <h1 id="mock-tests-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Mock Tests</h1>
        <p role="status" className="text-right text-xs text-rose-700 dark:text-rose-300">{error}</p>
      </header>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div role="group" aria-label="Mock test filters" className="grid grid-cols-2 items-end gap-2 border-b border-slate-200 p-3 sm:grid-cols-4 sm:p-4 xl:grid-cols-[minmax(12rem,2fr)_repeat(4,minmax(0,1fr))_auto] dark:border-zinc-800">
          <label className="col-span-2 min-w-0 space-y-1 text-xs font-semibold sm:col-span-4 xl:col-span-1">
            <span className="block">Search mock tests</span>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-4 text-slate-500" />
              <input type="search" className={`${field} pl-9`} placeholder="Name or test code" value={filters.search}
                onChange={(event) => updateFilter('search', event.target.value)} />
            </span>
          </label>
          <SelectFilter label="Exam track" options={QUESTION_TRACK_LABELS} placeholder="All tracks" value={filters.track}
            onChange={(value) => updateFilter('track', value)} />
          <SelectFilter label="Test type" options={modes} placeholder="All types" value={filters.mode}
            onChange={(value) => updateFilter('mode', value)} />
          <SelectFilter label="Skill" options={skills} placeholder="All skills" value={filters.skillSection}
            onChange={(value) => updateFilter('skillSection', value)} />
          <SelectFilter label="Sort by" options={sortOrders} value={filters.sort}
            onChange={(value) => updateFilter('sort', value)} />
          <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-4 xl:col-span-1">
            <button type="button" aria-label="Clear filters" title="Clear filters" className={iconButton} onClick={clearFilters}>
              <X aria-hidden="true" className="size-4" />
            </button>
            <button type="button" aria-label="Refresh mock tests" title={error || 'Refresh mock tests'} className={iconButton}
              disabled={pending} onClick={() => setRevision((current) => current + 1)}>
              <RefreshCw aria-hidden="true" className={`size-4 ${pending ? 'motion-safe:animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        <TableViewport label="Mock test catalog" loading={waitingForRows}>
          <table className="w-full min-w-[42rem] table-fixed text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs dark:bg-zinc-800">
              <tr>
                <th scope="col" className={cell}>Mock test</th>
                <th scope="col" className={`w-28 ${cell}`}>Track</th>
                <th scope="col" className={`w-32 ${cell}`}>Type</th>
                <th scope="col" className={`w-26 ${cell}`}>Skill</th>
                <th scope="col" className={`w-22 text-right ${cell}`}>Questions</th>
                <th scope="col" className={`w-22 text-right ${cell}`}>Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {waitingForRows ? (
                <TableRowsSkeleton cells={['w-3/4', 'w-16', 'w-16', 'w-14', 'ml-auto w-8', 'ml-auto w-12']} cellClassName="h-14 px-3" />
              ) : items.map((test) => (
                <tr key={test.blueprintCode} className="transition-colors hover:bg-slate-50 motion-reduce:transition-none dark:hover:bg-zinc-800/60">
                  <th scope="row" className={`break-words font-semibold ${cell}`}>
                    {test.title}
                    <span className="block text-xs font-normal text-slate-500 dark:text-zinc-400">{test.blueprintCode}</span>
                  </th>
                  <td className={cell}>{QUESTION_TRACK_LABELS[test.track]}</td>
                  <td className={cell}>{modes[test.mode]}</td>
                  <td className={cell}>{skills[test.skillSection]}</td>
                  <td className={`text-right tabular-nums ${cell}`}>{test.questionCount}</td>
                  <td className={`whitespace-nowrap text-right tabular-nums ${cell}`}>{test.durationMinutes} min</td>
                </tr>
              ))}
              {!waitingForRows && !items.length && <tr><td colSpan={6} className="py-12 text-center text-slate-600 dark:text-zinc-400">No mock tests match these filters.</td></tr>}
            </tbody>
          </table>
        </TableViewport>
        <TablePagination label="Mock test pages" itemName="mock test" data={waitingForRows ? null : data} page={currentPage} pageSize={pageSize}
          loading={waitingForRows} hideSinglePage onPageChange={setPage} onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }} />
      </div>
    </section>
  );
}
