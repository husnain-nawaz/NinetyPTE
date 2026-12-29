import { speakDictionaryWord, stopPronunciation } from './services/pronunciation';
import { lookupDictionaryWord } from './services/practiceApi';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutGrid,
  Mic,
  Pause,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import CyanBarsLoader from '../shared/CyanBarsLoader';
import { Shimmer } from '../../frontend/src/components/common/LoadingSkeleton';
import QuestionPassage from '../shared/QuestionPassage';
import PortalDialog from '../shared/PortalDialog';
import { fetchVocabWord, saveVocabWord } from '../shared/vocab/vocabApi';
import { normalizeVocabWord } from '../../backend/shared/vocabDecks.js';

const NOISE_SCOPES = [
  {
    id: 'question',
    title: 'Only this question',
    desc: 'Play background noise for the current question only.',
    Icon: FileText,
  },
  {
    id: 'task',
    title: 'This question type',
    desc: 'Use background noise for all questions of this type.',
    Icon: LayoutGrid,
  },
  {
    id: 'module',
    title: 'Complete speaking module',
    desc: 'Use background noise for all speaking questions.',
    Icon: Mic,
  },
];

const FALLBACK_MICS = [
  { id: 'default-realtek', label: 'Default - Microphone Array (3- Realtek(R) Audio)' },
  { id: 'comm-realtek', label: 'Communications - Microphone Array (3- Realtek(R) Audio)' },
  { id: 'array-realtek', label: 'Microphone Array (3- Realtek(R) Audio)' },
];

const BROWSER_GUIDES = {
  chrome: {
    title: 'Chrome Setup',
    breadcrumb: 'Chrome > Settings > Privacy and Security > Site Settings > Microphone',
    steps: [
      'Click the site controls icon near the address bar.',
      'Open site settings and set microphone to allow.',
      'Choose allow if chrome prompts you again.',
      'Refresh the page and retry the check.',
    ],
    stuck: [
      'Click the site controls icon near the address bar.',
      'In chrome microphone settings, confirm the correct input device is selected.',
      'Close other tabs or apps that may already be using the microphone.',
    ],
  },
  edge: {
    title: 'Edge Setup',
    breadcrumb: 'Edge > Settings > Cookies and site permissions > Microphone',
    steps: [
      'Open this page in Edge and click the lock or site controls icon beside the address bar.',
      'Open Permissions for this site and set Microphone to Allow.',
      'If you do not see the site-level option, open Edge settings, go to Cookies and site permissions, then open Microphone.',
      'Refresh the page and retry the microphone check.',
    ],
    stuck: [
      'Check that this site is not listed in the blocked sites section for Microphone.',
      'Verify Edge is using the correct microphone input device.',
      'If Windows blocked browser microphone access, allow microphone access in Windows Privacy settings and try again.',
    ],
  },
};

/**
 * Choose a microphone modal + Chrome/Edge Browser Help troubleshooting guide.
 */
export function MicrophoneSetupModal({ initialMicId, onClose, onSelectMic }) {
  const [selectedId, setSelectedId] = useState(initialMicId || FALLBACK_MICS[1].id);
  const [showBrowserHelp, setShowBrowserHelp] = useState(false);
  const [browserTab, setBrowserTab] = useState('chrome');

  const activeGuide = BROWSER_GUIDES[browserTab] || BROWSER_GUIDES.chrome;

  if (showBrowserHelp) {
    return (
      <div
        data-page-scroll-lock="always"
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-3xl rounded-2xl bg-white p-5 sm:p-6 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-5 relative"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setShowBrowserHelp(false)}
            aria-label="Close browser help"
            className="absolute right-4 top-4 w-6 h-6 rounded-full border border-[#0b4a7b] text-[#0b4a7b] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* Left Sidebar */}
          <div className="md:col-span-4 rounded-xl bg-[#f3f9fc] p-4 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="w-9 h-9 rounded-full bg-white text-[#0b4a7b] flex items-center justify-center shadow-2xs">
                <Mic className="w-4 h-4" />
              </span>
              <h3 className="text-base font-extrabold text-[#0b4a7b] leading-snug">
                Microphone
                <br />
                Instruction
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Choose your browser and allow microphone access for this site. The matching browser
                tab is selected automatically when we can detect it.
              </p>
            </div>

            <div className="space-y-2">
              {[
                { id: 'chrome', label: 'Chrome', dotClass: 'bg-amber-400' },
                { id: 'edge', label: 'Edge', dotClass: 'bg-sky-500' },
              ].map((b) => {
                const active = browserTab === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBrowserTab(b.id)}
                    className={`w-full rounded-xl px-4 py-2.5 text-left text-xs font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      active
                        ? 'bg-[#0b568c] text-white shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${b.dotClass}`} />
                    <span>{b.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Instructions */}
          <div className="md:col-span-8 space-y-4 pt-1">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-[#0b4a7b]">
                {activeGuide.title}
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">{activeGuide.breadcrumb}</p>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-600">
              {activeGuide.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#eef5fb] text-[#0b4a7b] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <div className="rounded-xl bg-[#f4f8fc] p-4 space-y-2 text-xs text-slate-600">
              <p className="font-bold text-slate-800">Still stuck?</p>
              <ul className="list-disc pl-4 space-y-1.5 leading-relaxed">
                {activeGuide.stuck.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowBrowserHelp(false)}
                className="rounded-full border border-[#0b4a7b] px-10 py-1.5 text-xs font-bold text-[#0b4a7b] hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl space-y-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close microphone selector"
          className="absolute right-4 top-4 w-6 h-6 rounded-full border border-[#0b4a7b] text-[#0b4a7b] flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-start gap-3.5">
          <span className="w-11 h-11 rounded-full bg-[#faeffb] text-[#c056d3] flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-800">
              Choose a microphone
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Test the microphone you want to use before the speaking task can start recording.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#eff7fe] px-4 py-2.5 text-xs font-bold text-[#0b568c]">
          Recording stays locked until a microphone is selected.
        </div>

        <div className="space-y-1">
          <p className="text-xs font-extrabold text-slate-700">Available microphones</p>
          <p className="text-[11px] text-slate-500">
            Select the microphone you want to use for this speaking task.
          </p>
        </div>

        <div className="space-y-2.5">
          {FALLBACK_MICS.map((mic) => {
            const active = selectedId === mic.id;
            return (
              <button
                key={mic.id}
                type="button"
                onClick={() => setSelectedId(mic.id)}
                className={`w-full rounded-xl border px-4 py-3 text-left text-xs font-semibold flex items-center gap-3 transition cursor-pointer ${
                  active
                    ? 'border-[#86ded8] bg-[#f4fdfc] text-[#28b5ac]'
                    : 'border-slate-200 bg-white text-[#0b4a7b] hover:border-slate-300'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#4bd5cc] border-[#4bd5cc] text-white' : 'border-slate-300'
                  }`}
                >
                  {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span>{mic.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              onSelectMic(selectedId);
              onClose();
            }}
            className="rounded-full bg-[#0b568c] hover:bg-[#08426d] px-7 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Use This Microphone
          </button>
          <button
            type="button"
            onClick={() => setShowBrowserHelp(true)}
            className="rounded-full border border-[#0b568c] px-8 py-2 text-xs font-bold text-[#0b568c] hover:bg-slate-50 cursor-pointer"
          >
            Browser Help
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Exam Centre Noise configuration modal matching the Speaking head-wave toolbar button.
 */
export function ExamCentreNoiseModal({
  initialEnabled = false,
  initialScope = 'question',
  onClose,
  onSave,
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [scope, setScope] = useState(initialScope);
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [volume, setVolume] = useState(72);
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    setSaving(true);
    setTimeout(() => {
      onSave({ enabled, scope, volume });
      onClose();
    }, 240);
  };

  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-5 border-r-4 border-r-[#56dcd4]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <span className="w-12 h-12 rounded-full bg-[#adf2ee] text-[#35bdb5] flex items-center justify-center shrink-0">
              <Mic className="w-6 h-6" />
            </span>
            <div>
              <h3 className="text-lg font-extrabold text-slate-800">Exam Centre Noise</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Practice with background noise similar to a real PTE test centre.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Exam Centre Noise modal"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700">Listen to sample audio</p>
          <div className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSamplePlaying((p) => !p)}
              aria-label={samplePlaying ? 'Pause sample noise' : 'Play sample noise'}
              className="w-8 h-8 rounded-full bg-[#56dcd4] hover:bg-[#3cc9c0] text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              {samplePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full bg-[#56dcd4] transition-all ${
                  samplePlaying ? 'w-1/2' : 'w-0'
                }`}
              />
            </div>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">00:22</span>
            <Volume2 className="w-4 h-4 text-[#56dcd4] shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Exam noise sample volume"
              className="w-16 accent-[#56dcd4] cursor-pointer"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#e6fbfa] text-[#4ad2ca] flex items-center justify-center shrink-0">
              <Volume2 className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-extrabold text-slate-800">Enable Exam Center Noise</p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                When turned on, background noise will play continuously while you are on the
                question screen.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((p) => !p)}
            className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 cursor-pointer ${
              enabled ? 'bg-[#4bd5cc]' : 'bg-slate-400'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {saving && (
          <div className="flex justify-center">
            <CyanBarsLoader label="Saving noise setting" />
          </div>
        )}

        <div className="space-y-2.5">
          <p className="text-xs font-bold text-slate-700">Apply this setting to:</p>
          {NOISE_SCOPES.map((opt) => {
            const Icon = opt.Icon;
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-left flex items-start gap-3 transition cursor-pointer ${
                  active
                    ? 'border-[#7ee4de] bg-[#f4fdfc]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className="w-9 h-9 rounded-lg bg-[#e6fbfa] text-[#4ad2ca] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                        active
                          ? 'bg-[#4bd5cc] border-[#4bd5cc] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span className="text-xs font-bold text-slate-800">{opt.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 pl-6">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-[#5ee1d9] hover:bg-[#3cc9c0] px-5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export function DictionaryPassage({ passage, onLookupWord, className, emptyMessage }) {
  const { text, document, sections, blankAnswers, segments } = passage || {};
  if (sections?.length) {
    return (
      <div className={`space-y-5 ${className || ''}`}>
        {sections.map(({ title, passage, options }) => (
          <section key={title} className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{title}</h3>
            {passage ? (
              <DictionaryPassage passage={passage} onLookupWord={onLookupWord} />
            ) : (
              <ul className="space-y-1.5">
                {options.map(({ label, text }, index) => (
                  <li key={index} className="flex min-w-0 items-baseline gap-2.5 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-zinc-700">
                    {label && <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-200">{label}</span>}
                    <DictionaryPassage passage={{ text }} onLookupWord={onLookupWord} className="min-w-0" />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    );
  }
  if (!text && !document) return <p className={className}>{emptyMessage}</p>;

  const renderWords = value => value.split(/(\p{L}+(?:['\u2019-]\p{L}+)*)/u).map((part, index) => (
    index % 2 ? (
      <button
        key={index}
        type="button"
        aria-haspopup="dialog"
        aria-label={`Look up ${part}`}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          onLookupWord(part.replaceAll('\u2019', "'"));
        }}
        className="cursor-pointer rounded-sm hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600 dark:hover:bg-teal-950 dark:hover:text-teal-200"
      >
        {part}
      </button>
    ) : part
  ));
  const renderSegment = ({ text, bold }, index) => bold ? (
    <strong key={index} className="font-bold">{renderWords(text)}</strong>
  ) : <Fragment key={index}>{renderWords(text)}</Fragment>;
  let renderText = renderWords;
  if (segments) {
    renderText = () => segments.map(renderSegment);
  } else if (blankAnswers) {
    renderText = value => value.split(/(\[\[[1-9]\d*\]\])/g).map((part, index) => {
      if (index % 2 === 0) return renderSegment({ text: part }, index);
      const answer = blankAnswers.get(part.slice(2, -2));
      return typeof answer === 'string' && answer.trim()
        ? renderSegment({ text: answer, bold: true }, index)
        : '____';
    });
  }

  return (
    <QuestionPassage
      text={text}
      document={document}
      className={className}
      renderText={renderText}
    />
  );
}

const dictionaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

function DictionaryPane({ label, loading, items, emptyMessage, note }) {
  return (
    <section aria-label={label} aria-busy={loading}
      className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 dark:border-zinc-700">
      <h4 className="shrink-0 px-3 pb-1 pt-3 text-sm font-bold sm:px-4 sm:pt-4">{label}</h4>
      <div tabIndex={0} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3 pt-1 [scrollbar-gutter:stable] sm:px-4 sm:pb-4">
        {note && <p className="whitespace-pre-wrap break-words rounded-lg bg-teal-50 px-3 py-2 text-sm dark:bg-teal-950/50">{note}</p>}
        {loading ? <div aria-hidden="true" className="space-y-4 py-1">
          {[0, 1, 2].map(row => <div key={row} className="space-y-2">
            <Shimmer className="h-3 w-full motion-reduce:animate-none" />
            <Shimmer className="h-3 w-3/4 motion-reduce:animate-none" />
          </div>)}
        </div> : items?.length ? <ul className="list-disc space-y-2 break-words pl-5 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
          {items.map(item => <li key={item}>{item}</li>)}
        </ul> : <p className="text-sm text-slate-600 dark:text-zinc-400">{emptyMessage}</p>}
      </div>
    </section>
  );
}

function DictionaryWord({ word, review, onWordChange, onLookup, onClose }) {
  const normalized = normalizeVocabWord(word);
  const [result, setResult] = useState(null);
  const [record, setRecord] = useState(null);
  const [issue, setIssue] = useState('');
  const [audioIssue, setAudioIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const reviewing = Boolean(review);

  useLayoutEffect(() => {
    if (reviewing) heading.current?.focus({ preventScroll: true });
  }, [reviewing]);

  useEffect(() => {
    const request = new AbortController();
    if (normalized) {
      lookupDictionaryWord(normalized, AbortSignal.any([request.signal, AbortSignal.timeout(22_000)])).then(entry => {
        if (!request.signal.aborted) {
          setResult({ entry });
          onLookup?.(entry);
        }
      }).catch(error => {
        if (!request.signal.aborted) {
          const message = error.message === 'No dictionary entry found.' ? error.message : 'Dictionary lookup unavailable. Try again in a moment.';
          setResult({ error: message });
        }
      });
      fetchVocabWord(normalized, request.signal).then(data => {
        if (!request.signal.aborted) setRecord(current => current || data);
      }).catch(() => {});
    }
    return () => {
      request.abort();
      stopPronunciation();
    };
  }, [normalized, onLookup]);

  const entry = result?.entry;
  const loading = Boolean(normalized && !result);
  const ipa = entry?.ipa || record?.ipa || review?.ipa;
  const lookupError = !normalized ? 'This word is unavailable in the Dictionary.' : result?.error;
  const feedback = issue || review?.navigationError || audioIssue;
  const known = record?.known ?? review?.known ?? false;
  const saved = record?.saved ?? review?.saved ?? false;

  async function update(changes) {
    setBusy(true);
    setIssue('');
    try {
      const updated = await saveVocabWord(normalized, changes);
      setRecord(updated);
      onWordChange?.(updated);
    } catch (error) {
      setIssue(error.message);
    } finally {
      setBusy(false);
    }
  }

  function moveOnArrow(event) {
    if (!review || busy || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const action = event.key === 'ArrowLeft' ? review.previous : review.next;
      action?.();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 py-3 sm:px-6 sm:py-4" onKeyDown={moveOnArrow}>
      <div className="mb-3 flex min-h-12 shrink-0 items-center gap-3 sm:mb-4">
        <div className="flex min-w-0 items-start max-sm:flex-1 max-sm:flex-col sm:items-baseline sm:gap-3">
          <h3 ref={heading} tabIndex={-1} title={word} className="w-full truncate text-xl font-bold text-teal-800 focus:outline-none sm:w-auto sm:text-2xl dark:text-teal-200">{word}</h3>
          <span className="flex h-5 w-full items-center text-sm text-slate-600 sm:w-24 sm:shrink-0 dark:text-zinc-300">
            {ipa ? <span title={ipa} className="truncate">{ipa}</span> : loading && <Shimmer className="h-3 w-14 motion-reduce:animate-none" />}
          </span>
        </div>
        <button type="button" aria-label={`Pronounce ${word}`} className={`${dictionaryButton} shrink-0 !px-3`}
          onClick={() => {
            setAudioIssue('');
            speakDictionaryWord(word, entry?.audioUrl || record?.audioUrl || review?.audioUrl, failed => {
              if (failed) setAudioIssue('Pronunciation is unavailable on this device.');
            });
          }}>
          <Volume2 className="size-4" aria-hidden="true" />
        </button>
        {review && <span className="ml-auto shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-600 sm:text-sm dark:text-zinc-300">{review.position} of {review.total}</span>}
      </div>
      <span role="status" className="sr-only">{loading ? 'Looking up word…' : lookupError}</span>
      <div className="grid min-h-0 flex-1 grid-rows-[repeat(2,minmax(7rem,1fr))] gap-3 overflow-y-auto overscroll-contain sm:grid-cols-2 sm:grid-rows-[minmax(0,1fr)] sm:gap-4 sm:overflow-hidden">
        <DictionaryPane label="Definitions" items={entry?.definitions} loading={loading}
          emptyMessage={lookupError || 'No definitions are available for this word.'} note={record?.note || review?.note} />
        <DictionaryPane label="Examples" items={entry?.examples} loading={loading}
          emptyMessage={lookupError ? 'Examples could not be loaded.' : 'No examples are available for this word.'} />
      </div>
      <div role="status" tabIndex={feedback ? 0 : undefined}
        className="h-5 shrink-0 overflow-y-auto text-xs leading-5 text-red-700 dark:text-red-300">{feedback}</div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-700">
        {review ? <div className="flex gap-2">
          <button type="button" aria-label="Previous word" onClick={review.previous} disabled={!review.previous || busy} className={`${dictionaryButton} !px-3`}><ChevronLeft className="size-4" /></button>
          <button type="button" aria-label="Next word" onClick={review.next} disabled={!review.next || busy} className={`${dictionaryButton} !px-3`}><ChevronRight className="size-4" /></button>
        </div> : <button type="button" onClick={onClose} className={`${dictionaryButton} self-start`}>Go back</button>}
        <div className={`grid gap-2 ${review ? 'grid-cols-2 sm:grid-cols-[10rem_10rem]' : 'sm:w-40'}`}>
          {review && <button type="button" className={`${dictionaryButton} h-11 !px-2 !py-1 text-center leading-tight max-sm:text-xs`} disabled={busy} onClick={() => update({ known: !known })}>
            {known ? 'Mark as unknown' : 'Mark as known'}
          </button>}
          <button type="button" disabled={busy || saved || !normalized} onClick={() => update({ saved: true })}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-2 py-1 text-sm font-bold leading-tight text-white hover:bg-teal-800 disabled:bg-slate-100 disabled:text-slate-600 max-sm:text-xs dark:disabled:bg-zinc-800 dark:disabled:text-zinc-300">
            {saved && <Check className="size-4 shrink-0" aria-hidden="true" />}
            {saved ? 'Saved to My List' : 'Add to My List'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DictionaryModal({ passage, initialWord = '', onClose, review, onWordChange, onLookup }) {
  const [passageWord, setPassageWord] = useState('');
  const passageScrollRef = useRef(null);
  const passageScrollTop = useRef(0);
  const selectedWord = initialWord || passageWord;

  const handleCloseModal = () => {
    stopPronunciation();
    onClose?.();
  };

  useLayoutEffect(() => {
    if (!selectedWord && passageScrollRef.current) {
      passageScrollRef.current.scrollTop = passageScrollTop.current;
    }
  }, [selectedWord]);

  if (selectedWord) {
    const back = initialWord ? handleCloseModal : () => setPassageWord('');
    return <PortalDialog title="Dictionary" wide fixedHeight onClose={back}>
      <DictionaryWord key={selectedWord} word={selectedWord} review={review} onWordChange={onWordChange} onLookup={onLookup} onClose={back} />
    </PortalDialog>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 backdrop-blur-xs sm:p-5"
      onClick={handleCloseModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dictionary"
        className="flex max-h-[calc(100dvh_-_1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh_-_2.5rem)] dark:bg-[#181c23]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 space-y-1 border-b border-slate-200 px-5 py-4 sm:px-7 dark:border-zinc-700">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold text-teal-700 dark:text-teal-200">Dictionary</h3>
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close Dictionary modal"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-teal-700 hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-teal-950"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-300">Click a word to look it up.</p>
        </div>

        <div
          ref={passageScrollRef}
          tabIndex={0}
          role="region"
          aria-label="Question passage"
          className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5"
        >
          <DictionaryPassage
            passage={passage}
            emptyMessage="No passage has been saved for this question."
            className="text-left text-base leading-7 text-slate-700 sm:leading-8 dark:text-zinc-200"
            onLookupWord={(word) => {
              passageScrollTop.current = passageScrollRef.current?.scrollTop || 0;
              setPassageWord(word);
            }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Per-question personal study Note modal.
 */
export function QuestionNoteModal({ initialNote = '', onClose, onSaveNote }) {
  const [noteText, setNoteText] = useState(initialNote);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSaveNote(noteText);
    onClose();
  };

  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#45d0c7] px-5 py-3 text-white flex items-center justify-between">
          <span className="w-6" />
          <h3 className="text-base font-extrabold">Note</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Note modal"
            className="w-6 h-6 rounded-full bg-white text-[#45d0c7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <textarea
            rows={5}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Enter Note..."
            className="w-full rounded-xl border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-[#45d0c7]"
          />
          <div className="flex justify-center">
            <button
              type="submit"
              className="rounded-full border border-[#7ce0d9] text-[#2cc3b9] hover:bg-[#effbfa] px-8 py-1.5 text-xs font-bold cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
