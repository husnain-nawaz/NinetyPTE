import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Info, Loader2, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { analyzeDictationResponse } from '../../../backend/modules/question-bank/writeFromDictation';
import { createVoiceRecorderController } from '../../practice-arena/services/audioRecorder';
import { getDashboardMicTrack, subscribeDashboardMic } from './dashboardMicrophone';

const PLAYBACK_TEST_SECONDS = 5;
const LISTENING_SENTENCES = [
  'The library will extend its opening hours during the examination period.',
  'Researchers compare coastal temperatures before publishing their findings.',
  'Please read the safety instructions before using the laboratory equipment.',
  'The student council meets every Thursday to discuss campus events.',
  'Renewable energy can reduce the demand for imported fossil fuels.',
  'Visitors can borrow a map at the entrance to the museum.',
  'Regular practice helps students respond more confidently under pressure.',
  'The transport committee proposed a second bus route for the city.',
];


function startLiveSpeechRecognition(SpeechRecognition, { onListening, onTranscript, onUnavailable, onStopped }) {
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.continuous = true;
  recognition.interimResults = true;

  let keepListening = true;
  let captureStarted = false;
  let sourceTrack = getDashboardMicTrack();
  let captureFailed = false;
  let retriedCapture = false;
  let releaseRecoveryMic;
  let completedTranscript = '';
  let transcript = '';

  const markUnavailable = (error) => {
    if (!keepListening) return;
    keepListening = false;
    releaseRecoveryMic?.();
    const message = error === 'not-allowed' || error === 'service-not-allowed'
      ? 'Allow microphone and speech recognition access, then click the mic again.'
      : error === 'audio-capture'
        ? 'No microphone audio is available. Check your mic and retry.'
        : error === 'network'
          ? 'Could not connect to your browser’s speech recognition service. Click the mic to retry.'
        : 'Live transcription is unavailable. Click the mic to retry.';
    onUnavailable(message, error);
  };

  const start = () => {
    captureStarted = false;
    if (sourceTrack?.readyState === 'live') recognition.start(sourceTrack);
    else {
      sourceTrack = null;
      recognition.start();
    }
  };

  const restart = (track) => {
    if (!keepListening) return;
    sourceTrack = track;
    try {
      start();
    } catch (error) {
      markUnavailable(error.name);
    }
  };

  const recoverCapture = () => {
    retriedCapture = true;
    captureFailed = false;
    if (sourceTrack) {
      restart(null);
    } else {
      releaseRecoveryMic = subscribeDashboardMic({
        onReady: track => queueMicrotask(() => restart(track)),
        onFrame() {},
        onError: () => markUnavailable('audio-capture'),
      });
    }
  };

  recognition.onaudiostart = () => {
    captureStarted = true;
    if (keepListening) onListening();
  };

  recognition.onresult = ({ results }) => {
    // Each event includes the current interim words, which can be revised or removed.
    const segments = Array.from(results, (result) => result[0].transcript.trim());
    transcript = [completedTranscript, ...segments].filter(Boolean).join(' ');
    onTranscript(transcript);
  };

  recognition.onerror = ({ error }) => {
    if (error === 'audio-capture' && !retriedCapture) captureFailed = true;
    else if (error !== 'no-speech') markUnavailable(error);
  };

  recognition.onend = () => {
    if (!keepListening) {
      releaseRecoveryMic?.();
      onStopped();
      return;
    }
    completedTranscript = transcript;
    if (captureFailed) {
      recoverCapture();
      return;
    }
    if (!captureStarted) {
      markUnavailable();
      return;
    }
    restart(sourceTrack);
  };

  start();
  return {
    stop() {
      keepListening = false;
      recognition.stop();
      if (!captureStarted) releaseRecoveryMic?.();
    },
    abort() {
      keepListening = false;
      recognition.onresult = null;
      recognition.abort();
      releaseRecoveryMic?.();
    },
  };
}



const RESPONSE_FIELD = 'w-full rounded-full border border-slate-200 px-3.5 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none sm:text-sm';

function AudioTestButton({ label, icon: Icon = Mic, busy = false, active = false, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`grid size-20 shrink-0 cursor-pointer place-items-center rounded-full border text-[#634ce6] transition hover:border-indigo-300 disabled:cursor-default disabled:opacity-60 sm:size-24 ${
        active ? 'border-[#634ce6] bg-[#efeafd]' : 'border-indigo-100 bg-[#faf9ff]'
      }`}
    >
      <span className="grid size-12 place-items-center rounded-full border border-indigo-200 sm:size-14">
        {busy ? <Loader2 className="size-6 animate-spin" aria-hidden="true" />
          : active ? <Square className="size-5 fill-current" aria-hidden="true" />
            : <Icon className="size-6" aria-hidden="true" />}
      </span>
    </button>
  );
}

function ResetButton({ onClick, children = 'Refresh' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-indigo-300 px-4 py-1.5 text-xs font-semibold text-[#634ce6] transition hover:bg-indigo-50"
    >
      <RotateCcw className="size-3.5" aria-hidden="true" />
      {children}
    </button>
  );
}

function MicPlaybackTest({ onRetryLive }) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');
  const recording = useRef(null);
  const playbackUrl = useRef('');

  const reset = useCallback(() => {
    recording.current?.recorder.abort();
    recording.current = null;
    if (playbackUrl.current) URL.revokeObjectURL(playbackUrl.current);
    playbackUrl.current = '';
  }, []);

  useEffect(() => {
    const stopOnHide = () => {
      if (!document.hidden) return;
      reset();
      setStatus('idle');
      setRecordingUrl('');
    };
    document.addEventListener('visibilitychange', stopOnHide);
    return () => {
      document.removeEventListener('visibilitychange', stopOnHide);
      reset();
    };
  }, [reset]);

  const finish = async session => {
    if (session.finishing || recording.current !== session) return;
    session.finishing = true;
    setStatus('finishing');
    const result = await session.recorder.stop({ playbackOnly: true });
    if (recording.current !== session) {
      if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
      return;
    }
    recording.current = null;
    setStatus('idle');
    if (result?.objectUrl) {
      playbackUrl.current = result.objectUrl;
      setRecordingUrl(result.objectUrl);
    } else {
      setError('No recording was captured. Try the microphone again.');
    }
  };

  const handleMic = async () => {
    if (recording.current) {
      if (status === 'recording') void finish(recording.current);
      return;
    }
    if (typeof MediaRecorder !== 'function' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is unavailable in this browser.');
      return;
    }
    reset();
    setRecordingUrl('');
    setError('');
    setStatus('starting');
    const session = { finishing: false };
    session.recorder = createVoiceRecorderController({
      maxSeconds: PLAYBACK_TEST_SECONDS,
      playBeep: false,
      onDeadline: () => void finish(session),
    });
    recording.current = session;
    const result = await session.recorder.start();
    if (recording.current !== session) return;
    if (!result.active) {
      recording.current = null;
      setStatus('idle');
      setError('Allow microphone access and try again.');
      return;
    }
    setStatus('recording');
  };

  const handleReset = () => {
    reset();
    setRecordingUrl('');
    setError('');
    setStatus('idle');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <AudioTestButton
          label={status === 'recording' ? 'Stop mic recording' : 'Record microphone check'}
          active={status === 'recording'}
          busy={status === 'starting' || status === 'finishing'}
          disabled={status === 'starting' || status === 'finishing'}
          onClick={handleMic}
        />
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-bold text-slate-800">Mic playback check</p>
          <p className="text-xs text-slate-500" role="status">
            {status === 'starting' ? 'Starting microphone…'
              : status === 'recording' ? 'Recording up to 5 seconds…'
                : status === 'finishing' ? 'Preparing playback…'
                  : recordingUrl ? 'Play the recording to hear your microphone.' : 'Record up to 5 seconds, then play it back.'}
          </p>
        </div>
      </div>
      {recordingUrl && <audio src={recordingUrl} controls className="w-full" aria-label="Play microphone recording" />}
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <ResetButton onClick={handleReset} />
        {onRetryLive && (
          <button type="button" onClick={onRetryLive} className="text-xs font-semibold text-indigo-700 underline">
            Try live captions again
          </button>
        )}
      </div>
    </div>
  );
}

function LiveSpeechTest() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [status, setStatus] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const [usePlayback, setUsePlayback] = useState(false);
  const activeSpeech = useRef(null);
  const field = useRef(null);

  const cancel = useCallback(() => {
    const session = activeSpeech.current;
    if (!session) return;
    activeSpeech.current = null;
    clearTimeout(session.finishTimeout);
    session.recognition?.abort();
    session.releaseMic?.();
  }, []);

  useEffect(() => {
    const stopOnHide = () => {
      if (!document.hidden) return;
      cancel();
      setStatus('idle');
    };
    document.addEventListener('visibilitychange', stopOnHide);
    return () => {
      document.removeEventListener('visibilitychange', stopOnHide);
      cancel();
    };
  }, [cancel]);

  useEffect(() => {
    if (field.current) field.current.scrollLeft = field.current.scrollWidth;
  }, [transcript]);

  const showPlayback = () => {
    cancel();
    setStatus('idle');
    setUsePlayback(true);
  };

  const handleMic = () => {
    const current = activeSpeech.current;
    if (current && status !== 'idle') {
      setStatus('idle');
      if (current.recognition) {
        current.finishTimeout = setTimeout(cancel, 1800);
        current.recognition.stop();
      } else {
        cancel();
      }
      return;
    }
    if (!SpeechRecognition) return;

    cancel();
    setTranscript('');
    setError('');
    setStatus('starting');
    const session = {};
    activeSpeech.current = session;

    const fail = (message, reason) => {
      if (activeSpeech.current !== session) return;
      cancel();
      setStatus('idle');
      setError(message);
      if (reason !== 'not-allowed') setUsePlayback(true);
    };

    const start = () => {
      if (activeSpeech.current !== session) return;
      try {
        session.recognition = startLiveSpeechRecognition(SpeechRecognition, {
          onListening: () => setStatus('listening'),
          onTranscript: text => {
            if (activeSpeech.current === session) setTranscript(text);
          },
          onUnavailable: fail,
          onStopped: () => {
            if (activeSpeech.current === session) cancel();
          },
        });
      } catch (error) {
        const denied = error.name === 'NotAllowedError';
        fail(denied ? 'Allow microphone access, then try again.' : 'Live captions could not start.', denied ? 'not-allowed' : error.name);
      }
    };

    // Current track-capable browsers can use the same capture as the pitch meter.
    if (window.SpeechRecognition || getDashboardMicTrack()) {
      session.releaseMic = subscribeDashboardMic({
        onReady: () => queueMicrotask(start),
        onError: message => fail(message, 'not-allowed'),
      });
    } else {
      start();
    }
  };

  if (!SpeechRecognition || usePlayback) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">{error || 'Live captions are unavailable here. Try a mic recording instead.'}</p>
        {transcript && <p className="break-words text-sm text-slate-700">{transcript}</p>}
        <MicPlaybackTest onRetryLive={SpeechRecognition ? () => {
          setError('');
          setUsePlayback(false);
        } : undefined} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        <AudioTestButton
          label={status === 'idle' ? 'Start speech test' : 'Stop speech test'}
          busy={status === 'starting'}
          active={status === 'listening'}
          onClick={handleMic}
        />
        <div className="min-w-0 flex-1 space-y-2.5">
          <p role="status" className="flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{status === 'listening' ? 'Listening for English…' : status === 'starting' ? 'Starting microphone…' : 'Click the mic and speak English.'}</span>
          </p>
          <input
            ref={field}
            aria-label="Live speech transcript"
            value={transcript}
            readOnly
            placeholder="Live transcript..."
            className={RESPONSE_FIELD}
          />
          <div className="flex flex-wrap items-center gap-2">
            <ResetButton onClick={() => {
              cancel();
              setStatus('idle');
              setTranscript('');
              setError('');
            }} />
            {status === 'idle' && error && (
              <button type="button" onClick={showPlayback} className="text-xs font-semibold text-indigo-700 underline">
                Record and play back
              </button>
            )}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="mt-2.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

function ListeningTest() {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * LISTENING_SENTENCES.length));
  const [response, setResponse] = useState('');
  const [played, setPlayed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const utterance = useRef(null);
  const sentence = LISTENING_SENTENCES[index];

  const stop = useCallback(() => {
    if (!utterance.current) return;
    utterance.current = null;
    window.speechSynthesis.cancel();
  }, []);

  useEffect(() => stop, [stop]);

  const play = () => {
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance !== 'function') {
      setError('Your browser cannot play the listening sentence.');
      return;
    }
    const speech = new SpeechSynthesisUtterance(sentence);
    speech.lang = 'en-US';
    const englishVoice = synth.getVoices().find(voice => voice.localService && voice.lang === speech.lang);
    if (englishVoice) speech.voice = englishVoice;
    speech.rate = 0.92;
    const finish = failed => {
      if (utterance.current !== speech) return;
      utterance.current = null;
      setPlaying(false);
      if (failed) setError('The browser could not play the sentence.');
    };
    speech.onstart = () => {
      if (utterance.current === speech) setPlayed(true);
    };
    speech.onend = () => finish(false);
    speech.onerror = () => finish(true);
    setError('');
    setPlaying(true);
    utterance.current = speech;
    synth.speak(speech);
  };

  const check = event => {
    event.preventDefault();
    if (!played || playing || !response.trim()) return;
    setResult(analyzeDictationResponse(sentence, response));
  };
  const reset = () => {
    stop();
    setIndex(value => (value + 1) % LISTENING_SENTENCES.length);
    setResponse('');
    setPlayed(false);
    setPlaying(false);
    setResult(null);
    setError('');
  };

  return (
    <form onSubmit={check} className="space-y-3">
      <div className="flex items-center gap-4">
        <AudioTestButton
          onClick={play}
          label={playing ? 'Stop listening audio' : 'Play listening test audio'}
          icon={Volume2}
          active={playing}
        />
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>Play the English sentence and type what you hear.</span>
          </p>
          <input
            aria-label="Listening test response"
            value={response}
            onChange={event => {
              setResponse(event.target.value);
              setResult(null);
            }}
            maxLength={400}
            placeholder="Type what you heard..."
            className={RESPONSE_FIELD}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!played || playing || !response.trim()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#634ce6] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#523bc9] disabled:opacity-50"
            >
              <Check className="size-3.5" aria-hidden="true" /> Check
            </button>
            <ResetButton onClick={reset}>New Audio</ResetButton>
          </div>
        </div>
      </div>
      {result && (
        <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-600" role="status">
          <p className="font-bold text-indigo-800">{result.matchedCount} of {result.totalWords} words matched in order</p>
          <p>{sentence}</p>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
    </form>
  );
}

export function SpeechListeningTestCard() {
  const [mode, setMode] = useState('speech');
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
      <div className="mb-4 grid grid-cols-2 rounded-full border border-slate-200 p-1">
        {[['speech', 'Speech Test'], ['listening', 'Listening Test']].map(([value, name]) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={'cursor-pointer rounded-full py-2 text-xs font-bold transition sm:text-sm ' + (mode === value
              ? 'bg-[#634ce6] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50')}
          >
            {name}
          </button>
        ))}
      </div>
      {mode === 'speech' ? <LiveSpeechTest /> : <ListeningTest />}
    </div>
  );
}
