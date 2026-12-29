import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BookOpen, Bookmark, ChevronLeft, ChevronRight, Download,
  Headphones, PencilLine, Plus, Search, Trash2, Video, Volume2,
} from 'lucide-react';
import { normalizeVocabWord, VOCAB_DECKS, VOCAB_PAGE_SIZE } from '../../../backend/shared/vocabDecks.js';
import { DictionaryModal } from '../../practice-arena/ToolbarFeatureModals';
import { speakDictionaryWord, stopPronunciation } from '../../practice-arena/services/pronunciation';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import PortalDialog from '../PortalDialog';
import { DashboardProgressBar } from '../home/DashboardMetric';
import '../home/dashboardHome.css';
import { fetchVocabulary, saveVocabWord } from './vocabApi';

const deckIcons = { 'my-list': Bookmark, 'drag-drop': BookOpen, dropdown: BookOpen, dictation: PencilLine, 'listening-blanks': Headphones };
const deckSkills = { reading: 'Reading', listening: 'Listening' };
const filters = ['all', 'known', 'unknown'];
const number = new Intl.NumberFormat('en');
const surface = 'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900';
const control = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-teal-50 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50';
const inputClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:border-zinc-700 dark:bg-zinc-900';
const shimmer = 'inline-block animate-pulse rounded bg-slate-200 motion-reduce:animate-none dark:bg-zinc-700';

function useVocabCollection(track, params) {
  const key = new URLSearchParams(params).toString();
  const [revision, setRevision] = useState(0);
  const [request, setRequest] = useState(null);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const query = Object.fromEntries(new URLSearchParams(key));
    const run = () => fetchVocabulary(track, query, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setRequest({ key, track, revision, data });
      })
      .catch(error => {
        if (!controller.signal.aborted) setRequest(previous => ({
          key, track, revision, error: error.message,
          data: previous?.key === key && previous?.track === track ? previous.data : null,
        }));
      });
    const timer = setTimeout(run, query.search ? 180 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, track, revision]);
  const current = request?.key === key && request?.track === track ? request : null;
  return { data: current?.data, error: current?.error, loading: current?.revision !== revision, refresh };
}

function Count({ value }) {
  return value === undefined ? <span aria-label="Loading count" className={`${shimmer} h-4 w-10 align-middle`} /> : number.format(value);
}

function DeckCards({ track }) {
  const bank = useVocabCollection(track);
  return <>
    {bank.error && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700 dark:text-red-300">
      {bank.error} <button type="button" className={control} onClick={bank.refresh}>Retry</button>
    </p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {VOCAB_DECKS.map(deck => {
        const Icon = deckIcons[deck.id];
        const counts = bank.data?.decks.find(item => item.id === deck.id);
        const total = counts?.total ?? 0;
        const known = counts?.known ?? 0;
        return <Link key={deck.id} to={`?deck=${deck.id}`} data-home-skill={deckSkills[deck.skill]}
          className="home-panel home-tinted flex min-h-48 flex-col gap-4 p-5 transition-colors hover:border-[color:var(--home-tone)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--home-tone-ink)]">
          <div className="flex items-start gap-3">
            <span className="home-colored-well grid size-10 shrink-0 place-items-center rounded-lg">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold">{deck.title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">{deck.description || 'Vocabulary from published practice questions.'}</p>
            </div>
            <ArrowRight className="home-tone-ink mt-1 size-4 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-auto space-y-2 text-sm text-slate-600 dark:text-zinc-300">
            <div className="flex justify-between gap-2">
              <span>{counts || bank.loading ? <Count value={counts?.total} /> : '—'} {counts?.total === 1 ? 'word' : 'words'}</span>
              <span className="home-tone-ink font-semibold">{counts || bank.loading ? <Count value={counts?.known} /> : '—'} known</span>
            </div>
            <div role={counts ? 'progressbar' : undefined}
              aria-label={counts ? `Known words in ${deck.title}` : undefined}
              aria-valuemin={counts ? 0 : undefined}
              aria-valuemax={counts ? (total || 1) : undefined}
              aria-valuenow={counts ? known : undefined}
              aria-valuetext={counts ? `${number.format(known)} of ${number.format(total)} words known` : undefined}>
              <DashboardProgressBar pending={!counts && bank.loading} pct={total ? known * 100 / total : 0}
                className="bg-[color:color-mix(in_srgb,var(--home-surface),var(--home-tone)_19%)]"
                fillClassName={`home-progress-fill ${known > 0 ? 'min-w-0.5' : ''}`} />
            </div>
          </div>
        </Link>;
      })}
    </div>
  </>;
}

function AddWordDialog({ onClose, onSaved }) {
  const [word, setWord] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const normalized = normalizeVocabWord(word);
    if (!normalized) {
      setError('Enter one word. Hyphens and apostrophes are allowed.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await saveVocabWord(normalized, { saved: true, ...(note.trim() && { note }) });
      onSaved(saved);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <PortalDialog title="Add a word" onClose={onClose} busy={saving}>
    <form onSubmit={submit} className="space-y-4 p-5">
      <label className="block space-y-1 text-sm font-semibold">Word
        <input autoFocus required maxLength={80} className={`mt-1 ${inputClass}`} value={word} onChange={event => setWord(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm font-semibold">Study note <span className="font-normal text-slate-500">(optional)</span>
        <textarea maxLength={500} className={`mt-1 min-h-20 py-2 ${inputClass}`} value={note} onChange={event => setNote(event.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <button type="submit" className={primary} disabled={saving}>{saving ? 'Saving…' : 'Add to My List'}</button>
    </form>
  </PortalDialog>;
}

function downloadWords(deck, words) {
  const isSaved = deck.id === 'my-list';
  const csvField = value => {
    const text = String(value ?? '');
    const protectedText = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
    return `"${protectedText.replaceAll('"', '""')}"`;
  };
  const rows = [
    ['Word', 'Status', 'Phonetic', isSaved ? 'Study note' : 'Practice questions'],
    ...words.map(word => [word.word, word.known ? 'Known' : 'Unknown', word.ipa, isSaved ? word.note : word.questionCount]),
  ];
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map(row => row.map(csvField).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `ninetypte-${deck.id}-vocabulary.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function VocabPagination({ current, pages, onPage }) {
  if (pages < 2) return null;
  const start = Math.max(1, Math.min(current - 1, pages - 2));
  const visible = [...new Set([1, ...Array.from({ length: Math.min(3, pages) }, (_, index) => start + index), pages])];
  return <nav aria-label="Vocabulary pages" className="flex flex-wrap items-center justify-center gap-1 p-4">
    <button type="button" aria-label="Previous page" className={control} disabled={current === 1} onClick={() => onPage(current - 1)}>
      <ChevronLeft className="size-4" />
    </button>
    {visible.map((page, index) => <span key={page} className="inline-flex items-center gap-1">
      {index > 0 && page - visible[index - 1] > 1 && <span aria-hidden="true" className="px-1 text-slate-500">…</span>}
      <button type="button" aria-current={page === current ? 'page' : undefined} aria-label={`Page ${page}`}
        className={`${control} min-w-11 aria-[current=page]:border-teal-600 aria-[current=page]:text-teal-700 dark:aria-[current=page]:text-teal-300`}
        onClick={() => onPage(page)}>{page}</button>
    </span>)}
    <button type="button" aria-label="Next page" className={control} disabled={current === pages} onClick={() => onPage(current + 1)}>
      <ChevronRight className="size-4" />
    </button>
  </nav>;
}

function DeckWords({ track, deck, videoGuidePath }) {
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(null);
  const [moving, setMoving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState('');
  const [pending, setPending] = useState('');
  const [exporting, setExporting] = useState(false);
  const [issue, setIssue] = useState('');
  const [wordUpdates, setWordUpdates] = useState({});
  const [pronunciations, setPronunciations] = useState({});
  const params = { deck: deck.id, status, search, page };
  const { data, error, loading, refresh } = useVocabCollection(track, params);
  const isSaved = deck.id === 'my-list';
  const items = data?.items ?? [];
  const displayedWord = word => ({ ...word, ...wordUpdates[word.word], ...pronunciations[word.word] });
  const lookupLoaded = useCallback(({ word, ipa, audioUrl }) => {
    setPronunciations(previous => ({ ...previous, [word]: { ...(ipa && { ipa }), ...(audioUrl && { audioUrl }) } }));
  }, []);
  useEffect(() => () => stopPronunciation(), []);

  function wordChanged(word) {
    setWordUpdates(previous => ({ ...previous, [word.word]: word }));
    refresh();
  }

  async function update(word, changes) {
    setPending(word);
    setIssue('');
    try {
      wordChanged(await saveVocabWord(word, changes));
      setRemoving('');
    } catch (failure) {
      setIssue(failure.message);
    } finally {
      setPending('');
    }
  }

  async function download() {
    setExporting(true);
    setIssue('');
    try {
      const all = await fetchVocabulary(track, { ...params, download: '1' });
      downloadWords(deck, all.items.map(word => ({ ...word, ...pronunciations[word.word] })));
    } catch (failure) {
      setIssue(failure.message);
    } finally {
      setExporting(false);
    }
  }

  async function move(step) {
    const nextIndex = review.index + step;
    if (review.data.items[nextIndex]) {
      setReview({ ...review, index: nextIndex });
      return;
    }
    const nextPage = review.data.page + step;
    setMoving(true);
    setIssue('');
    try {
      const adjacent = await fetchVocabulary(track, { ...params, page: nextPage });
      if (adjacent.page === nextPage && adjacent.items.length) {
        setReview({ data: adjacent, index: step > 0 ? 0 : adjacent.items.length - 1 });
        setPage(adjacent.page);
      }
    } catch (failure) {
      setIssue(failure.message);
    } finally {
      setMoving(false);
    }
  }

  const reviewWord = review && displayedWord(review.data.items[review.index]);
  const previous = review && (review.index > 0 || review.data.page > 1);
  const next = review && (review.index < review.data.items.length - 1 || review.data.page < review.data.pages);

  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link to="?" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-teal-700 hover:underline dark:text-teal-300">
          <ArrowLeft className="size-4" aria-hidden="true" /> All collections
        </Link>
        <h1 className="text-2xl font-bold sm:text-3xl">{deck.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">{isSaved ? deck.description : 'Words ranked by how many published practice questions use them.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {isSaved && <button type="button" className={primary} onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden="true" /> Add a word</button>}
        <button type="button" className={control} onClick={download} disabled={!data?.matches || exporting}>
          <Download className="size-4" aria-hidden="true" /> {exporting ? 'Preparing…' : 'Download CSV'}
        </button>
        <Link to={videoGuidePath} className={control}><Video className="size-4" aria-hidden="true" /> Video guides</Link>
      </div>
    </div>
    <section aria-label="Vocabulary words" className={surface}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div role="group" aria-label="Filter by learning status" className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-zinc-800">
          {filters.map(filter => <button type="button" key={filter} aria-pressed={status === filter}
            className="min-h-10 rounded-md px-3 text-sm font-semibold capitalize text-slate-600 hover:text-teal-800 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm sm:px-4 dark:text-zinc-300 dark:hover:text-teal-200 dark:aria-pressed:bg-zinc-700 dark:aria-pressed:text-teal-200"
            onClick={() => { setStatus(filter); setPage(1); }}>{filter}</button>)}
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
          <span className="min-w-24 text-sm tabular-nums text-slate-600 dark:text-zinc-300" aria-live="polite">
            {data || loading ? <Count value={data?.matches} /> : '—'} {data?.matches === 1 ? 'word' : 'words'}{data && data.matches !== data.total ? ` of ${number.format(data.total)}` : ''}
          </span>
          <label className="relative min-w-36 flex-1 sm:max-w-64">
            <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500" aria-hidden="true" />
            <input type="search" aria-label="Search words" placeholder="Search words" maxLength={80} value={search}
              onChange={event => { setSearch(event.target.value); setPage(1); }} className={`${inputClass} pl-9`} />
          </label>
        </div>
      </div>
      {(error || issue) && <p role="alert" className="flex flex-wrap items-center gap-2 px-4 pb-3 text-sm text-red-700 dark:text-red-300">
        {error || issue} {error && <button type="button" className={control} onClick={refresh}>Retry</button>}
      </p>}
      <table className="w-full table-fixed text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
          <tr>
            <th scope="col" className="w-[46%] px-4 py-3 sm:w-auto sm:px-5">Word</th>
            <th scope="col" className="hidden w-[22%] px-3 py-3 sm:table-cell">Phonetic</th>
            {!isSaved && <th scope="col" className="hidden w-[15%] px-3 py-3 md:table-cell">Questions</th>}
            <th scope="col" className="w-[28%] px-1 py-3 sm:w-[20%] sm:px-3">Status</th>
            <th scope="col" className="w-[26%] px-2 py-3 text-right sm:w-[112px] sm:px-5">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {items.map((original, index) => {
            const row = displayedWord(original);
            const open = () => setReview({ data, index });
            return <tr key={row.word}>
              <th scope="row" className="px-4 py-2 font-semibold sm:px-5">
                <button type="button" className="min-h-10 max-w-full break-words text-left text-teal-800 hover:underline dark:text-teal-200" onClick={open}>{row.word}</button>
                {row.ipa && <div className="break-words text-xs font-normal text-slate-600 sm:hidden dark:text-zinc-300">{row.ipa}</div>}
                {!isSaved && <div className="text-xs font-normal text-slate-500 md:hidden dark:text-zinc-400">{number.format(row.questionCount)} {row.questionCount === 1 ? 'question' : 'questions'}</div>}
                {isSaved && row.note && <p className="line-clamp-2 break-words text-xs font-normal text-slate-600 dark:text-zinc-300">{row.note}</p>}
              </th>
              <td className="hidden break-words px-3 py-2 text-slate-600 sm:table-cell dark:text-zinc-300">
                {row.ipa || <button type="button" onClick={open} aria-label={`Look up phonetic for ${row.word}`} className="min-h-10 text-sm text-teal-700 hover:underline dark:text-teal-300">Look up</button>}
              </td>
              {!isSaved && <td className="hidden px-3 py-2 tabular-nums md:table-cell">{number.format(row.questionCount)}</td>}
              <td className="px-1 py-2 sm:px-3">
                <button type="button" aria-label={`Mark ${row.word} as ${row.known ? 'unknown' : 'known'}`} disabled={Boolean(pending)}
                  onClick={() => update(row.word, { known: !row.known })}
                  className={`min-h-11 rounded-lg px-2 py-1 text-xs font-bold sm:px-3 ${row.known ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-200'}`}>
                  {row.known ? 'Known' : 'Unknown'}
                </button>
              </td>
              <td className="px-1 py-2 sm:px-3">
                <div className="flex justify-end">
                  <button type="button" title="Pronounce" aria-label={`Pronounce ${row.word}`} className="grid h-11 w-9 shrink-0 place-items-center rounded-md text-teal-700 hover:bg-teal-50 sm:w-11 dark:text-teal-300 dark:hover:bg-teal-950"
                    onClick={() => {
                      setIssue('');
                      speakDictionaryWord(row.word, row.audioUrl, failed => {
                        if (failed) setIssue(`Pronunciation is unavailable for ${row.word}.`);
                      });
                    }}>
                    <Volume2 className="size-4" aria-hidden="true" />
                  </button>
                  {isSaved && <button type="button" aria-label={`Remove ${row.word} from My List`} className="grid h-11 w-9 shrink-0 place-items-center rounded-md text-slate-600 hover:bg-red-50 hover:text-red-700 sm:w-11 dark:text-zinc-300 dark:hover:bg-red-950 dark:hover:text-red-200" onClick={() => { setIssue(''); setRemoving(row.word); }}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>}
                </div>
              </td>
            </tr>;
          })}
          {!items.length && loading && Array.from({ length: 6 }, (_, index) => <tr key={index} aria-hidden="true">
            <td className="px-4 py-4 sm:px-5"><span className={`${shimmer} h-4 w-3/4`} /></td>
            <td className="hidden px-3 sm:table-cell"><span className={`${shimmer} h-4 w-16`} /></td>
            {!isSaved && <td className="hidden px-3 md:table-cell"><span className={`${shimmer} h-4 w-6`} /></td>}
            <td className="px-1 sm:px-3"><span className={`${shimmer} h-7 w-16`} /></td>
            <td className="px-4 text-right"><span className={`${shimmer} size-5`} /></td>
          </tr>)}
          {data && !items.length && <tr><td colSpan={isSaved ? 4 : 5} className="px-5 py-10 text-center text-slate-600 dark:text-zinc-300">
            {isSaved && !data.total ? 'Save words from the Dictionary or add a word to start your list.'
              : !data.total ? 'No vocabulary is available for this collection yet.' : 'No words match these filters.'}
          </td></tr>}
        </tbody>
      </table>
      {data && <VocabPagination current={data.page} pages={data.pages} onPage={value => {
        setPage(value);
        document.querySelector('[aria-label="Vocabulary words"]')?.scrollIntoView({ block: 'start' });
      }} />}
    </section>
    {reviewWord && <DictionaryModal initialWord={reviewWord.word} onLookup={lookupLoaded} onWordChange={wordChanged}
      onClose={() => { if (!moving) { setReview(null); setIssue(''); } }}
      review={{
        ...reviewWord,
        position: (review.data.page - 1) * VOCAB_PAGE_SIZE + review.index + 1, total: review.data.matches,
        previous: previous && !moving ? () => move(-1) : undefined,
        next: next && !moving ? () => move(1) : undefined,
        navigationError: issue,
      }} />}
    {adding && <AddWordDialog onClose={() => setAdding(false)} onSaved={word => {
      setAdding(false);
      setStatus('all');
      setSearch('');
      setPage(1);
      wordChanged(word);
    }} />}
    {removing && <PortalDialog title="Remove saved word" onClose={() => setRemoving('')} busy={Boolean(pending)}>
      <div className="space-y-4 p-5">
        <p className="text-sm">Remove <strong>{removing}</strong> from My List?</p>
        {issue && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{issue}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={control} onClick={() => setRemoving('')} disabled={Boolean(pending)}>Cancel</button>
          <button type="button" className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
            onClick={() => update(removing, { saved: false })} disabled={Boolean(pending)}>Remove word</button>
        </div>
      </div>
    </PortalDialog>}
  </>;
}

export default function VocabBankShell({ track, videoGuidePath }) {
  const [params] = useSearchParams();
  const deck = VOCAB_DECKS.find(item => item.id === params.get('deck'));
  return (
    <div className="vocab-bank flex min-h-screen flex-col text-slate-900 dark:text-zinc-100">
      <PTEDashboardHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {deck ? <DeckWords key={`${track}/${deck.id}`} track={track} deck={deck} videoGuidePath={videoGuidePath} /> : <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">Vocab Bank</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">Review vocabulary from {track === 'core' ? 'PTE Core' : 'PTE Academic'} practice and track the words you know.</p>
            </div>
            <Link to={videoGuidePath} className={control}><Video className="size-4" aria-hidden="true" /> Video guides</Link>
          </div>
          <DeckCards track={track} />
        </>}
      </main>
      <PTEDashboardTealFooter />
    </div>
  );
}
