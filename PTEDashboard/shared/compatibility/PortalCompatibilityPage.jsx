import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Braces, Check, CircleHelp, Cookie, Globe2, Headphones, Mic, Monitor, Puzzle, Square, TriangleAlert } from 'lucide-react';
import { createVoiceRecorderController } from '../../practice-arena/services/audioRecorder';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { usePortal } from '../portalContext';

const SAMPLE_SECONDS = 5;
const RECOMMENDED_WIDTH = 1366;
const RECOMMENDED_HEIGHT = 768;

const TONES = {
  good: { Icon: Check, styles: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' },
  warning: { Icon: TriangleAlert, styles: 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200' },
  neutral: { Icon: CircleHelp, styles: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
};

const RECORD_ERRORS = {
  NotAllowedError: { badge: 'Permission blocked', message: 'Allow the microphone in your browser’s site settings, then try again.' },
  NotFoundError: { badge: 'Microphone missing', message: 'Connect a microphone or select an input in your device settings, then try again.' },
  NotReadableError: { badge: 'Microphone unavailable', message: 'Check your device settings and close any app using the microphone, then try again.' },
};

function checkCookies() {
  const name = 'ninetypte_compat_' + Math.random().toString(36).slice(2);
  const attributes = '; Path=/; SameSite=Lax';
  try {
    document.cookie = name + '=1; Max-Age=30' + attributes;
    const written = document.cookie.split(';').some(cookie => cookie.trim() === name + '=1');
    document.cookie = name + '=; Max-Age=0' + attributes;
    return written;
  } catch {
    return false;
  }
}

function detectedBrowser(userAgent) {
  if (/Edg(?:e|A|iOS)?\//i.test(userAgent)) return 'Microsoft Edge';
  if (/OPR\/|OPiOS\//i.test(userAgent)) return 'Opera';
  if (/SamsungBrowser\//i.test(userAgent)) return 'Samsung Internet';
  if (/Firefox\/|FxiOS\//i.test(userAgent)) return 'Firefox';
  if (/Chrome\/|CriOS\//i.test(userAgent)) return 'Google Chrome';
  if (/Safari\//i.test(userAgent)) return 'Safari';
  return 'Unknown browser';
}

function useSystemCheck() {
  const [cookies, setCookies] = useState(null);
  const [screenSize, setScreenSize] = useState(null);

  useEffect(() => {
    setCookies(checkCookies());
    const readScreen = () => setScreenSize({ width: window.screen.width, height: window.screen.height });
    readScreen();
    window.addEventListener('resize', readScreen);
    return () => window.removeEventListener('resize', readScreen);
  }, []);

  const browser = detectedBrowser(navigator.userAgent);
  const recommendedDisplay = screenSize && screenSize.width >= RECOMMENDED_WIDTH && screenSize.height >= RECOMMENDED_HEIGHT;
  return { cookies, browser, screenSize, recommendedDisplay };
}

function useAudioCheck(canRecord) {
  const [phase, setPhase] = useState('idle');
  const [micStatus, setMicStatus] = useState(null);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [clipUrl, setClipUrl] = useState('');
  const [played, setPlayed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const active = useRef(null);
  const playback = useRef('');

  const cancel = useCallback(() => {
    const session = active.current;
    if (!session) return;
    active.current = null;
    clearInterval(session.timer);
    session.recorder.abort();
  }, []);

  const clearClip = useCallback(() => {
    if (playback.current) URL.revokeObjectURL(playback.current);
    playback.current = '';
  }, []);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (!document.hidden || !active.current || active.current.finishing) return;
      cancel();
      setPhase('idle');
      setElapsed(0);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      cancel();
      clearClip();
    };
  }, [cancel, clearClip]);

  const finish = async (session, interrupted = false) => {
    if (active.current !== session || session.finishing) return;
    session.finishing = true;
    clearInterval(session.timer);
    setElapsed(Math.min(SAMPLE_SECONDS, (performance.now() - session.startedAt) / 1000));
    setPhase('finishing');

    const clip = await session.recorder.stop({ playbackOnly: true });
    if (active.current !== session) {
      if (clip?.objectUrl) URL.revokeObjectURL(clip.objectUrl);
      return;
    }
    active.current = null;
    setPhase('idle');
    if (interrupted) {
      setMicStatus({ label: 'Disconnected', tone: 'warning' });
      setError('The microphone disconnected during recording. Reconnect it and try again.');
    }
    if (clip?.objectUrl) {
      playback.current = clip.objectUrl;
      setClipUrl(clip.objectUrl);
    } else if (!interrupted) {
      setError('No recording was captured. Speak into your microphone and try again.');
    }
  };

  const start = async () => {
    if (!canRecord || active.current) return;
    clearClip();
    setClipUrl('');
    setError('');
    setElapsed(0);
    setPlayed(false);
    setConfirmed(false);
    setMicStatus(null);
    setPhase('requesting');

    const session = {
      recorder: createVoiceRecorderController({
        maxSeconds: SAMPLE_SECONDS,
        playBeep: false,
        onDeadline: () => void finish(session),
      }),
    };
    active.current = session;
    const result = await session.recorder.start();
    if (active.current !== session) return;
    if (!result.active) {
      active.current = null;
      setPhase('idle');
      const failure = RECORD_ERRORS[result.errorName];
      setMicStatus({ label: failure?.badge || 'Unavailable', tone: 'warning' });
      setError(failure?.message || 'The microphone could not start. Check your device and try again.');
      return;
    }

    session.startedAt = performance.now();
    setMicStatus({ label: 'Access confirmed', tone: 'good' });
    setPhase('recording');
    result.audioTrack?.addEventListener('ended', () => void finish(session, true), { once: true });
    session.timer = setInterval(() => {
      setElapsed(Math.min(SAMPLE_SECONDS, (performance.now() - session.startedAt) / 1000));
    }, 100);
  };

  const toggle = () => {
    if (phase === 'requesting') {
      cancel();
      setPhase('idle');
    } else if (phase === 'recording' && active.current) {
      void finish(active.current);
    } else if (phase === 'idle') {
      void start();
    }
  };

  const playbackError = () => {
    clearClip();
    setClipUrl('');
    setPlayed(false);
    setConfirmed(false);
    setError('This recording could not play. Record another sample and try again.');
  };

  return { phase, micStatus, error, elapsed, clipUrl, played, confirmed, setPlayed, setConfirmed, toggle, playbackError };
}

function CompatibilityCard({ title, icon: Icon, color, label, tone = 'neutral', children }) {
  const { Icon: StatusIcon, styles } = TONES[tone];
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#192231] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className={'grid size-10 shrink-0 place-items-center rounded-xl ' + color}>
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <span className={'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ' + styles} role="status">
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" /> {label}
        </span>
      </div>
      <h3 className="mt-3 font-extrabold tracking-tight">{title}</h3>
      <div className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
    </section>
  );
}

function AudioCards() {
  const canRecord = typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof window.MediaRecorder === 'function';
  const audio = useAudioCheck(canRecord);
  const recording = audio.phase === 'recording';
  const requesting = audio.phase === 'requesting';
  const finishing = audio.phase === 'finishing';
  const micStatus = audio.micStatus ?? (
    canRecord ? { label: requesting ? 'Waiting for permission' : 'Not tested', tone: 'neutral' }
      : { label: 'Unavailable', tone: 'warning' }
  );
  const action = recording ? 'Stop' : requesting ? 'Cancel' : finishing ? 'Preparing audio…' : audio.clipUrl ? 'Record again' : 'Record';
  const playbackStatus = !canRecord ? 'Unavailable' : audio.confirmed ? 'Speaker confirmed'
    : audio.clipUrl ? 'Ready to play' : recording ? 'Recording' : 'Ready to test';

  return (
    <>
      <CompatibilityCard
        title="Microphone status" icon={Mic} color="bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200"
        label={micStatus.label} tone={micStatus.tone}
      >
        <p>{micStatus.tone === 'good' ? 'Your browser was able to use your microphone.'
          : canRecord ? 'Use the audio test to check microphone access.'
            : 'Open NinetyPTE over HTTPS in a browser with microphone recording.'}</p>
      </CompatibilityCard>

      <CompatibilityCard
        title="Microphone and speaker test" icon={Headphones} color="bg-[#d7f3ef] text-[#11675e] dark:bg-teal-950 dark:text-teal-200"
        label={playbackStatus} tone={audio.confirmed ? 'good' : canRecord ? 'neutral' : 'warning'}
      >
        <p>Record up to five seconds, then play the sample through your speakers or headphones.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={audio.toggle}
            disabled={finishing || !canRecord}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0d616a] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#084b53] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-300"
          >
            {recording ? <Square className="size-3.5" aria-hidden="true" /> : <Mic className="size-3.5" aria-hidden="true" />} {action}
          </button>
          <span aria-hidden="true" className="text-xs font-semibold tabular-nums">{audio.elapsed.toFixed(1)} / {SAMPLE_SECONDS}s</span>
          <progress
            aria-label="Recording time"
            max={SAMPLE_SECONDS}
            value={audio.elapsed}
            className="min-w-16 flex-1 overflow-hidden rounded-full accent-teal-700 dark:accent-teal-300"
          />
        </div>
        {audio.clipUrl && (
          <div className="mt-3 space-y-2">
            <audio
              className="w-full max-w-full" controls preload="metadata" src={audio.clipUrl} aria-label="Play your microphone sample"
              onPlaying={() => audio.setPlayed(true)} onError={audio.playbackError}
            />
            {audio.played && !audio.confirmed && (
              <button type="button" onClick={() => audio.setConfirmed(true)} className="cursor-pointer text-sm font-bold text-[#0d636c] underline dark:text-teal-300">
                I heard the sample
              </button>
            )}
          </div>
        )}
        {audio.error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700 dark:text-rose-300">{audio.error}</p>}
      </CompatibilityCard>
    </>
  );
}

export default function PortalCompatibilityPage({ track }) {
  const { portalMode, setPortalMode, portalDarkMode } = usePortal();
  const { cookies, browser, screenSize, recommendedDisplay } = useSystemCheck();
  const isChrome = browser === 'Google Chrome';

  useEffect(() => {
    if (portalMode !== track) setPortalMode(track);
  }, [portalMode, setPortalMode, track]);

  return (
    <div className={'flex min-h-screen flex-col ' + (portalDarkMode ? 'bg-[#0d121b] text-slate-100' : 'bg-[#f4f7fb] text-slate-900')}>
      <PTEDashboardHeader />
      <main className="mx-auto w-full max-w-[1160px] flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#dcefeb] text-[#0d636c] dark:bg-teal-950 dark:text-teal-200">
              <Puzzle className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Compatibility</h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">Check your browser, display and audio before starting a mock test.</p>
            </div>
          </div>
          <Link
            to={track === 'core' ? '/v1/core/dashboard' : '/dashboard'}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-[#0d636c] hover:underline dark:text-teal-300"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to dashboard
          </Link>
        </div>

        <section aria-labelledby="system-check" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#141b27]">
          <div className="flex items-center gap-3 bg-[#163653] px-5 py-4 text-white sm:px-7">
            <Monitor aria-hidden="true" className="size-5 text-teal-200" />
            <h2 id="system-check" className="text-base font-bold">System check</h2>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-6 lg:grid-cols-3">
            <CompatibilityCard
              title="Cookies" icon={Cookie} color="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
              label={cookies === null ? 'Checking' : cookies ? 'Enabled' : 'Blocked'}
              tone={cookies === null ? 'neutral' : cookies ? 'good' : 'warning'}
            >
              <p>{cookies === null ? 'Checking cookies for this site.' : cookies ? 'This site can use cookies to keep you signed in.' : 'Enable cookies for NinetyPTE in your browser settings.'}</p>
            </CompatibilityCard>

            <CompatibilityCard
              title="JavaScript" icon={Braces} color="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"
              label="Enabled" tone="good"
            >
              <p>Your browser is running the interactive tests.</p>
            </CompatibilityCard>

            <CompatibilityCard
              title="Browser" icon={Globe2} color="bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
              label={isChrome ? 'Recommended' : 'Detected'} tone={isChrome ? 'good' : 'neutral'}
            >
              <p className="font-semibold text-slate-800 dark:text-slate-100">{browser}</p>
              {!isChrome && <p>NinetyPTE recommends Google Chrome for mock tests.</p>}
            </CompatibilityCard>

            <CompatibilityCard
              title="Screen resolution" icon={Monitor} color="bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
              label={screenSize ? recommendedDisplay ? 'Recommended size' : 'Below suggested size' : 'Checking'}
              tone={screenSize ? recommendedDisplay ? 'good' : 'warning' : 'neutral'}
            >
              {screenSize && <p className="font-semibold text-slate-800 dark:text-slate-100">{screenSize.width} × {screenSize.height}</p>}
              <p>Suggested desktop size is {RECOMMENDED_WIDTH} × {RECOMMENDED_HEIGHT} or larger.</p>
            </CompatibilityCard>

            <AudioCards />
          </div>
        </section>
      </main>
      <PTEDashboardTealFooter />
    </div>
  );
}
