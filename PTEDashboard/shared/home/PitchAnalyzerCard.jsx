import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AudioLines, BookOpen, Check, Loader2, Mic, Square, X } from 'lucide-react';
import {
  MAX_VOICE_PITCH_HZ,
  MIN_VOICE_PITCH_HZ,
  VOICE_PITCH_SESSION_MS,
  summarizeVoicePitch,
} from '../../../backend/shared/voicePitch.js';
import { fetchLatestVoicePitchResult, saveVoicePitchResult } from '../../practice-arena/services/voicePitchApi';
import { subscribeDashboardMic } from './dashboardMicrophone';
import { PITCH_BANDS, VoicePitchChart, VoiceWaveform } from './VoicePitchCharts';
import './voicePitch.css';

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

const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const VOLUME_GUIDE = [
  { label: 'Quiet', range: 'Below −45 dBFS' },
  { label: 'Usable', range: '−45 to −12 dBFS' },
  { label: 'Loud', range: 'Above −12 dBFS' },
];
const LEVEL_TICKS = [0, -12, -24, -36, -48, -60];
const DIAL_TICKS = 33;

function PitchDial({ hz, compact = false }) {
  const ratio = Math.max(0, Math.min(1, (hz - MIN_VOICE_PITCH_HZ) / (MAX_VOICE_PITCH_HZ - MIN_VOICE_PITCH_HZ)));
  return (
    <div className={compact ? 'vp-dial vp-dial-compact' : 'vp-dial'} aria-hidden="true">
      {Array.from({ length: DIAL_TICKS }, (_, index) => {
        const position = index / (DIAL_TICKS - 1);
        const tickHz = MIN_VOICE_PITCH_HZ + position * (MAX_VOICE_PITCH_HZ - MIN_VOICE_PITCH_HZ);
        const band = PITCH_BANDS.find(({ max }) => tickHz < max) ?? PITCH_BANDS.at(-1);
        return <span key={index} className="vp-dial-tick" style={{ '--vp-angle': (position * 180 - 90) + 'deg', '--vp-tick-color': band.color }} />;
      })}
      <span className="vp-dial-needle" style={{ '--vp-angle': (ratio * 180 - 90) + 'deg' }} />
      <span className="vp-dial-hub" />
    </div>
  );
}

function pitchNote(hz) {
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  return NOTE_NAMES[midi % NOTE_NAMES.length] + (Math.floor(midi / 12) - 1);
}

function formatElapsed(timeMs) {
  return '00:' + String(Math.floor(timeMs / 1000)).padStart(2, '0');
}

function PitchRangeKey() {
  return (
    <ul className="vp-key" aria-label="Pitch bands in hertz">
      {PITCH_BANDS.map(({ label, min, max, color }) => (
        <li key={label} style={{ '--vp-key-color': color }}>
          <span>{label}</span>
          <strong>{min}–{max} Hz</strong>
        </li>
      ))}
    </ul>
  );
}

function MicLevel({ db }) {
  const segments = 25;
  const filled = Math.round(segments * Math.max(0, Math.min(1, (db + 60) / 60)));
  return (
    <div className="vp-level">
      <div className="vp-level-scale" aria-hidden="true">
        <div className="vp-level-segments">
          {Array.from({ length: segments }, (_, index) => (
            <span key={index} data-lit={index < filled} data-top={index >= segments - 5} />
          ))}
        </div>
        <div className="vp-level-ticks">
          {LEVEL_TICKS.map(value => <span key={value}>{value}</span>)}
        </div>
      </div>
      <div className="vp-level-reading">
        <p className="vp-reading">{db <= -120 ? '—' : Math.round(db)} <span>dBFS</span></p>
        <dl className="vp-level-guide">
          {VOLUME_GUIDE.map(({ label, range }) => (
            <div key={label}><dt>{label}</dt><dd>{range}</dd></div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function ChartPanel({ samples, metric, live = false }) {
  const isPitch = metric === 'pitch';
  return (
    <section className={'vp-panel vp-chart-panel' + (live ? ' vp-chart-live' : '')}>
      <div className="vp-chart-heading">
        <div>
          <h3>{isPitch ? 'Pitch graph' : 'Volume graph'}</h3>
          <p>{isPitch ? 'Fundamental frequency over time' : 'Digital microphone level over time'}</p>
        </div>
        <span className={'vp-series' + (isPitch ? '' : ' vp-series-volume')}>Your voice</span>
      </div>
      <VoicePitchChart samples={samples} metric={metric} />
      {isPitch && <PitchRangeKey />}
    </section>
  );
}

function ResultSummary({ result }) {
  const { summary, samples, durationMs } = result;
  const enoughSpeech = summary.score !== null;
  return (
    <>
      <div className="vp-result-overview">
        <div className="vp-result-metrics">
          <section className="vp-result-metric vp-result-pitch">
            <h3>Average pitch</h3>
            <p className="vp-reading">{summary.averageHz ?? '—'} <span>Hz</span></p>
            <p>{summary.minHz !== null ? 'Measured range ' + summary.minHz + '–' + summary.maxHz + ' Hz' : 'Pitch unavailable'}</p>
          </section>
          <section className="vp-result-metric vp-result-volume">
            <h3>Average volume</h3>
            <p className="vp-reading">{summary.averageDbfs ?? '—'} <span>dBFS</span></p>
            <p>Session length {formatElapsed(durationMs)}</p>
          </section>
          <section className="vp-result-guide">
            <h3>Pitch ranges</h3>
            <PitchRangeKey />
          </section>
          <section className="vp-result-guide">
            <h3>Volume ranges</h3>
            <dl className="vp-volume-ranges">
              {VOLUME_GUIDE.map(({ label, range }) => (
                <div key={label}><dt>{label}</dt><dd>{range}</dd></div>
              ))}
            </dl>
          </section>
        </div>
        <section className="vp-result-signal">
          <div className="vp-result-signal-icon"><AudioLines aria-hidden="true" /></div>
          <h3>Mic signal score</h3>
          <p className="vp-reading">{summary.score ?? '—'} <span>/ 100</span></p>
          <p>{enoughSpeech ? 'Based on pitch confidence and clipping during voiced audio.' : 'Record a little more speech to get a score you can save.'}</p>
          {summary.clippedSamples > 0 && <p className="vp-clipping">Your audio clipped. Try lowering the input level or moving farther from the mic.</p>}
        </section>
      </div>
      <div className="vp-result-graphs">
        <ChartPanel samples={samples} metric="volume" />
        <ChartPanel samples={samples} metric="pitch" />
      </div>
    </>
  );
}

function PitchSessionDialog({ initialResult, onClose, onSaved }) {
  const dialog = useRef(null);
  const scrollBody = useRef(null);
  const title = useRef(null);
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
  const micStatus = {
    idle: 'Ready to record',
    starting: 'Opening microphone',
    recording: 'Recording',
    captured: samples.length ? 'Ready to analyze' : 'No audio captured',
  }[status];

  const showingResult = result !== null;
  useEffect(() => {
    scrollBody.current?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [showingResult]);

  return (
    <dialog
      ref={dialog}
      className="vp-dialog"
      aria-labelledby="pitch-session-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="vp-dialog-frame">
        <header className="vp-dialog-header">
          <div className="vp-header-icon"><AudioLines aria-hidden="true" /></div>
          <div className="vp-header-text">
            <h2 id="pitch-session-title" tabIndex={-1} ref={title}>
              {result ? 'Voice Pitch Analysis Result' : 'Voice Pitch Analysis'}
            </h2>
            <p>{result ? 'Review your pitch, volume and microphone signal.' : 'Read the passage aloud in your normal speaking voice.'}</p>
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Close pitch session" className="vp-close">
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="vp-dialog-body" ref={scrollBody}>
          {result ? <ResultSummary result={result} /> : (
            <>
              <div className="vp-passage">
                <BookOpen aria-hidden="true" />
                <p>{READING_PASSAGE}</p>
              </div>
              <section className="vp-panel vp-capture">
                <div className="vp-waveform-panel">
                  <div className="vp-waveform-heading">
                    <h3>Acoustic waveform</h3>
                    <span className="vp-timer" aria-label={'Elapsed ' + formatElapsed(elapsedMs) + ' of 30 seconds'}>
                      <strong>{formatElapsed(elapsedMs)}</strong><span aria-hidden="true"> / 00:30</span>
                    </span>
                  </div>
                  <VoiceWaveform samples={samples} />
                  <progress className="vp-progress" aria-label="Recording progress" value={elapsedMs} max={VOICE_PITCH_SESSION_MS} />
                </div>
                <div className="vp-record-controls">
                  <span className="vp-mic-status" data-recording={recording} role="status">{micStatus}</span>
                  <button type="button" onClick={toggleRecording} className="vp-record-button" data-recording={recording}>
                    <span className="vp-record-icon">
                      {status === 'starting' ? <Loader2 className="animate-spin" aria-hidden="true" /> : recording ? <Square fill="currentColor" aria-hidden="true" /> : <Mic aria-hidden="true" />}
                    </span>
                    <span>{micLabel}</span>
                  </button>
                </div>
              </section>
              <div className="vp-monitor">
                <section className="vp-panel vp-pitch-panel">
                  <h3>Pitch meter</h3>
                  <p>Live voice frequency</p>
                  <div className="vp-pitch-reading">
                    <PitchDial hz={display.displayHz} />
                    <p className="vp-reading">{display.displayHz || '—'} <span>Hz</span></p>
                    {display.displayHz > 0 && <span className="vp-note">Note {pitchNote(display.displayHz)}</span>}
                  </div>
                  <PitchRangeKey />
                </section>
                <ChartPanel samples={samples} metric="pitch" live />
                <section className="vp-panel vp-volume-panel">
                  <h3>Volume meter</h3>
                  <p>Digital microphone level</p>
                  <MicLevel db={display.db} />
                </section>
              </div>
            </>
          )}
          {error && <p role="alert" className="vp-error">{error}</p>}
        </div>

        <footer className="vp-dialog-footer">
          {result ? (
            <>
              <button type="button" onClick={reset} disabled={saving} className="vp-button vp-button-secondary">Retry</button>
              {result.savedAt ? (
                <span role="status" className="vp-saved"><Check aria-hidden="true" /> Saved</span>
              ) : (
                <button type="button" onClick={save} disabled={saving || result.summary.score === null} className="vp-button vp-button-primary">
                  {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {saving ? 'Saving…' : 'Save'}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={onClose} className="vp-button vp-button-secondary">Cancel</button>
              <button type="button" onClick={analyze} disabled={status !== 'captured' || !samples.length} className="vp-button vp-button-primary">Analyze</button>
            </>
          )}
        </footer>
      </div>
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
    <section className="vp-card">
      <h3>Pitch Analyzer</h3>
      <div className="vp-card-body">
        <div className="vp-card-dial">
          <PitchDial hz={hz} compact />
        </div>
        <div className="vp-card-summary">
          <p className="vp-reading">{hz || '—'} <span>Hz</span></p>
          <p>{latest ? 'Latest saved average' : 'Measure your pitch live.'}</p>
          <div className="vp-card-actions">
            <button type="button" onClick={() => setDialog('record')} className="vp-button vp-button-primary">
              Start Analysis
            </button>
            <button type="button" onClick={() => setDialog('view')} disabled={!latest} className="vp-button vp-button-secondary">
              View
            </button>
          </div>
        </div>
      </div>
      {lookup === 'error' && (
        <p role="status" className="vp-error">
          Saved results could not be loaded. <button type="button" onClick={() => {
            setLookup('loading');
            void loadLatest();
          }}>Try again</button>
        </p>
      )}
      {dialog && (
        <PitchSessionDialog initialResult={dialog === 'view' ? latest : null} onClose={() => setDialog(null)} onSaved={updateLatest} />
      )}
    </section>
  );
}
