import { useCallback, useEffect, useRef, useState } from 'react';
import { createVoiceRecorderController } from '../../practice-arena/services/audioRecorder';
import MicStatusIndicator from './MicStatusIndicator';

const speakingTiming = {
  'read-aloud': [35, 35],
  'describe-image': [25, 40],
  'repeat-sentence': [0, 15],
  'answer-short-question': [0, 10],
  'retell-lecture': [10, 40],
  'respond-to-a-situation': [10, 40],
  'summarize-group-discussion': [10, 120],
};

export default function PublishedMockRecorder({ taskSlug, ready, secondsLeft, response, onChange, onBusy, disabled, darkMode }) {
  const [prepSeconds, recordSeconds] = speakingTiming[taskSlug] ?? [10, 40];
  const [phase, setPhase] = useState(() => response.audioBase64 || response.recordingUrl ? 'complete' : 'prep');
  const [prepLeft, setPrepLeft] = useState(prepSeconds);
  const [recordingEnd, setRecordingEnd] = useState(0);
  const [recordingLeft, setRecordingLeft] = useState(recordSeconds);
  const [waveTick, setWaveTick] = useState(0);
  const [error, setError] = useState('');
  const active = useRef(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.abort();
      active.current = null;
    };
  }, []);

  const stop = useCallback(async () => {
    const recorder = active.current;
    if (!recorder) return;
    active.current = null;
    setPhase('encoding');
    try {
      const result = await recorder.stop();
      if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
      if (!mounted.current) return;
      if (!result?.audioBase64) {
        setError('No audio was captured. Check your microphone and try again.');
        setPhase('failed');
        return;
      }
      onChange({ audioBase64: result.audioBase64, audioMimeType: result.mimeType, durationSeconds: result.durationSeconds });
      setPhase('complete');
    } catch {
      if (mounted.current) {
        setError('The recording could not be prepared. Try recording again.');
        setPhase('failed');
      }
    } finally {
      if (mounted.current) onBusy(false);
    }
  }, [onBusy, onChange]);

  const start = useCallback(async () => {
    if (disabled || !ready || active.current) return;
    const available = secondsLeft === null ? recordSeconds : Math.min(recordSeconds, secondsLeft - 3);
    if (available < 1) return;
    setError('');
    setRecordingLeft(available);
    setPhase('loading');
    onBusy(true);
    const recorder = createVoiceRecorderController({ maxSeconds: available, onDeadline: stop });
    active.current = recorder;
    const result = await recorder.start();
    if (!mounted.current || active.current !== recorder) return;
    if (result.active) {
      setRecordingEnd(Date.now() + available * 1000);
      setPhase('recording');
    } else {
      active.current = null;
      setError('Microphone access is required to record your response.');
      setPhase('failed');
      onBusy(false);
    }
  }, [disabled, ready, secondsLeft, recordSeconds, onBusy, stop]);

  useEffect(() => {
    if (!ready || phase !== 'prep' || !prepSeconds) return;
    const end = Date.now() + prepSeconds * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setPrepLeft(remaining);
      if (!remaining) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [phase, ready, prepSeconds]);

  useEffect(() => {
    if (phase === 'prep' && ready && prepLeft === 0) void start();
  }, [phase, ready, prepLeft, start]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      setRecordingLeft(Math.max(0, Math.ceil((recordingEnd - Date.now()) / 1000)));
      setWaveTick((value) => value + 1);
    }, 150);
    return () => clearInterval(timer);
  }, [phase, recordingEnd]);

  const indicatorPhase = phase === 'encoding' || phase === 'failed' || (!ready && phase === 'prep') ? 'ready' : phase;
  const canStart = ready && !disabled && (secondsLeft === null || secondsLeft > 3);
  return (
    <div aria-label="Recorded response" className="mx-auto w-full max-w-sm space-y-1 text-center">
      {phase === 'encoding' ? <p role="status" className="py-5 text-xs font-semibold">Preparing audio…</p> : (
        <MicStatusIndicator phase={indicatorPhase} prepSecondsLeft={prepLeft} recordSecondsLeft={recordingLeft}
          darkMode={darkMode} waveTick={waveTick}
          onStartRecordingNow={phase === 'prep' && canStart ? start : undefined}
          onFinishRecording={phase === 'recording' ? stop : undefined} />
      )}
      {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
      {phase === 'complete' && response.recordingUrl && !response.audioBase64 && (
        <audio controls preload="none" aria-label="Saved response" src={response.recordingUrl} className="mx-auto w-full max-w-72" />
      )}
      {(phase === 'failed' || phase === 'complete') && canStart && (
        <button type="button" onClick={start} className="min-h-9 cursor-pointer px-2 text-xs font-semibold text-[#0d6f8c] underline dark:text-sky-300">
          {phase === 'complete' ? 'Record again' : 'Retry recording'}
        </button>
      )}
    </div>
  );
}
