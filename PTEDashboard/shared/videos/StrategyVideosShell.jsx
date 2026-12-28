import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowDownUp, ArrowLeft, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import FilterDropdown from '../../../frontend/src/components/common/FilterDropdown';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { DashboardVideoEmpty, DashboardVideoPlayer, DashboardVideoSkeleton, DashboardVideoTile, useDashboardContent } from './DashboardVideos';

const PAGE_SIZE = 12;
const titleOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function comparePublishedDates(left, right, direction) {
  const leftDate = Date.parse(left.publishedAt);
  const rightDate = Date.parse(right.publishedAt);
  const leftValid = Number.isFinite(leftDate);
  const rightValid = Number.isFinite(rightDate);
  return leftValid && rightValid ? (leftDate - rightDate) * direction : Number(rightValid) - Number(leftValid);
}

const videoOrders = {
  guide: { label: 'Guide order' },
  newest: { label: 'Newest first', compare: (left, right) => comparePublishedDates(left, right, -1) },
  oldest: { label: 'Oldest first', compare: (left, right) => comparePublishedDates(left, right, 1) },
  title: { label: 'Title A–Z', compare: (left, right) => titleOrder.compare(left.title, right.title) },
};
const sortOptions = Object.entries(videoOrders).map(([key, { label }]) => [key, label]);

export default function StrategyVideosShell({ track }) {
  const { page } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const { data, pending, error, refresh } = useDashboardContent(track);
  const videos = data?.videos || [];
  const requestedOrder = new URLSearchParams(location.search).get('sort');
  const sort = Object.hasOwn(videoOrders, requestedOrder) ? requestedOrder : 'guide';
  const term = query.trim().toLowerCase();
  const categories = [...new Set(videos.map((video) => video.category).filter(Boolean))].sort();
  const activeCategory = categories.includes(category) ? category : '';
  const filtering = Boolean(term || activeCategory);
  const filtered = videos.filter((video) => (!activeCategory || video.category === activeCategory) &&
    (!term || `${video.title} ${video.category ?? ''} ${video.description ?? ''}`.toLowerCase().includes(term)));
  const compare = videoOrders[sort].compare;
  if (compare) filtered.sort(compare);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = filtering ? 1 : Math.min(Math.max(1, Number.parseInt(page, 10) || 1), totalPages);
  const visible = filtering ? filtered : filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selected = videos.find(({ id }) => id === selectedId);
  const isCore = track === 'core';
  const basePath = isCore ? '/v1/core/youtube-videos' : '/v1/youtube-videos';
  const pageButton = 'inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:border-theme-primary dark:border-zinc-700';

  function changeSort(value) {
    if (value === sort) return;
    const params = new URLSearchParams(location.search);
    if (value === 'guide') params.delete('sort');
    else params.set('sort', value);
    navigate({ pathname: currentPage > 1 ? `${basePath}/1` : location.pathname, search: params.toString() },
      { replace: true, preventScrollReset: true });
  }

  return <div className="flex min-h-screen flex-col bg-(--theme-light-bg) font-sans text-slate-800 dark:bg-(--theme-dark-canvas) dark:text-(--theme-dark-text)">
    <PTEDashboardHeader />
    <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold sm:text-2xl">{isCore ? 'PTE Core Video Guide' : 'PTE Academic Video Guide'}</h1>
        <Link to={isCore ? '/v1/core/dashboard' : '/dashboard?portalTrack=academic'} className={pageButton}><ArrowLeft aria-hidden="true" className="size-4" />Back to Dashboard</Link>
      </div>
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-(--theme-light-surface) p-4 dark:border-(--theme-dark-border) dark:bg-(--theme-dark-surface) sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex w-full max-w-md items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" />
              <input type="search" aria-label="Search video guides" placeholder="Search videos" value={query} onChange={(event) => setQuery(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-(--theme-light-bg) pr-4 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-(--theme-dark-border) dark:bg-(--theme-dark-elevated)" />
            </div>
            <FilterDropdown hideLabel label="Sort videos" triggerIcon={ArrowDownUp} options={sortOptions} value={sort} onChange={changeSort}
              fieldClassName="size-11 justify-center rounded-xl border border-slate-200 bg-(--theme-light-bg) hover:border-theme-primary focus-visible:outline-2 focus-visible:outline-theme-primary dark:border-(--theme-dark-border) dark:bg-(--theme-dark-elevated)" />
          </div>
          {categories.length > 1 && <select aria-label="Video category" value={activeCategory} onChange={(event) => setCategory(event.target.value)}
            className="min-h-11 rounded-xl border border-slate-200 bg-(--theme-light-bg) px-3 text-sm dark:border-(--theme-dark-border) dark:bg-(--theme-dark-elevated)">
            <option value="">All categories</option>
            {categories.map((label) => <option key={label} value={label}>{label}</option>)}
          </select>}
        </div>
        {pending || visible.length > 0 ? <div aria-busy={pending} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {pending ? Array.from({ length: 4 }, (_, index) => <DashboardVideoSkeleton key={index} />)
            : visible.map((video) => <DashboardVideoTile key={video.id} video={video} onSelect={() => setSelectedId(video.id)} />)}
        </div> : error ? <div className="flex items-center gap-3 text-sm" role="status">
          <p>Video guides could not be loaded.</p><button type="button" onClick={refresh} className={`${pageButton} cursor-pointer`}>Retry</button>
        </div> : <DashboardVideoEmpty>{filtering && videos.length ? 'No guides match these filters.' : undefined}</DashboardVideoEmpty>}
        {totalPages > 1 && !filtering && <nav aria-label="Video pages" className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-(--theme-dark-border)">
          {currentPage > 1 ? <Link className={pageButton} to={`${basePath}/${currentPage - 1}${location.search}`}><ChevronLeft aria-hidden="true" className="size-4" />Previous</Link> : <span />}
          <span className="text-sm tabular-nums">{currentPage} / {totalPages}</span>
          {currentPage < totalPages ? <Link className={pageButton} to={`${basePath}/${currentPage + 1}${location.search}`}>Next<ChevronRight aria-hidden="true" className="size-4" /></Link> : <span />}
        </nav>}
      </section>
    </main>
    <PTEDashboardTealFooter />
    {selected && <DashboardVideoPlayer key={selected.id} video={selected} onClose={() => setSelectedId(null)} />}
  </div>;
}
