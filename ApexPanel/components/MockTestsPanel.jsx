import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Eye, FileText, Gift, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { compareMockCatalogPosition, mergeMockCatalogOrder } from '../../backend/shared/mockCatalogOrder.js';
import { matchesMockCatalogKind, MOCK_CATALOG_KINDS } from '../../backend/shared/mockCatalogKinds.js';
import { MOCK_MODE_LABELS, MOCK_SKILLS } from '../../backend/shared/mockTestPlans.js';
import { QUESTION_TRACK_LABELS } from '../../backend/shared/practiceTasksMeta.js';
import { ListRowsSkeleton, LoadingNumber } from '../../frontend/src/components/common/LoadingSkeleton';
import {
  mockCatalogAction, mockCatalogInk, mockCatalogPanel, MockCatalogBadges, MockCatalogCard, MockCatalogCreate, MockCatalogHeading, MockCatalogKinds,
  MockCatalogPagination, MockCatalogQuestionCount, MockCatalogSearch, MockCatalogSurface, MockCatalogToolbar,
} from '../../PTEDashboard/mock-tests/MockCatalogUI';
import { ModuleTabsBar } from '../../PTEDashboard/mock-tests/MockTestSharedUI';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { apiRequest } from '../services/adminApiRequest';
import { ApexPanelPagePin } from './ApexPanelPagePin';
import DifficultyBadge, { DifficultySelect } from './DifficultyBadge';
import MockTestBuilder from './mock-tests/MockTestBuilder';
import { iconButton } from './mock-tests/mockTestControls';
import { useRowReorder } from './useRowReorder';

const modeTabs = Object.entries(MOCK_MODE_LABELS).map(([id, label]) => ({ id, label }));
const skillTabs = Object.values(MOCK_SKILLS);
const skillByLabel = Object.fromEntries(Object.entries(MOCK_SKILLS).map(([id, label]) => [label, id]));
const pageSize = 19;
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const publicationViews = { published: 'Published', drafts: 'Drafts' };
const sorts = {
  nameAsc: 'Name A–Z', nameDesc: 'Name Z–A', newest: 'Newest first', oldest: 'Oldest first',
  easy: 'Easiest first', hard: 'Hardest first', questionsAsc: 'Fewest questions', questionsDesc: 'Most questions',
  timeAsc: 'Shortest duration', timeDesc: 'Longest duration',
};
const defaultFilters = { search: '', difficulty: '', sort: 'catalog', prediction: true, preset: true, templates: false };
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

const scopeMatches = (mock, scope) => mock.track === scope.track && mock.mode === scope.mode &&
  (scope.mode === 'custom' || mock.skillSection === scope.skillSection);
const codes = (mocks) => mocks.map(({ blueprintCode }) => blueprintCode);

function publishedSummary(mock) {
  return {
    ...mock,
    title: mock.publishedTitle ?? mock.title,
    difficulty: mock.publishedDifficulty ?? mock.difficulty,
    questionCount: Number(mock.publishedQuestionCount ?? mock.questionCount),
    durationMinutes: Number(mock.publishedDurationMinutes ?? mock.durationMinutes),
    catalogKind: mock.publishedCatalogKind ?? mock.catalogKind,
  };
}

function CatalogSelect({ label, options, value, onChange }) {
  return <select aria-label={label} title={label} value={value} onChange={(event) => onChange(event.target.value)}
    className={mockCatalogAction}>
    {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>;
}

function MockTrackSelector({ track, onChange }) {
  const group = useId();
  return <fieldset className={`ml-auto inline-grid shrink-0 grid-cols-2 gap-1 rounded-xl border p-1 ${mockCatalogPanel}`}>
    <legend className="sr-only">Exam track</legend>
    {Object.entries(QUESTION_TRACK_LABELS).map(([value, label]) => <label key={value} className="relative cursor-pointer">
      <input type="radio" name={group} value={value} checked={track === value} onChange={() => onChange(value)} className="peer sr-only" />
      <span className={`grid min-h-11 place-items-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-theme-primary sm:px-4 sm:text-sm ${track === value
        ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
        : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>
        {label}
      </span>
    </label>)}
  </fieldset>;
}

function MockPublicationSelector({ status, onChange }) {
  return <div role="group" aria-label="Mock publication status" className={`grid w-full grid-cols-2 gap-1 rounded-xl border p-1 sm:w-fit ${mockCatalogPanel}`}>
    {Object.entries(publicationViews).map(([value, label]) => <button key={value} type="button"
      aria-pressed={status === value} onClick={() => onChange(value)}
      className={`min-h-11 min-w-28 cursor-pointer rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary ${status === value
        ? 'bg-theme-primary text-theme-on-primary shadow-2xs'
        : `${mockCatalogInk} hover:bg-theme-primary/10`}`}>
      {label}
    </button>)}
  </div>;
}

function MockCatalogList({
  scope, status, darkMode, drafts, legacy, pending, ordering, notice, error, onSelectMode, canAuthor, canPublish,
  onSelectSkill, onRefresh, onCreate, onEdit, onPreview, onDelete, onOrder, hasCustom,
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const listRef = useRef(null);
  const reorderHelp = useId();
  const managedMode = scope.mode !== 'custom';
  const canBuild = managedMode && canAuthor;
  const published = status === 'published';
  const showPresets = !managedMode || filters.templates;
  const ordered = useMemo(() => drafts.filter((mock) => scopeMatches(mock, scope)).sort(compareMockCatalogPosition), [drafts, scope]);
  const statusRows = ordered.filter(({ isPublished }) => isPublished === published);
  const studentNumberByCode = published ? new Map(codes(statusRows).map((code, index) => [code, index + 1])) : null;
  const scopePresets = legacy.filter((mock) => scopeMatches(mock, scope));
  const free = !published && canBuild && scope.mode === 'full' ? scopePresets.find((mock) => mock.isFree) : undefined;
  const templates = scopePresets.filter((mock) => mock !== free);
  const search = filters.search.trim().toLowerCase();
  const visibleRows = showPresets ? templates : published ? statusRows.map(publishedSummary) : statusRows;
  const matches = visibleRows.filter((mock) =>
    matchesMockCatalogKind(mock.catalogKind ?? 'preset', filters) &&
    (!filters.difficulty || mock.difficulty === filters.difficulty) &&
    (!search || mock.title.toLowerCase().includes(search) || mock.blueprintCode.toLowerCase().includes(search)));
  const filtered = matches.sort(sortBy[filters.sort]);
  const canReorder = canPublish && !showPresets && filters.sort === 'catalog' && filtered.length > 1;
  const rowsDraggable = canReorder && !pending && !ordering;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const orderLabel = showPresets ? 'Template order' : published ? 'Student order' : 'Draft order';
  const listTitle = showPresets ? 'Preset templates' : published ? 'Published mock tests' : 'Draft mock tests';
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const reorderRow = useRowReorder(filtered, (next) => onOrder(ordered, next), { listRef, enabled: rowsDraggable });

  function setFilter(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }));
    setPage(1);
  }

  const select = (label, options, name) => <CatalogSelect label={label} options={options} value={filters[name]}
    onChange={(value) => setFilter(name, value)} />;
  const modes = hasCustom ? [...modeTabs, { id: 'custom', label: 'Custom Mock Tests' }] : modeTabs;

  return <>
    <MockCatalogToolbar mode={scope.mode} modes={modes} onSelectMode={onSelectMode}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <MockCatalogKinds filters={filters} onChange={setFilter} />
        {!published && managedMode && templates.length > 0 && <button type="button"
          aria-pressed={filters.templates} className={`${mockCatalogAction} min-h-11 sm:min-h-9 ${filters.templates ? '!border-theme-primary bg-theme-primary/10' : ''}`}
          onClick={() => setFilter('templates', !filters.templates)}>Preset templates</button>}
        <MockCatalogSearch value={filters.search} onChange={(value) => setFilter('search', value)} />
        <DifficultySelect aria-label="Difficulty" title="Difficulty" className={mockCatalogAction} value={filters.difficulty}
          emptyLabel="All difficulties" onChange={(event) => setFilter('difficulty', event.target.value)} />
        {select('Sort by', { catalog: orderLabel, ...sorts }, 'sort')}
        <button type="button" className={mockCatalogAction} onClick={() => { setFilters(defaultFilters); setPage(1); }}>Reset</button>
      </div>
    </MockCatalogToolbar>

    {canBuild && <div className="space-y-3">
      {free && <MockCatalogCard kind="free" icon={Gift} title={free.title}
        metadata={<MockCatalogQuestionCount count={free.questionCount} />}
        actions={<>
          <MockCatalogBadges track={QUESTION_TRACK_LABELS[scope.track]} />
          <button type="button" className={mockCatalogAction} onClick={() => onCreate(free)}><Plus aria-hidden="true" className="size-3.5" />Use preset</button>
        </>} />}
      <MockCatalogCreate label="Add mock test"
        detail="Generate a question set or build your own one question at a time."
        onCreate={() => onCreate(filters.prediction && !filters.preset ? { catalogKind: 'prediction' } : undefined)} />
    </div>}
    {['sectional', 'timed_sectional'].includes(scope.mode) && <ModuleTabsBar darkMode={darkMode}
      tabs={skillTabs} activeTab={MOCK_SKILLS[scope.skillSection]} onSelect={(name) => onSelectSkill(skillByLabel[name])}
      showTimedInfo={scope.mode === 'timed_sectional'} />}

    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={`text-sm font-extrabold ${mockCatalogInk}`}>{listTitle}</h2>
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-zinc-400"><LoadingNumber loading={pending} value={filtered.length} className="w-5" /> tests</span>
        <button type="button" className={`${mockCatalogAction} min-h-11 min-w-11 px-2 sm:min-h-9 sm:px-3`} aria-label="Refresh mock tests"
          title="Refresh mock tests" disabled={pending || ordering} onClick={onRefresh}>
          <RefreshCw aria-hidden="true" className={`size-3.5 ${pending ? 'motion-safe:animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
    {(ordering || notice) && <p role="status" className={`text-xs ${mockCatalogInk}`}>{ordering ? `Saving ${orderLabel.toLowerCase()}…` : notice}</p>}
    {canReorder && <p id={reorderHelp} className="text-xs text-slate-500 dark:text-zinc-400">
      <span className="hidden pointer-fine:inline">Drag a mock card to change the {orderLabel.toLowerCase()}.</span>
      <span className="pointer-fine:hidden">Press and hold a mock card, then drag to change the {orderLabel.toLowerCase()}.</span>
      <span className="sr-only"> With the keyboard, use Alt+Up or Alt+Down on a card.</span>
    </p>}
    {canPublish && !showPresets && filters.sort !== 'catalog' && filtered.length > 1 && (
      <p className="text-xs text-slate-500 dark:text-zinc-400">Choose {orderLabel} to rearrange mocks.</p>
    )}

    {pending && !filtered.length ? <ListRowsSkeleton label="Loading mock tests" /> : (
      <div ref={listRef} role="list" aria-label={listTitle} className="space-y-2.5">
        {filtered.slice(start, start + pageSize).map((mock, index) => {
          const number = studentNumberByCode?.get(mock.blueprintCode);
          const hasDraftChanges = mock.isPublished && Number(mock.revision) !== Number(mock.publishedRevision);
          const position = start + index;
          return <MockCatalogCard key={mock.blueprintCode} role="listitem" data-mock-row={mock.blueprintCode}
            number={number} title={mock.title} kind={mock.isFree ? 'free' : undefined} icon={mock.isFree ? Gift : FileText}
            {...reorderRow(position)} aria-describedby={rowsDraggable ? reorderHelp : undefined}
            metadata={<>
              <MockCatalogQuestionCount count={mock.questionCount} />
              {MOCK_CATALOG_KINDS[mock.catalogKind ?? 'preset']}
              {mock.durationMinutes > 0 && <span>{mock.durationMinutes} min</span>}
              {mock.isManaged ? <span>
                {mock.isPublished ? 'Published' : 'Draft'}
                {hasDraftChanges && ' · Draft changes'}
              </span> : <span>Preset</span>}
            </>}
            actions={<>
              <MockCatalogBadges track={QUESTION_TRACK_LABELS[mock.track]} />
              <DifficultyBadge difficulty={mock.difficulty} />
              {mock.isManaged && <button type="button" className={iconButton}
                aria-label={hasDraftChanges ? `Preview draft changes for ${mock.title}` : `Preview ${mock.title}`}
                title={hasDraftChanges ? 'Preview draft changes' : 'Preview mock test'} onClick={() => onPreview(mock)}>
                <Eye aria-hidden="true" className="size-4" />
              </button>}
              {canBuild && <button type="button" className={mockCatalogAction}
                aria-label={`${mock.isManaged ? 'Edit' : 'Use preset'} ${mock.title}`}
                onClick={() => mock.isManaged ? onEdit(mock) : onCreate(mock)}>
                {mock.isManaged ? <Pencil aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-3.5" />}
                {mock.isManaged ? 'Edit' : 'Use preset'}
              </button>}
              {mock.isManaged && (canPublish || (canAuthor && !mock.isPublished)) &&
                <button type="button" className={`${mockCatalogAction} min-h-11 min-w-11 !border-rose-300 !text-rose-700 dark:!border-rose-900 dark:!text-rose-300`}
                  title="Delete mock test" aria-label={`Delete ${mock.title}`} onClick={() => onDelete(mock)}>
                  <Trash2 aria-hidden="true" className="size-4" /> Delete
                </button>}
            </>} />;
        })}
      </div>
    )}
    {!pending && !error && !filtered.length && <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-600 dark:border-zinc-700 dark:text-zinc-400">
      {filters.search || filters.difficulty || filters.preset !== filters.prediction ? 'No mock tests match these filters.'
        : showPresets ? 'No presets are available for this list.' : published ? 'No published mock tests yet.' : 'No draft mock tests yet.'}
    </p>}
    <MockCatalogPagination page={currentPage} totalPages={totalPages} onChange={setPage} />
  </>;
}

function TrackMockCatalog({ track, mode, skillSection, status, updateScope, darkMode, canAuthor, canPublish, canOpenQuestionBank }) {
  const scope = useMemo(() => ({ track, mode, skillSection }), [track, mode, skillSection]);
  const [revision, refresh] = useState(0);
  const [catalog, setCatalog] = useState({ items: [], drafts: [] });
  const [builder, setBuilder] = useState(null);
  const [listReset, setListReset] = useState(0);
  const [notice, setNotice] = useState('');
  const [orderError, setOrderError] = useState('');
  const [ordering, setOrdering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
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

  const legacy = useMemo(() => catalog.items.filter((test) => test.track === track)
    .map((test) => ({ ...test, catalogId: test.id })), [catalog.items, track]);

  async function deleteMock() {
    const { blueprintCode, revision, isPublished, publishedRevision, title } = deleteTarget;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiRequest(`/api/mock-tests/drafts/${encodeURIComponent(blueprintCode)}`, {
        method: 'DELETE', body: JSON.stringify({ revision: Number(revision), published: isPublished, publishedRevision: Number(publishedRevision) }),
      });
      setCatalog((previous) => ({ ...previous, drafts: previous.drafts.filter((mock) => mock.blueprintCode !== blueprintCode) }));
      setDeleteTarget(null);
      setNotice(`Deleted ${title}.`);
    } catch (error) {
      setDeleteError(error.message);
    } finally {
      setDeleting(false);
      refresh((value) => value + 1);
    }
  }

  function selectScope(name, value) {
    setBuilder(null);
    setNotice('');
    setOrderError('');
    updateScope({ [name]: value });
  }

  function selectPublication(value) {
    if (value === status) return;
    setNotice('');
    setOrderError('');
    updateScope({ mockStatus: value, ...(value === 'published' && mode === 'custom' && { mockType: 'full' }) });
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
      setNotice(status === 'published' ? 'Student order saved.' : 'Draft order saved.');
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
    const newDraft = action === 'save' && !builder?.code && test.revision === 1;
    const nextStatus = action === 'publish' ? 'published' : action === 'unpublish' || newDraft ? 'drafts' : status;
    setCatalog((previous) => {
      const existing = previous.drafts.find(({ blueprintCode }) => blueprintCode === test.blueprintCode);
      const row = { ...existing, ...summary, ...(action === 'publish' && {
        publishedTitle: summary.title, publishedDifficulty: summary.difficulty, publishedQuestionCount: summary.questionCount,
        publishedDurationMinutes: summary.durationMinutes, publishedCatalogKind: summary.catalogKind,
      }) };
      return { ...previous, drafts: existing ? previous.drafts.map((entry) => entry === existing ? row : entry) : [...previous.drafts, row] };
    });
    refresh((value) => value + 1);
    if (newDraft) setListReset((value) => value + 1);
    const skillChanged = mode !== 'full' && test.skillSection !== skillSection;
    if (nextStatus !== status || skillChanged) updateScope({
      ...(nextStatus !== status && { mockStatus: nextStatus }), ...(skillChanged && { mockSkill: test.skillSection }),
    });
    const verb = action === 'publish' ? 'Published' : action === 'unpublish' ? 'Unpublished' : 'Saved';
    setNotice(`${verb} ${test.title}.`);
  }

  return <>
    <MockCatalogSurface>
      <MockPublicationSelector status={status} onChange={selectPublication} />
      <MockCatalogList key={`${status}/${mode}/${track}/${skillSection}/${listReset}`} scope={scope} status={status} darkMode={darkMode} drafts={catalog.drafts}
        canAuthor={canAuthor} canPublish={canPublish}
        legacy={legacy} hasCustom={status === 'drafts' && (mode === 'custom' || legacy.some((mock) => mock.mode === 'custom'))}
        pending={pending} ordering={ordering} notice={notice} error={orderError || (!pending && catalog.error)}
        onRefresh={() => { setOrderError(''); refresh((value) => value + 1); }}
        onSelectMode={(value) => selectScope('mockType', value)}
        onSelectSkill={(value) => selectScope('mockSkill', value)} onOrder={reorderMocks}
        onDelete={(mock) => { setDeleteError(''); setDeleteTarget(mock); }}
        onCreate={(template) => { setNotice(''); setBuilder({ mode, scope, template }); }}
        onPreview={(summary) => { setNotice(''); setBuilder({ mode, scope, code: summary.blueprintCode, summary, preview: true }); }}
        onEdit={(summary) => { setNotice(''); setBuilder({ mode, scope, code: summary.blueprintCode, summary }); }} />
    </MockCatalogSurface>
    {builder && builder.mode === mode && <MockTestBuilder key={builder.code ?? builder.template?.blueprintCode ?? 'new'}
      mode={builder.mode} code={builder.code} initialScope={builder.scope} template={builder.template} summary={builder.summary}
      preview={builder.preview || !canAuthor} canPublish={canPublish} canOpenQuestionBank={canOpenQuestionBank}
      onClose={() => setBuilder(null)} onSaved={handleSaved} />}
    <ConfirmDeleteModal native open={Boolean(deleteTarget)} title="Delete mock test?"
      message="This removes the mock from the catalog. Students keep their saved attempts, scores, and recordings."
      itemLabel={deleteTarget?.title} confirmLabel="Delete mock test" darkMode={darkMode}
      busy={deleting} error={deleteError} onCancel={() => setDeleteTarget(null)} onConfirm={deleteMock} />
  </>;
}

export default function MockTestsPanel({ darkMode = false, canAuthor = true, canPublish = true, canOpenQuestionBank = true }) {
  const [params, setParams] = useSearchParams();
  const requestedMode = params.get('mockType');
  const requestedSkill = params.get('mockSkill');
  const requestedStatus = params.get('mockStatus');
  const status = Object.hasOwn(publicationViews, requestedStatus) ? requestedStatus : requestedMode === 'custom' ? 'drafts' : 'published';
  const mode = (status === 'drafts' && requestedMode === 'custom') || Object.hasOwn(MOCK_MODE_LABELS, requestedMode) ? requestedMode : 'full';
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
      <div className="flex min-w-0 items-center gap-2">
        <MockCatalogHeading />
        <ApexPanelPagePin />
      </div>
      <MockTrackSelector track={track} onChange={(value) => updateScope({ track: value, ...(mode === 'custom' && { mockType: 'full' }) })} />
    </header>
    <TrackMockCatalog key={track} track={track} mode={mode} skillSection={skillSection} status={status} updateScope={updateScope}
      darkMode={darkMode} canAuthor={canAuthor} canPublish={canPublish} canOpenQuestionBank={canOpenQuestionBank} />
  </section>;
}
