import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check, Loader2, Mic, Square, X } from 'lucide-react';
import {
  MAX_VOICE_PITCH_HZ,
  MIN_VOICE_PITCH_HZ,
  VOICE_PITCH_SESSION_MS,
  summarizeVoicePitch,
} from '../../../backend/shared/voicePitch.js';
import { fetchLatestVoicePitchResult, saveVoicePitchResult } from '../../practice-arena/services/voicePitchApi';
import { subscribeDashboardMic } from './dashboardMicrophone';
import { VoicePitchChart, VoiceWaveform } from './VoicePitchCharts';

const EMPTY_FRAME = { displayHz: 0, db: -120 };
const READING_PASSAGE = 'On a clear morning, the walking path is already busy. Some people are heading to work, while others have come out for fresh air. A cyclist slows down at the bridge. Across the water, a small group stops to watch the birds.';

function usePitchCapture(enabled, callbacks) {
  const [visible, setVisible] = useState(() => !document.hidden);
  const onFrame = useEffectEvent(frame => callbacks.onFrame(frame));
  const onReady = useEffectEvent(() => callbacks.onReady());
  const onError = useEffectEvent(message => callbacks.onError(message));
  const onHidden = useEffectEvent(() => callbacks.onHidden?.());

  useEffect(() => {
    const change = () => {
      setVisible(!document.hidden);
      if (document.hidden) onHidden();
    };
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);

  useEffect(() => {
    if (!enabled || !visible) return;
    return subscribeDashboardMic({ onFrame, onReady, onError });
  }, [enabled, visible]);
}

function PitchDial({ hz, compact = false }) {
  const ratio = hz ? (Math.max(MIN_VOICE_PITCH_HZ, Math.min(MAX_VOICE_PITCH_HZ, hz)) - MIN_VOICE_PITCH_HZ) / (MAX_VOICE_PITCH_HZ - MIN_VOICE_PITCH_HZ) : 0;
  const angle = ratio * Math.PI;
  const cx = compact ? 60 : 64;
  const cy = compact ? 60 : 59;
  const radius = compact ? 46 : 51;
  const needleRadius = compact ? 34 : 46;
  const color = compact ? '#0d5488' : '#4338ca';
  const arc = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1`;
  return (
    <svg viewBox={compact ? '0 0 120 70' : '0 0 128 67'} className={compact ? 'h-20 w-24 shrink-0 sm:w-36' : 'w-full max-w-44'} aria-hidden="true">
      <path d={`${arc} ${cx + radius} ${cy}`} fill="none" stroke="#e2e8f0" strokeWidth={compact ? 12 : 7} strokeDasharray={compact ? '3 3' : '2 3'} />
      {ratio > 0 && (
        <path
          d={`${arc} ${cx - radius * Math.cos(angle)} ${cy - radius * Math.sin(angle)}`}
          fill="none" stroke={compact ? color : '#634ce6'} strokeWidth={compact ? 12 : 7} strokeDasharray={compact ? '3 3' : '2 3'}
        />
      )}
      {(!compact || hz > 0) && (
        <line x1={cx} y1={cy} x2={cx - needleRadius * Math.cos(angle)} y2={cy - needleRadius * Math.sin(angle)} stroke={hz ? color : '#94a3b8'} strokeWidth="2.5" strokeLinecap="round" />
      )}
      <circle cx={cx} cy={cy} r={compact ? 4 : 3.5} fill={color} />
    </svg>
  );
}


const PRIMARY_BUTTON = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0d5488] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#093e66] disabled:cursor-default disabled:opacity-50';
const SECONDARY_BUTTON = 'inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border border-sky-800 px-5 py-2 text-sm font-semibold text-[#0d5488] transition hover:bg-sky-50 disabled:cursor-default disabled:opacity-45';

function formatElapsed(timeMs) {
  return '00:' + String(Math.floor(timeMs / 1000)).padStart(2, '0');
}

function MicLevel({ db }) {
  const segments = 18;
  const filled = Math.round(segments * Math.max(0, (db + 60) / 60));
  return (
    <div className="mt-3 flex items-center gap-4">
      <div className="flex h-32 w-7 shrink-0 flex-col-reverse gap-0.5" aria-hidden="true">
        {Array.from({ length: segments }, (_, index) => (
          <span
            key={index}
            className={'flex-1 rounded-sm ' + (index < filled ? (index >= segments - 2 ? 'bg-amber-400' : 'bg-teal-500') : 'bg-slate-200')}
          />
        ))}
      </div>
      <div>
        <p className="text-2xl font-bold tabular-nums text-[#0d5488]">{db <= -120 ? '—' : Math.round(db)} <span className="text-xs text-slate-500">dBFS</span></p>
        <p className="mt-1 text-xs text-slate-500">Digital mic level</p>
      </div>
    </div>
  );
}

function ResultSummary({ result }) {
  const { summary, samples, durationMs } = result;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4">
          <h3 className="text-sm font-semibold text-slate-600">Average pitch</h3>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#0d5488]">{summary.averageHz ?? '—'} <span className="text-sm font-semibold">Hz</span></p>
          {summary.minHz !== null && <p className="mt-2 text-xs text-slate-600">Measured range {summary.minHz}–{summary.maxHz} Hz</p>}
        </div>
        <div className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
          <h3 className="text-sm font-semibold text-slate-600">Average mic level</h3>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-teal-800">{summary.averageDbfs ?? '—'} <span className="text-sm font-semibold">dBFS</span></p>
          <p className="mt-2 text-xs text-slate-600">Session length {formatElapsed(durationMs)}</p>
        </div>
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
          <h3 className="text-sm font-semibold text-slate-600">Mic signal score</h3>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-indigo-800">{summary.score ?? '—'} <span className="text-sm font-semibold">/ 100</span></p>
          <p className="mt-2 text-xs text-slate-600">Pitch confidence on voiced audio, adjusted for clipping.</p>
        </div>
      </div>
      {summary.score === null && (
        <p role="status" className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-700">Record a little more speech to get a score you can save.</p>
      )}
      {summary.clippedSamples > 0 && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">The mic signal clipped. Try speaking a little farther from the mic or lowering its input level.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-teal-800">Mic level over time</h3>
          <VoicePitchChart samples={samples} metric="volume" />
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-[#0d5488]">Pitch over time</h3>
          <VoicePitchChart samples={samples} metric="pitch" />
        </section>
      </div>
    </div>
  );
}

function PitchSessionDialog({ initialResult, onClose, onSaved }) {
  const dialog = useRef(null);
  const startedAt = useRef(null);
  const timer = useRef(null);
  const lastSampleTime = useRef(-Infinity);
  const sessionId = useRef(null);
  const saveRequest = useRef(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [samples, setSamples] = useState([]);
  const [display, setDisplay] = useState(EMPTY_FRAME);
  const [durationMs, setDurationMs] = useState(0);
  const [result, setResult] = useState(initialResult);
  const [saving, setSaving] = useState(false);

  const finish = (limitReached = false) => {
    clearTimeout(timer.current);
    const began = startedAt.current;
    startedAt.current = null;
    if (began === null) {
      setStatus('idle');
      return;
    }
    const elapsed = limitReached ? VOICE_PITCH_SESSION_MS : Math.round(performance.now() - began);
    setDurationMs(Math.min(VOICE_PITCH_SESSION_MS, Math.max(1, elapsed, lastSampleTime.current)));
    setStatus('captured');
  };

  useEffect(() => {
    dialog.current.showModal();
    return () => {
      clearTimeout(timer.current);
      saveRequest.current?.abort();
    };
  }, []);

  usePitchCapture(status === 'starting' || status === 'recording', {
    onReady() {
      startedAt.current = performance.now();
      timer.current = setTimeout(() => finish(true), VOICE_PITCH_SESSION_MS);
      setStatus('recording');
    },
    onFrame(frame) {
      if (startedAt.current === null) return;
      const timeMs = Math.min(VOICE_PITCH_SESSION_MS, Math.round(performance.now() - startedAt.current));
      if (timeMs - lastSampleTime.current < 80) return;
      lastSampleTime.current = timeMs;
      setDisplay(frame);
      const sample = {
        timeMs,
        hz: frame.hz,
        dbfs: Math.min(0, Math.round(frame.db)),
        clarity: Math.round(frame.clarity * 100),
        clipped: frame.peak >= 0.99,
      };
      setSamples(previous => [...previous, sample]);
    },
    onError(message) {
      finish();
      setError(message);
    },
    onHidden() {
      if (status === 'starting' || status === 'recording') finish();
    },
  });

  const reset = () => {
    setResult(null);
    setSamples([]);
    setDisplay(EMPTY_FRAME);
    setDurationMs(0);
    setStatus('idle');
    setError('');
  };

  const toggleRecording = () => {
    if (status === 'recording' || status === 'starting') {
      finish();
      return;
    }
    reset();
    lastSampleTime.current = -Infinity;
    sessionId.current = crypto.randomUUID();
    setStatus('starting');
  };

  const analyze = () => {
    if (!samples.length || status !== 'captured') return;
    setError('');
    setResult({ sessionId: sessionId.current, samples, durationMs, summary: summarizeVoicePitch(samples) });
  };

  const save = async () => {
    if (!result || result.savedAt || result.summary.score === null || saveRequest.current) return;
    const request = new AbortController();
    saveRequest.current = request;
    setError('');
    setSaving(true);
    try {
      const saved = await saveVoicePitchResult({ sessionId: result.sessionId, samples: result.samples, durationMs: result.durationMs }, request.signal);
      if (request.signal.aborted) return;
      setResult(saved);
      onSaved(saved);
    } catch (error) {
      if (!request.signal.aborted) setError(error.message || 'Could not save this result. Try again.');
    } finally {
      if (!request.signal.aborted) {
        saveRequest.current = null;
        setSaving(false);
      }
    }
  };

  const recording = status === 'recording';
  const elapsedMs = status === 'captured' ? durationMs : samples.at(-1)?.timeMs || 0;
  const micLabel = recording ? 'Stop Recording' : status === 'starting' ? 'Cancel microphone setup' : status === 'captured' ? 'Record Again' : 'Start Recording';

  return (
    <dialog
      ref={dialog}
      aria-labelledby="pitch-session-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className="m-auto max-h-[92dvh] w-[calc(100%_-_1.25rem)] max-w-[72rem] overflow-y-auto rounded-3xl border border-sky-100 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/55"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-sky-100 bg-white px-5 py-4 sm:px-7">
        <div className="border-l-4 border-teal-500 pl-3">
          <h2 id="pitch-session-title" className="text-xl font-extrabold tracking-tight text-[#0d5488] sm:text-2xl">
            {result ? 'Voice Pitch Analysis Result' : 'Voice Pitch Analysis'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{result ? 'Your microphone measurements from this session.' : 'Read the passage aloud in your normal speaking voice.'}</p>
        </div>
        <button type="button" disabled={saving} onClick={onClose} aria-label="Close pitch session" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-sky-100 text-[#0d5488] hover:bg-sky-50 disabled:opacity-50">
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="space-y-4 p-5 sm:p-7">
        {result ? <ResultSummary result={result} /> : (
          <>
            <p className="rounded-r-2xl border-l-4 border-sky-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700 sm:text-base">{READING_PASSAGE}</p>
            <section className="grid overflow-hidden rounded-2xl border border-sky-100 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <div className="space-y-1.5 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#0d5488]">Acoustic waveform</h3>
                  <span className="shrink-0 rounded-md bg-sky-50 px-2 py-1 text-xs font-bold tabular-nums text-[#0d5488]">{formatElapsed(elapsedMs)} / 00:30</span>
                </div>
                <VoiceWaveform samples={samples} />
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-sky-100 bg-sky-50/50 px-4 py-3 sm:flex-col sm:justify-center sm:border-l sm:border-t-0">
                <span role="status" className="text-xs font-semibold text-slate-600">
                  {recording ? 'Recording' : status === 'starting' ? 'Opening microphone…' : status === 'captured' ? (samples.length ? 'Ready to analyze' : 'No audio captured') : 'Mic is off'}
                </span>
                <button type="button" onClick={toggleRecording} className="group inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0d5488] sm:flex-col">
                  <span className="grid size-10 place-items-center rounded-full bg-[#0d5488] text-white shadow-[0_0_0_5px_#e0f2fe] transition group-hover:bg-[#093e66]">
                    {status === 'starting' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : recording ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Mic className="size-5" aria-hidden="true" />}
                  </span>
                  {micLabel}
                </button>
              </div>
            </section>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,.9fr)]">
              <section className="min-w-0 rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-[#0d5488]">Pitch meter</h3>
                <div className="mx-auto mt-3 w-fit"><PitchDial hz={display.displayHz} /></div>
                <p className="mt-2 text-center text-2xl font-bold tabular-nums text-[#0d5488]">{display.displayHz || '—'} <span className="text-sm font-semibold text-slate-500">Hz</span></p>
              </section>
              <section className="min-w-0 rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-[#0d5488]">Pitch over time</h3>
                <VoicePitchChart samples={samples} metric="pitch" />
              </section>
              <section className="min-w-0 rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-[#0d5488]">Volume meter</h3>
                <MicLevel db={display.db} />
              </section>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </div>

      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-sky-100 bg-white px-5 py-3 sm:px-7">
        {result ? (
          <>
            <button type="button" onClick={reset} disabled={saving} className={SECONDARY_BUTTON}>Retry</button>
            {result.savedAt ? (
              <span role="status" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-teal-50 px-4 text-sm font-semibold text-teal-800"><Check className="size-4" aria-hidden="true" /> Saved</span>
            ) : (
              <button type="button" onClick={save} disabled={saving || result.summary.score === null} className={PRIMARY_BUTTON}>
                {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : 'Save result'}
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>Cancel</button>
            <button type="button" onClick={analyze} disabled={status !== 'captured' || !samples.length} className={PRIMARY_BUTTON}>Analyze</button>
          </>
        )}
      </footer>
    </dialog>
  );
}

export function PitchAnalyzerCard() {
  const [latest, setLatest] = useState(null);
  const [lookup, setLookup] = useState('loading');
  const [dialog, setDialog] = useState(null);
  const lookupRequest = useRef(null);

  const loadLatest = useCallback(() => {
    lookupRequest.current?.abort();
    const request = new AbortController();
    lookupRequest.current = request;
    return fetchLatestVoicePitchResult(request.signal).then(result => {
      if (request.signal.aborted) return;
      setLatest(result);
      setLookup('ready');
    }, () => {
      if (!request.signal.aborted) setLookup('error');
    });
  }, []);

  useEffect(() => {
    void loadLatest();
    return () => lookupRequest.current?.abort();
  }, [loadLatest]);

  const updateLatest = saved => {
    lookupRequest.current?.abort();
    setLatest(saved);
    setLookup('ready');
  };
  const hz = latest?.summary.averageHz ?? 0;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
      <h3 className="mb-3.5 text-sm font-bold text-slate-800">Pitch Analyzer</h3>
      <div className="flex items-center gap-3 sm:gap-5">
        <PitchDial hz={hz} compact />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-extrabold tabular-nums text-[#0d5488]">
            {String(hz).padStart(2, '0')} <span className="text-xs font-bold text-slate-400">HZ</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">{latest ? 'Average pitch from your latest saved result.' : 'Measure your live mic pitch.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog('record')} className="inline-flex min-h-8 cursor-pointer rounded-full bg-[#0d5488] px-4 py-2 text-xs font-bold text-white hover:bg-[#093e66]">
              Start Analysis
            </button>
            <button
              type="button"
              onClick={() => setDialog('view')}
              disabled={!latest}
              className="inline-flex min-h-8 cursor-pointer rounded-full border border-sky-800 px-4 py-2 text-xs font-bold text-[#0d5488] hover:bg-sky-50 disabled:cursor-default disabled:border-slate-200 disabled:text-slate-400"
            >
              View
            </button>
          </div>
        </div>
      </div>
      {lookup === 'error' && (
        <p role="status" className="mt-3 text-xs text-slate-600">
          Saved results could not be loaded. <button type="button" onClick={() => {
            setLookup('loading');
            void loadLatest();
          }} className="cursor-pointer font-semibold text-sky-800 underline">Try again</button>
        </p>
      )}
      {dialog && (
        <PitchSessionDialog initialResult={dialog === 'view' ? latest : null} onClose={() => setDialog(null)} onSaved={updateLatest} />
      )}
    </section>
  );
}
