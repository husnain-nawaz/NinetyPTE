import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Eye, FileText, Gift, GripVertical, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { compareMockCatalogPosition, mergeMockCatalogOrder } from '../../backend/shared/mockCatalogOrder.js';
import { matchesMockCatalogKind, MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds.js';
import { getMockPresetPlans } from '../../backend/shared/mockPresetPlans.js';
import { MOCK_DIFFICULTY_LABELS, MOCK_MODE_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import {
  mockCatalogAction, MockCatalogBadges, MockCatalogCard, MockCatalogCreate, MockCatalogHeading, MockCatalogKinds,
  MockCatalogPagination, MockCatalogQuestionCount, MockCatalogSearch, MockCatalogSurface, MockCatalogToolbar,
} from '../../PTEDashboard/mock-tests/MockCatalogUI';
import { ModuleTabsBar } from '../../PTEDashboard/mock-tests/MockTestSharedUI';
import { getMockTestsDataset } from '../../PTEDashboard/mock-tests/mockTestsData';
import { apiRequest } from '../services/adminApiRequest';
import { useMockReorder } from './mock-tests/MockOrderControls';
import MockTestBuilder from './mock-tests/MockTestBuilder';

const modeTabs = Object.entries(MOCK_MODE_LABELS).map(([id, label]) => ({ id, label }));
const skillTabs = Object.values(MOCK_SKILLS);
const skillByLabel = Object.fromEntries(Object.entries(MOCK_SKILLS).map(([id, label]) => [label, id]));
const pageSize = 19;
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const tags = { created: 'All created mocks', drafts: 'Drafts', published: 'Published', presets: 'Preset templates' };
const sorts = {
  catalog: 'Student order', nameAsc: 'Name A–Z', nameDesc: 'Name Z–A', newest: 'Newest first', oldest: 'Oldest first',
  easy: 'Easiest first', hard: 'Hardest first', questionsAsc: 'Fewest questions', questionsDesc: 'Most questions',
  timeAsc: 'Shortest duration', timeDesc: 'Longest duration',
};
const defaultFilters = { search: '', status: 'created', difficulty: '', sort: 'catalog', prediction: true, preset: true };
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

const presetsByTrack = Object.fromEntries(Object.keys(QUESTION_TRACK_LABELS).map((track) => {
  const { freeFullTest: { id, title, questions, durationMinutes } } = getMockTestsDataset(track);
  return [track, [
    { blueprintCode: id, title, track, catalogId: 0, mode: 'full', skillSection: 'all', questionCount: questions, durationMinutes, isFree: true },
    ...getMockPresetPlans(track).map(({ plan: _plan, ...preset }, index) => ({ ...preset, catalogId: index + 1 })),
  ]];
}));

const scopeMatches = (mock, scope) => mock.track === scope.track && mock.mode === scope.mode &&
  (scope.mode === 'custom' || mock.skillSection === scope.skillSection);
const codes = (mocks) => mocks.map(({ blueprintCode }) => blueprintCode);

function CatalogSelect({ label, options, value, onChange, darkMode }) {
  return <select aria-label={label} title={label} value={value} onChange={(event) => onChange(event.target.value)}
    className={`${mockCatalogAction} cursor-pointer ${darkMode ? 'border-zinc-700 bg-[#14171c] text-zinc-200' : 'border-slate-200 bg-white text-[#0b4a7b]'}`}>
    {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>;
}

function MockTrackSelector({ track, onChange }) {
  const group = useId();
  return <fieldset className="ml-auto inline-grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-zinc-700 dark:bg-zinc-900">
    <legend className="sr-only">Exam track</legend>
    {Object.entries(QUESTION_TRACK_LABELS).map(([value, label]) => <label key={value} className="relative cursor-pointer">
      <input type="radio" name={group} value={value} checked={track === value} onChange={() => onChange(value)} className="peer sr-only" />
      <span className="grid min-h-11 place-items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-white/70 peer-checked:bg-[#12738b] peer-checked:text-white peer-checked:shadow-2xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan-600 sm:px-4 sm:text-sm dark:text-zinc-300 dark:hover:bg-zinc-800 dark:peer-checked:bg-[#12738b]">
        {label}
      </span>
    </label>)}
  </fieldset>;
}

function MockCatalogList({
  scope, darkMode, drafts, legacy, pending, ordering, notice, error, onSelectMode, canAuthor, canPublish,
  onSelectSkill, onRefresh, onCreate, onEdit, onPreview, onOrder, hasCustom,
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const listRef = useRef(null);
  const reorderHelp = useId();
  const managedMode = scope.mode !== 'custom';
  const canBuild = managedMode && canAuthor;
  const showPresets = !managedMode || filters.status === 'presets';
  const ordered = useMemo(() => drafts.filter((mock) => scopeMatches(mock, scope)).sort(compareMockCatalogPosition), [drafts, scope]);
  const numberByCode = new Map(codes(ordered).map((code, index) => [code, index + 1]));
  const studentNumberByCode = new Map(codes(ordered.filter(({ isPublished }) => isPublished)).map((code, index) => [code, index + 1]));
  const scopePresets = legacy.filter((mock) => scopeMatches(mock, scope));
  const free = scope.mode === 'full' ? scopePresets.find((mock) => mock.isFree) : undefined;
  const search = filters.search.trim().toLowerCase();
  const matches = (showPresets ? scopePresets.filter((mock) => mock !== free) : ordered).filter((mock) =>
    (showPresets || filters.status === 'created' || mock.isPublished === (filters.status === 'published')) &&
    matchesMockCatalogKind(mock.catalogKind ?? 'preset', filters) &&
    (!filters.difficulty || mock.difficulty === filters.difficulty) &&
    (!search || mock.title.toLowerCase().includes(search) || mock.blueprintCode.toLowerCase().includes(search)));
  const filtered = matches.sort(sortBy[filters.sort]);
  const canReorder = canPublish && !showPresets && filters.sort === 'catalog' && filtered.length > 1;
  const rowsDraggable = canReorder && !pending && !ordering;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const reorder = useMockReorder(filtered, (next) => {
    if (rowsDraggable) onOrder(ordered, next);
  }, { cardList: listRef, cardsEnabled: rowsDraggable });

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
        <MockCatalogKinds filters={filters} onChange={setFilter} darkMode={darkMode} />
        {managedMode && select('Mock status', tags, 'status')}
        <MockCatalogSearch value={filters.search} darkMode={darkMode} onChange={(value) => setFilter('search', value)} />
        {select('Difficulty', { '': 'All difficulties', ...MOCK_DIFFICULTY_LABELS }, 'difficulty')}
        {select('Sort by', sorts, 'sort')}
        <button type="button" className={`${mockCatalogAction} ${buttonTone}`} onClick={() => { setFilters(defaultFilters); setPage(1); }}>Reset</button>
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
        detail="Generate a question set or build your own one question at a time."
        onCreate={() => onCreate(filters.prediction && !filters.preset ? { catalogKind: 'prediction' } : undefined)} />
    </div>}
    {['sectional', 'timed_sectional'].includes(scope.mode) && <ModuleTabsBar darkMode={darkMode}
      tabs={skillTabs} activeTab={MOCK_SKILLS[scope.skillSection]} onSelect={(name) => onSelectSkill(skillByLabel[name])}
      showTimedInfo={scope.mode === 'timed_sectional'} />}

    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-extrabold text-[#0b4a7b] dark:text-white">Mock Tests</h2>
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-zinc-400"><LoadingNumber loading={pending} value={filtered.length} className="w-5" /> tests</span>
        <button type="button" className={`${mockCatalogAction} ${buttonTone} min-h-11 min-w-11 px-2 sm:min-h-9 sm:px-3`} aria-label="Refresh mock tests"
          title="Refresh mock tests" disabled={pending || ordering} onClick={onRefresh}>
          <RefreshCw aria-hidden="true" className={`size-3.5 ${pending ? 'motion-safe:animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
    {(ordering || notice) && <p role="status" className="text-xs text-cyan-800 dark:text-cyan-300">{ordering ? 'Saving student order…' : notice}</p>}
    {canReorder && <p id={reorderHelp} className="text-xs text-slate-500 dark:text-zinc-400">
      <span className="hidden pointer-fine:inline">Drag a mock card to change the student order.</span>
      <span className="pointer-fine:hidden">Press and hold a mock card, then drag to change the student order.</span>
      <span className="sr-only"> With the keyboard, use Alt+Up or Alt+Down on a card.</span>
    </p>}
    {canPublish && !showPresets && filters.sort !== 'catalog' && filtered.length > 1 && (
      <p className="text-xs text-slate-500 dark:text-zinc-400">Choose Student order to rearrange mocks.</p>
    )}

    {pending && !filtered.length ? <ListRowsSkeleton label="Loading mock tests" /> : (
      <div ref={listRef} role="list" aria-label="Mock tests" className="space-y-2.5">
        {filtered.slice(start, start + pageSize).map((mock, index) => {
          const number = numberByCode.get(mock.blueprintCode);
          const position = start + index;
          return <MockCatalogCard key={mock.blueprintCode} role="listitem" data-mock-row={mock.blueprintCode} darkMode={darkMode}
            number={number} title={mock.title} kind={mock.isFree ? 'free' : undefined} icon={mock.isFree ? Gift : FileText}
            {...(rowsDraggable ? { ...reorder.itemProps(position), ...reorder.cardProps(position), 'aria-describedby': reorderHelp } : {})}
            metadata={<>
              <MockCatalogQuestionCount count={mock.questionCount} />
              {MOCK_CATALOG_KINDS[mock.catalogKind ?? 'preset']}
              {mock.durationMinutes > 0 && <span>{mock.durationMinutes} min</span>}
              {mock.isManaged ? <span>
                {mock.isPublished ? `Published · Student #${studentNumberByCode.get(mock.blueprintCode)}` : 'Draft'}
                {mock.isPublished && Number(mock.revision) !== Number(mock.publishedRevision) && ' · Draft changes'}
              </span> : <span>Preset</span>}
            </>}
            actions={<>
              <MockCatalogBadges track={QUESTION_TRACK_LABELS[mock.track]} difficulty={MOCK_DIFFICULTY_LABELS[mock.difficulty]} timed={false} />
              {canReorder && <GripVertical aria-hidden="true" className="size-4 text-slate-500 dark:text-zinc-400" />}
              {mock.isManaged && <button type="button" className={`${mockCatalogAction} ${buttonTone} min-h-11 min-w-11 px-2 sm:min-h-9 sm:px-3`}
                aria-label={`Preview ${mock.title}`} title="Preview mock test"
                onClick={() => onPreview(mock.blueprintCode)}>
                <Eye aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Preview</span>
              </button>}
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

function TrackMockCatalog({ track, mode, skillSection, updateScope, darkMode, canAuthor, canPublish, canOpenQuestionBank }) {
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
    const query = new URLSearchParams({ track });
    Promise.allSettled([
      apiRequest(`/api/mock-tests/blueprints?${query}`, options), apiRequest(`/api/mock-tests/drafts?${query}`, options),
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
  }, [track, revision]);

  const legacy = useMemo(() => {
    const byCode = new Map(presetsByTrack[track].map((test) => [test.blueprintCode, test]));
    for (const test of catalog.items) {
      if (test.track !== track) continue;
      const preset = byCode.get(test.blueprintCode);
      byCode.set(test.blueprintCode, { ...preset, catalogId: test.id, ...test });
    }
    return [...byCode.values()];
  }, [catalog.items, track]);

  function selectScope(name, value) {
    setBuilder(null);
    setNotice('');
    setOrderError('');
    updateScope({ [name]: value });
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
    if (mode !== 'full' && test.skillSection !== skillSection) updateScope({ mockSkill: test.skillSection });
    const verb = action === 'publish' ? 'Published' : action === 'unpublish' ? 'Unpublished' : 'Saved';
    setNotice(`${verb} ${test.title}.`);
  }

  return <>
    <MockCatalogSurface darkMode={darkMode}>
      <MockCatalogList key={`${mode}/${track}/${skillSection}/${listReset}`} scope={scope} darkMode={darkMode} drafts={catalog.drafts}
        canAuthor={canAuthor} canPublish={canPublish}
        legacy={legacy} hasCustom={mode === 'custom' || legacy.some((mock) => mock.mode === 'custom')}
        pending={pending} ordering={ordering} notice={notice} error={orderError || (!pending && catalog.error)}
        onRefresh={() => { setOrderError(''); refresh((value) => value + 1); }}
        onSelectMode={(value) => selectScope('mockType', value)}
        onSelectSkill={(value) => selectScope('mockSkill', value)} onOrder={reorderMocks}
        onCreate={(template) => { setNotice(''); setBuilder({ mode, scope, template }); }}
        onPreview={(code) => { setNotice(''); setBuilder({ mode, scope, code, preview: true }); }}
        onEdit={(code) => { setNotice(''); setBuilder({ mode, scope, code }); }} />
    </MockCatalogSurface>
    {builder && builder.mode === mode && <MockTestBuilder key={builder.code ?? builder.template?.blueprintCode ?? 'new'}
      mode={builder.mode} code={builder.code} initialScope={builder.scope} template={builder.template}
      preview={builder.preview || !canAuthor} canPublish={canPublish} canOpenQuestionBank={canOpenQuestionBank}
      onClose={() => setBuilder(null)} onSaved={handleSaved} />}
  </>;
}

export default function MockTestsPanel({ darkMode = false, canAuthor = true, canPublish = true, canOpenQuestionBank = true }) {
  const [params, setParams] = useSearchParams();
  const requestedMode = params.get('mockType');
  const requestedSkill = params.get('mockSkill');
  const mode = requestedMode === 'custom' || Object.hasOwn(MOCK_MODE_LABELS, requestedMode) ? requestedMode : 'full';
  const track = params.get('track') === 'academic' ? 'academic' : 'core';
  const skillSection = mode === 'full' || mode === 'custom' ? 'all' :
    (Object.hasOwn(MOCK_SKILLS, requestedSkill) ? requestedSkill : 'reading');

  function updateScope(fields) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [name, value] of Object.entries(fields)) next.set(name, value);
      return next;
    });
  }

  return <section aria-label="Mock Tests" className="min-w-0 space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <MockCatalogHeading darkMode={darkMode} />
      <MockTrackSelector track={track} onChange={(value) => updateScope({ track: value, ...(mode === 'custom' && { mockType: 'full' }) })} />
    </header>
    <TrackMockCatalog key={track} track={track} mode={mode} skillSection={skillSection} updateScope={updateScope}
      darkMode={darkMode} canAuthor={canAuthor} canPublish={canPublish} canOpenQuestionBank={canOpenQuestionBank} />
  </section>;
}
