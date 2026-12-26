import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FileText, Gift, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { compareMockCatalogPosition, mergeMockCatalogOrder } from '../../backend/shared/mockCatalogOrder.js';
import { MOCK_DIFFICULTY_LABELS, MOCK_MODE_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import {
  mockCatalogAction, MockCatalogBadges, MockCatalogCard, MockCatalogCreate, MockCatalogHeading,
  MockCatalogPagination, MockCatalogQuestionCount, MockCatalogSearch, MockCatalogSurface, MockCatalogToolbar,
} from '../../PTEDashboard/mock-tests/MockCatalogUI';
import { ModuleTabsBar } from '../../PTEDashboard/mock-tests/MockTestSharedUI';
import { getMockTestsDataset } from '../../PTEDashboard/mock-tests/mockTestsData';
import { apiRequest } from '../services/adminApiRequest';
import { MockOrderControls, useMockReorder } from './mock-tests/MockOrderControls';
import MockTestBuilder from './mock-tests/MockTestBuilder';

const modeTabs = Object.entries(MOCK_MODE_LABELS).map(([id, label]) => ({ id, label }));
const skillTabs = Object.values(MOCK_SKILLS);
const skillByLabel = Object.fromEntries(Object.entries(MOCK_SKILLS).map(([id, label]) => [label, id]));
const difficultyKeys = Object.fromEntries(Object.entries(MOCK_DIFFICULTY_LABELS).map(([id, label]) => [label, id]));
const pageSize = 19;
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const tags = { created: 'All created mocks', drafts: 'Drafts', published: 'Published', presets: 'Presets' };
const sorts = {
  catalog: 'Student order', nameAsc: 'Name A–Z', nameDesc: 'Name Z–A', newest: 'Newest first', oldest: 'Oldest first',
  easy: 'Easiest first', hard: 'Hardest first', questionsAsc: 'Fewest questions', questionsDesc: 'Most questions',
  timeAsc: 'Shortest duration', timeDesc: 'Longest duration',
};
const defaultFilters = { search: '', status: 'created', difficulty: '', sort: 'catalog' };
const difficultyRank = { easy: 1, medium: 2, hard: 3 };
const byName = (left, right) => titleOrder.compare(left.title, right.title);
const byNumber = (field, direction) => (left, right) =>
  direction * (Number(left[field]) - Number(right[field])) || byName(left, right);
const byDifficulty = (direction) => (left, right) => {
  const a = difficultyRank[left.difficulty];
  const b = difficultyRank[right.difficulty];
  return (!a || !b ? Number(!a) - Number(!b) : direction * (a - b)) || byName(left, right);
};
const sortBy = {
  catalog: compareMockCatalogPosition,
  nameAsc: byName, nameDesc: (a, b) => byName(b, a), newest: byNumber('catalogId', -1), oldest: byNumber('catalogId', 1),
  easy: byDifficulty(1), hard: byDifficulty(-1), questionsAsc: byNumber('questionCount', 1), questionsDesc: byNumber('questionCount', -1),
  timeAsc: byNumber('durationMinutes', 1), timeDesc: byNumber('durationMinutes', -1),
};

const presets = Object.keys(QUESTION_TRACK_LABELS).flatMap((track) => {
  const { freeFullTest, fullTests, sectionalBySkill, timedBySkill } = getMockTestsDataset(track);
  return [freeFullTest, ...fullTests, ...Object.values(sectionalBySkill).flat(), ...Object.values(timedBySkill).flat()]
    .map(({ id, title, mode, skill, questions, durationMinutes, difficulty, isFree }, index) => ({
      blueprintCode: id, title, track, catalogId: index + 1, mode: mode === 'timed' ? 'timed_sectional' : mode,
      skillSection: skill?.toLowerCase() ?? 'all', questionCount: questions, durationMinutes, difficulty: difficultyKeys[difficulty], isFree,
    }));
});

const scopeMatches = (mock, scope) => mock.track === scope.track && mock.mode === scope.mode &&
  (scope.mode === 'custom' || mock.skillSection === scope.skillSection);
const codes = (mocks) => mocks.map(({ blueprintCode }) => blueprintCode);

function CatalogSelect({ label, options, value, onChange, darkMode }) {
  return <select aria-label={label} title={label} value={value} onChange={(event) => onChange(event.target.value)}
    className={`${mockCatalogAction} cursor-pointer ${darkMode ? 'border-zinc-700 bg-[#14171c] text-zinc-200' : 'border-slate-200 bg-white text-[#0b4a7b]'}`}>
    {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>;
}

function MockCatalogList({
  scope, darkMode, drafts, legacy, pending, ordering, notice, error, onSelectMode,
  onSelectTrack, onSelectSkill, onRefresh, onCreate, onEdit, onOrder, hasCustom,
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const canBuild = scope.mode !== 'custom';
  const showPresets = !canBuild || filters.status === 'presets';
  const ordered = useMemo(() => drafts.filter((mock) => scopeMatches(mock, scope)).sort(compareMockCatalogPosition), [drafts, scope]);
  const numberByCode = new Map(codes(ordered).map((code, index) => [code, index + 1]));
  const studentNumberByCode = new Map(codes(ordered.filter(({ isPublished }) => isPublished)).map((code, index) => [code, index + 1]));
  const scopePresets = legacy.filter((mock) => scopeMatches(mock, scope));
  const free = scope.mode === 'full' ? scopePresets.find((mock) => mock.isFree) : undefined;
  const search = filters.search.trim().toLowerCase();
  const matches = (showPresets ? scopePresets.filter((mock) => mock !== free) : ordered).filter((mock) =>
    (showPresets || filters.status === 'created' || mock.isPublished === (filters.status === 'published')) &&
    (!filters.difficulty || mock.difficulty === filters.difficulty) &&
    (!search || mock.title.toLowerCase().includes(search) || mock.blueprintCode.toLowerCase().includes(search)));
  const filtered = matches.sort(sortBy[filters.sort]);
  const canReorder = !showPresets && filters.sort === 'catalog' && filtered.length > 1;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const reorder = useMockReorder(filtered, (next) => {
    if (canReorder && !pending && !ordering) onOrder(ordered, next);
  });

  function setFilter(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }));
    setPage(1);
  }

  const select = (label, options, name) => <CatalogSelect label={label} options={options} value={filters[name]}
    darkMode={darkMode} onChange={(value) => setFilter(name, value)} />;
  const modes = hasCustom ? [...modeTabs, { id: 'custom', label: 'Custom Mock Tests' }] : modeTabs;
  const buttonTone = darkMode ? 'border-zinc-700 bg-[#14171c] text-zinc-200 hover:border-[#3dc8c1]' :
    'border-slate-200 bg-white text-[#0b4a7b] hover:border-[#0b4a7b]';

  return <>
    <MockCatalogToolbar mode={scope.mode} modes={modes} onSelectMode={onSelectMode} darkMode={darkMode}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <CatalogSelect label="Exam track" options={{ core: QUESTION_TRACK_LABELS.core, academic: QUESTION_TRACK_LABELS.academic }}
          value={scope.track} darkMode={darkMode} onChange={onSelectTrack} />
        {canBuild && select('Mock status', tags, 'status')}
        <MockCatalogSearch value={filters.search} darkMode={darkMode} onChange={(value) => setFilter('search', value)} />
        {select('Difficulty', { '': 'All difficulties', ...MOCK_DIFFICULTY_LABELS }, 'difficulty')}
        {select('Sort by', sorts, 'sort')}
        <button type="button" className={`${mockCatalogAction} ${buttonTone}`} onClick={() => { setFilters(defaultFilters); setPage(1); }}>Reset</button>
        <button type="button" className={`${mockCatalogAction} ${buttonTone} size-9 px-0`} aria-label="Refresh mock tests"
          title="Refresh mock tests" disabled={pending || ordering} onClick={onRefresh}>
          <RefreshCw aria-hidden="true" className={`size-3.5 ${pending ? 'motion-safe:animate-spin' : ''}`} />
        </button>
      </div>
    </MockCatalogToolbar>

    {canBuild && <div className="space-y-3">
      {free && <MockCatalogCard kind="free" icon={Gift} darkMode={darkMode} title={free.title}
        metadata={<MockCatalogQuestionCount count={free.questionCount} />}
        actions={<>
          <MockCatalogBadges track={QUESTION_TRACK_LABELS[scope.track]} />
          <button type="button" className={`${mockCatalogAction} ${buttonTone}`} onClick={() => onCreate(free)}><Plus aria-hidden="true" className="size-3.5" />Use preset</button>
        </>} />}
      <MockCatalogCreate darkMode={darkMode} label="Add mock test"
        detail="Generate a question set or build your own one question at a time." onCreate={() => onCreate()} />
    </div>}
    {['sectional', 'timed_sectional'].includes(scope.mode) && <ModuleTabsBar darkMode={darkMode}
      tabs={skillTabs} activeTab={MOCK_SKILLS[scope.skillSection]} onSelect={(name) => onSelectSkill(skillByLabel[name])}
      showTimedInfo={scope.mode === 'timed_sectional'} />}

    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-extrabold text-[#0b4a7b] dark:text-white">Mock Tests</h2>
      <span className="text-xs text-slate-500 dark:text-zinc-400">
        <LoadingNumber loading={pending} value={filtered.length} className="w-5" /> tests
      </span>
    </div>
    {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
    {(ordering || notice) && <p role="status" className="text-xs text-cyan-800 dark:text-cyan-300">{ordering ? 'Saving student order…' : notice}</p>}
    {!showPresets && ordered.length > 1 && (
      <p className="text-xs text-slate-500 dark:text-zinc-400">
        {filters.sort === 'catalog' ? 'Drag a mock or use its arrows to change the student order.' : 'Choose Student order to rearrange mocks.'}
      </p>
    )}

    {pending && !filtered.length ? <ListRowsSkeleton label="Loading mock tests" /> : (
      <div role="list" aria-label="Mock tests" className="space-y-2.5">
        {filtered.slice(start, start + pageSize).map((mock, index) => {
          const number = numberByCode.get(mock.blueprintCode);
          const position = start + index;
          const rowReorder = canReorder && !pending && !ordering;
          return <MockCatalogCard key={mock.blueprintCode} role="listitem" data-mock-row={mock.blueprintCode} darkMode={darkMode}
            number={number} title={mock.title} kind={mock.isFree ? 'free' : undefined} icon={mock.isFree ? Gift : FileText}
            {...(rowReorder ? reorder.itemProps(position) : {})}
            metadata={<>
              <MockCatalogQuestionCount count={mock.questionCount} />
              {mock.durationMinutes > 0 && <span>{mock.durationMinutes} min</span>}
              {mock.isManaged ? <span>
                {mock.isPublished ? `Published · Student #${studentNumberByCode.get(mock.blueprintCode)}` : 'Draft'}
                {mock.isPublished && Number(mock.revision) !== Number(mock.publishedRevision) && ' · Draft changes'}
              </span> : <span>Preset</span>}
            </>}
            actions={<>
              <MockCatalogBadges track={QUESTION_TRACK_LABELS[mock.track]} difficulty={MOCK_DIFFICULTY_LABELS[mock.difficulty]} timed={false} />
              {canReorder && <MockOrderControls compact index={position} length={filtered.length} reorder={reorder} label={mock.title} disabled={!rowReorder} />}
              {canBuild && <button type="button" className={`${mockCatalogAction} ${buttonTone}`}
                aria-label={`${mock.isManaged ? 'Edit' : 'Use preset'} ${mock.title}`}
                onClick={() => mock.isManaged ? onEdit(mock.blueprintCode) : onCreate(mock)}>
                {mock.isManaged ? <Pencil aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-3.5" />}
                {mock.isManaged ? 'Edit' : 'Use preset'}
              </button>}
            </>} />;
        })}
      </div>
    )}
    {!pending && !error && !filtered.length && <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-600 dark:border-zinc-700 dark:text-zinc-400">
      {filters.search || filters.difficulty ? 'No mock tests match these filters.' : showPresets ? 'No presets are available for this list.' : 'No mock tests in this list yet.'}
    </p>}
    <MockCatalogPagination page={currentPage} totalPages={totalPages} onChange={setPage} darkMode={darkMode} />
  </>;
}

function MockEditorDialog({ builder, onClose, onSaved }) {
  const dialogRef = useRef(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={dialogRef} aria-labelledby="mock-builder-heading"
    onCancel={(event) => {
      event.preventDefault();
      const closeButton = dialogRef.current.querySelector('button[aria-label="Close mock builder"]');
      if (!closeButton?.disabled) onClose();
    }}
    className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-4xl rounded-2xl bg-transparent p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] dark:text-zinc-100">
    <MockTestBuilder mode={builder.mode} code={builder.code} initialScope={builder.scope} template={builder.template}
      onClose={onClose} onSaved={onSaved} />
  </dialog>;
}

export default function MockTestsPanel({ darkMode = false }) {
  const [params, setParams] = useSearchParams();
  const requestedMode = params.get('mockType');
  const requestedSkill = params.get('mockSkill');
  const mode = requestedMode === 'custom' || Object.hasOwn(MOCK_MODE_LABELS, requestedMode) ? requestedMode : 'full';
  const track = params.get('track') === 'academic' ? 'academic' : 'core';
  const skillSection = mode === 'full' || mode === 'custom' ? 'all' :
    (Object.hasOwn(MOCK_SKILLS, requestedSkill) ? requestedSkill : 'reading');
  const scope = useMemo(() => ({ track, mode, skillSection }), [track, mode, skillSection]);
  const [revision, refresh] = useState(0);
  const [catalog, setCatalog] = useState({ items: [], drafts: [] });
  const [builder, setBuilder] = useState(null);
  const [listReset, setListReset] = useState(0);
  const [notice, setNotice] = useState('');
  const [orderError, setOrderError] = useState('');
  const [ordering, setOrdering] = useState(false);
  const orderRequest = useRef(false);
  const pending = catalog.revision !== revision;

  useEffect(() => {
    const request = new AbortController();
    const options = { signal: request.signal };
    Promise.allSettled([
      apiRequest('/api/mock-tests/blueprints', options), apiRequest('/api/mock-tests/drafts', options),
    ]).then(([items, drafts]) => {
      if (request.signal.aborted) return;
      setCatalog((previous) => ({
        items: items.status === 'fulfilled' ? items.value : previous.items,
        drafts: drafts.status === 'fulfilled' ? drafts.value : previous.drafts,
        revision,
        error: [
          items.status === 'rejected' && 'Could not refresh presets.',
          drafts.status === 'rejected' && 'Could not refresh created mocks.',
        ].filter(Boolean).join(' '),
      }));
    });
    return () => request.abort();
  }, [revision]);

  const legacy = useMemo(() => {
    const byCode = new Map(presets.map((test) => [test.blueprintCode, test]));
    for (const test of catalog.items) {
      const preset = byCode.get(test.blueprintCode);
      byCode.set(test.blueprintCode, { ...preset, catalogId: test.id, ...test });
    }
    return [...byCode.values()];
  }, [catalog.items]);

  function selectScope(name, value) {
    setBuilder(null);
    setNotice('');
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set(name, value);
      return next;
    });
  }

  async function reorderMocks(current, visibleOrder) {
    if (orderRequest.current) return;
    const previousCodes = codes(current);
    const nextCodes = mergeMockCatalogOrder(previousCodes, codes(visibleOrder));
    if (!nextCodes) return;
    orderRequest.current = true;
    setOrdering(true);
    setNotice('');
    setOrderError('');
    const positions = new Map(nextCodes.map((code, index) => [code, index + 1]));
    const original = new Map(current.map(({ blueprintCode, displayOrder }) => [blueprintCode, displayOrder]));
    function updatePositions(map) {
      setCatalog((previous) => ({
        ...previous,
        drafts: previous.drafts.map((mock) => map.has(mock.blueprintCode) ? { ...mock, displayOrder: map.get(mock.blueprintCode) } : mock),
      }));
    }
    updatePositions(positions);
    try {
      await apiRequest('/api/mock-tests/drafts/order', {
        method: 'PUT', body: JSON.stringify({ ...scope, previousCodes, codes: nextCodes }),
      });
      setNotice('Student order saved.');
    } catch (issue) {
      updatePositions(original);
      setOrderError(issue.message);
      refresh((value) => value + 1);
    } finally {
      orderRequest.current = false;
      setOrdering(false);
    }
  }

  function handleSaved(test, action) {
    const { questions: _questions, ...summary } = test;
    setCatalog((previous) => {
      const existing = previous.drafts.find(({ blueprintCode }) => blueprintCode === test.blueprintCode);
      const row = { ...existing, ...summary };
      return { ...previous, drafts: existing ? previous.drafts.map((entry) => entry === existing ? row : entry) : [...previous.drafts, row] };
    });
    refresh((value) => value + 1);
    if (action === 'save' && !builder?.code && test.revision === 1) setListReset((value) => value + 1);
    if (test.track !== track || test.skillSection !== skillSection) {
      setParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set('track', test.track);
        if (mode !== 'full') next.set('mockSkill', test.skillSection);
        return next;
      });
    }
    const verb = action === 'publish' ? 'Published' : action === 'unpublish' ? 'Unpublished' : 'Saved';
    setNotice(`${verb} ${test.title}.`);
  }

  return <section aria-label="Mock Tests" className="min-w-0 space-y-5">
    <MockCatalogHeading darkMode={darkMode} />
    <MockCatalogSurface darkMode={darkMode}>
      <MockCatalogList key={`${mode}/${track}/${skillSection}/${listReset}`} scope={scope} darkMode={darkMode} drafts={catalog.drafts}
        legacy={legacy} hasCustom={mode === 'custom' || legacy.some((mock) => mock.mode === 'custom')}
        pending={pending} ordering={ordering} notice={notice} error={orderError || (!pending && catalog.error)}
        onRefresh={() => { setOrderError(''); refresh((value) => value + 1); }}
        onSelectMode={(value) => selectScope('mockType', value)} onSelectTrack={(value) => selectScope('track', value)}
        onSelectSkill={(value) => selectScope('mockSkill', value)} onOrder={reorderMocks}
        onCreate={(template) => { setNotice(''); setBuilder({ mode, scope, template }); }}
        onEdit={(code) => { setNotice(''); setBuilder({ mode, scope, code }); }} />
    </MockCatalogSurface>
    {builder && builder.mode === mode && <MockEditorDialog key={builder.code ?? builder.template?.blueprintCode ?? 'new'}
      builder={builder} onClose={() => setBuilder(null)} onSaved={handleSaved} />}
  </section>;
}
