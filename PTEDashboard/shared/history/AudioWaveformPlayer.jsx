import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Loader2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';
import { analyzeAudioBlobWaveform, REPEAT_SENTENCE_SECONDS } from '../../practice-arena/services/audioRecorder';
import {
  loadProfileVolumePct,
  pauseAllPageAudioPlayers,
  saveProfileVolumePct,
  speakWord,
  stopPronunciation,
} from '../../practice-arena/services/pronunciation';
import RealtimeWaveformCanvas from './RealtimeWaveformCanvas';

const SPEED_OPTIONS = ['0.5', '0.8', '1.0', '1.2', '1.5', '2.0'];
const REVIEW_PREPARATION_TIMEOUT_MS = 12_000;
const previewSlider = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-theme-primary [&::-moz-range-thumb]:size-5 [&::-webkit-slider-thumb]:size-5';

function formatSec(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function parseDurationLabelToSec(label = '') {
  const parts = String(label || '').split(':').map(Number);
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

function buildTimedSimulatorBars(seedKey = '') {
  const points = 240;
  let hash = 2166136261;
  const seed = String(seedKey || 'prompt-simulator');
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Array.from({ length: points }, (_, idx) => {
    const t = idx / points;
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.abs(Math.sin(t * Math.PI * 29 + (hash % 31) * 0.2));
    return Number(Math.max(0.06, Math.min(0.9, envelope * (0.25 + 0.75 * wave))).toFixed(4));
  });
}

/**
 * Interactive WaveSurfer-style mirrored audio player supporting real Hostinger-stored
 * recordings, seamless continuous fallback waveforms for older pre-storage attempts,
 * finite duration fallback (preventing Infinity:NaN on WebM streams),
 * 60fps cursor sweep, click/drag scrubbing, speed control, and volume slider.
 */
export default function AudioWaveformPlayer({
  taskCode,
  audioUrl = '',
  waveformBars = null,
  durationLabel = '00:00',
  durationSeconds = 0,
  downloadName,
  volume,
  onVolumeChange,
  mediaRef,
  audioLabel = 'recording',
  onPlayingChange,
  onPlaybackStarted,
  onManualPlay,
  onEnded,
  onAudioUnavailable,
  playDisabled = false,
  allowScrub = true,
  timedPlayback,
  pausePreview = false,
  startSpeechPreview = false,
  isSilent = false,
  speechText = '',
  seedKey = '',
  compact = false,
  preview = false,
  preload = 'auto',
  bufferRecording = false,
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1.0');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [localVolume, setLocalVolume] = useState(loadProfileVolumePct);
  const [muted, setMuted] = useState(false);
  const volumePct = volume ?? localVolume;
  const lastAudibleVolume = useRef(volumePct || 80);
  const isMuted = muted || volumePct === 0;
  const handleVolumeUpdate = (nextVal) => {
    const clamped = saveProfileVolumePct(nextVal);
    setMuted(false);
    if (clamped === 0) stopPreviewRef.current?.();
    if (onVolumeChange) {
      onVolumeChange(clamped);
    } else {
      setLocalVolume(clamped);
    }
  };
  const [decoded, setDecoded] = useState(null);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const positionRef = useRef(0);
  const mediaWaiting = useRef(false);
  const progressRef = useRef(null);
  const compactSeekRef = useRef(null);
  const [loadingPlayback, setLoadingPlayback] = useState(false);
  // Saved recordings may need a local copy for uninterrupted playback and seeking.
  // A just-recorded take already has a local source, like the pre-submit player.
  const localRecording = /^(blob|data):/i.test(audioUrl);
  const bufferedRecording = bufferRecording && !compact && !localRecording;
  const waitingToPlayRef = useRef(false);
  const pausedOnPressRef = useRef(false);
  const manuallyPausedRef = useRef(false);
  const scrubRef = useRef(null);
  const [seekSource, setSeekSource] = useState('');
  const internalAudioRef = useRef(null);
  const audioRef = mediaRef || internalAudioRef;
  const speedControlRef = useRef(null);
  const rafRef = useRef(null);
  const stopPreviewRef = useRef(null);

  const toggleMute = () => {
    if (isMuted) {
      if (volumePct === 0) handleVolumeUpdate(lastAudibleVolume.current);
      else setMuted(false);
      return;
    }
    setMuted(true);
    stopPreviewRef.current?.();
  };

  useEffect(() => {
    if (!speedMenuOpen) return undefined;
    const closeOnOutside = (event) => {
      if (!speedControlRef.current?.contains(event.target)) {
        setSpeedMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSpeedMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [speedMenuOpen]);

  useEffect(() => {
    setAudioUnavailable(false);
    setLoadingPlayback(false);
    setPlaying(false);
    setAudioDuration(0);
    waitingToPlayRef.current = false;
    pausedOnPressRef.current = false;
    manuallyPausedRef.current = false;
    scrubRef.current = null;
    setSeekSource('');
    mediaWaiting.current = false;
    positionRef.current = 0;
    progressRef.current?.(0);
    setCurrentTime(0);
  }, [audioUrl]);

  const hasPlayableFile = Boolean(audioUrl) && !audioUnavailable;
  const limit = taskCode === 'RS' ? REPEAT_SENTENCE_SECONDS : Infinity;
  const highResSavedBars = Array.isArray(waveformBars) && waveformBars.length >= 256 ? waveformBars : null;
  // The recorder already measured this take. Only decode again when a seek needs an indexed copy.
  const readyLocalRecording = localRecording && Boolean(highResSavedBars) && durationSeconds > 0 && durationSeconds <= limit;
  const checkSavedRecording = Number.isFinite(limit) && Boolean(audioUrl) && !audioUrl.startsWith('blob:') && !readyLocalRecording;
  const needsDecodedAudio = (!compact && !readyLocalRecording) || seekSource === audioUrl;

  // Recover detail for older attempts that stored only a coarse outline.
  useEffect(() => {
    if (!audioUrl || !needsDecodedAudio) return;
    const request = new AbortController();
    const signal = bufferRecording
      ? AbortSignal.any([request.signal, AbortSignal.timeout(REVIEW_PREPARATION_TIMEOUT_MS)])
      : request.signal;
    let clipUrl;
    async function loadWaveform() {
      const response = await fetchWithServiceRetry(audioUrl, { signal });
      if (!response.ok) throw new Error('Recording unavailable');
      const blob = await response.blob();
      signal.throwIfAborted();
      // MediaRecorder WebM files can lack a seek index. A local PCM copy supports
      // exact seeks even when the recording endpoint does not serve byte ranges.
      const stats = await analyzeAudioBlobWaveform(blob, limit, true);
      signal.throwIfAborted();
      clipUrl = URL.createObjectURL(stats.trimmedBlob || stats.playbackBlob || blob);
      setDecoded({ waveformBars: stats.waveformBars, decodedDuration: stats.decodedDuration,
        seekUrl: clipUrl, clipUrl: stats.trimmedBlob ? clipUrl : null, url: audioUrl });
    }
    loadWaveform().catch(() => {
      if (!request.signal.aborted) setDecoded({ url: audioUrl });
    });
    return () => {
      request.abort();
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [audioUrl, bufferRecording, limit, needsDecodedAudio]);

  const decodedAudio = decoded?.url === audioUrl ? decoded : null;
  const storedDuration = durationSeconds > 0
    ? durationSeconds
    : parseDurationLabelToSec(durationLabel) || (compact || bufferRecording ? 0 : 10);
  const measuredDuration = !compact && (decodedAudio?.decodedDuration || (readyLocalRecording && durationSeconds));
  const nativeDuration = Number.isFinite(audioDuration) && audioDuration > 0 ? audioDuration : 0;
  const sourceDuration = measuredDuration || nativeDuration || decodedAudio?.decodedDuration || storedDuration;
  const effectiveTotalDuration = Math.min(limit, sourceDuration);
  const preparingClip = (bufferedRecording && !decodedAudio) || checkSavedRecording && !decodedAudio && !(audioDuration > 0 && audioDuration <= limit);

  const displayPosition = useCallback((seconds, rate = 0, holdWaveform = false) => {
    seconds = Math.min(seconds, effectiveTotalDuration);
    const wholeSeconds = Math.floor(seconds);
    if (wholeSeconds !== Math.floor(positionRef.current)) setCurrentTime(wholeSeconds);
    positionRef.current = seconds;
    const fraction = effectiveTotalDuration > 0 ? seconds / effectiveTotalDuration : 0;
    const seek = compactSeekRef.current;
    if (seek) {
      seek.value = String(seconds);
      seek.style.setProperty('--volume', `${fraction * 100}%`);
    }
    progressRef.current?.(fraction, Math.max(0.05, effectiveTotalDuration), rate, holdWaveform);
  }, [effectiveTotalDuration]);

  const syncPlayhead = useCallback((audio) => {
    if (scrubRef.current || audio.seeking) return;
    const moving = !audio.paused && !audio.ended && !mediaWaiting.current;
    const rate = audio.playbackRate || 1;
    displayPosition(audio.currentTime, moving ? rate : 0, !moving);
  }, [displayPosition]);

  const timedSeconds = timedPlayback?.seconds;
  const timedPlaying = timedPlayback?.playing;
  useEffect(() => {
    if (timedSeconds != null) displayPosition(timedSeconds, timedPlaying ? 1 : 0);
  }, [timedSeconds, timedPlaying, displayPosition]);

  useEffect(() => {
    if (audioRef.current) syncPlayhead(audioRef.current);
    else displayPosition(positionRef.current);
  }, [syncPlayhead, displayPosition, audioRef]);

  const simulatorSamples = useMemo(() => {
    if (!timedPlayback || decodedAudio?.waveformBars?.length || highResSavedBars?.length) return null;
    return buildTimedSimulatorBars(seedKey || durationLabel || speechText);
  }, [timedPlayback, decodedAudio, highResSavedBars, seedKey, durationLabel, speechText]);

  const samples = decodedAudio?.waveformBars || highResSavedBars || simulatorSamples;
  const displayedSamples = useMemo(() => !decodedAudio?.clipUrl && sourceDuration > limit && samples
    ? samples.slice(0, Math.max(1, Math.ceil(samples.length * limit / sourceDuration)))
    : samples, [samples, limit, sourceDuration, decodedAudio]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number(speed) || 1;
    }
  }, [speed]);

  useEffect(() => {
    if (volumePct > 0) lastAudibleVolume.current = volumePct;
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volumePct / 100));
    }
  }, [volumePct]);

  useEffect(() => {
    const audio = audioRef.current;
    const onPreempt = (event) => {
      if (event.detail?.exceptElement === audioRef.current) return;
      waitingToPlayRef.current = false;
      setLoadingPlayback(false);
      if (scrubRef.current) scrubRef.current.resume = false;
      stopPreviewRef.current?.();
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener('practice-audio-preempt', onPreempt);
    return () => {
      window.removeEventListener('practice-audio-preempt', onPreempt);
      stopPreviewRef.current?.();
      audio?.pause();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [audioRef, audioUrl]);

  // Follow the media clock on every animation frame for smooth 60fps progress in both waveform and compact players.
  useEffect(() => {
    if (!playing || !hasPlayableFile) return;
    const audio = audioRef.current;
    if (!audio) return;
    let frame;
    const tick = () => {
      if (audio.paused || audio.ended) return;
      if (!audio.seeking && !scrubRef.current) syncPlayhead(audio);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [audioRef, hasPlayableFile, playing, syncPlayhead]);

  // Legacy previews have no media clock. File playback follows native media events.
  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }

    if (hasPlayableFile) return undefined;

    let lastTs = performance.now();
    const rate = Number(speed) || 1;
    const total = Math.max(1, effectiveTotalDuration || 10);
    const tickPreview = (now) => {
      const deltaSec = ((now - lastTs) / 1000) * rate;
      lastTs = now;
      const next = positionRef.current + deltaSec;
      if (next >= total) {
        stopPreviewRef.current?.();
        setPlaying(false);
        displayPosition(0);
        return;
      }
      displayPosition(next, rate);
      rafRef.current = requestAnimationFrame(tickPreview);
    };
    rafRef.current = requestAnimationFrame(tickPreview);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, hasPlayableFile, speed, effectiveTotalDuration, displayPosition]);

  const startPreviewSweep = () => {
    if (!isSilent && !isMuted && speechText) {
      stopPreviewRef.current?.();
      const words = speechText.trim().split(/\s+/);
      const firstWord = Math.floor(positionRef.current / effectiveTotalDuration * words.length);
      stopPreviewRef.current = speakWord(
        words.slice(firstWord).join(' '),
        undefined,
        Math.max(0.05, Math.min(1, volumePct / 100)),
        () => {
          stopPreviewRef.current = null;
        }
      );
    }
    setPlaying(true);
  };

  const handlePlayFailure = useCallback((error) => {
    setLoadingPlayback(false);
    if (error.name === 'NotSupportedError') {
      setAudioUnavailable(true);
      onAudioUnavailable?.();
    }
    setPlaying(false);
  }, [onAudioUnavailable]);

  const handleTogglePlay = () => {
    onManualPlay?.();
    if (hasPlayableFile && audioRef.current) {
      const el = audioRef.current;
      if (!el.paused || playing || waitingToPlayRef.current) {
        waitingToPlayRef.current = false;
        manuallyPausedRef.current = !compact;
        if (!scrubRef.current) displayPosition(positionRef.current, 0, true);
        el.pause();
        syncPlayhead(el);
        setLoadingPlayback(false);
        setPlaying(false);
      } else {
        manuallyPausedRef.current = false;
        stopPronunciation();
        pauseAllPageAudioPlayers(el);
        if (bufferedRecording) setLoadingPlayback(true);
        if (preparingClip) {
          waitingToPlayRef.current = true;
          return;
        }
        if (el.ended || (effectiveTotalDuration > 0 && el.currentTime >= effectiveTotalDuration - 0.05)) {
          el.currentTime = 0;
          displayPosition(0);
        }
        el.playbackRate = Number(speed) || 1;
        el.play().catch(handlePlayFailure);
      }
      return;
    }

    if (playing) {
      stopPreviewRef.current?.();
      stopPreviewRef.current = null;
      displayPosition(positionRef.current, 0, true);
      setPlaying(false);
      return;
    }

    stopPronunciation();
    pauseAllPageAudioPlayers();
    startPreviewSweep();
  };

  useEffect(() => {
    if (pausePreview) {
      stopPreviewRef.current?.();
      setPlaying(false);
      displayPosition(positionRef.current, 0, true);
    }
  }, [pausePreview, displayPosition]);

  useEffect(() => {
    if (startSpeechPreview && !audioUrl && speechText) startPreviewSweep();
    // Selecting a device voice starts one preview; other control updates must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startSpeechPreview, audioUrl, speechText]);

  useEffect(() => {
    if (!preparingClip && waitingToPlayRef.current && audioRef.current) {
      waitingToPlayRef.current = false;
      audioRef.current.playbackRate = Number(speed) || 1;
      audioRef.current.play().catch(handlePlayFailure);
    }
  }, [preparingClip, audioRef, handlePlayFailure, speed]);

  const finishSeek = useCallback(() => {
    const scrub = scrubRef.current;
    const audio = audioRef.current;
    if (!scrub?.released || !audio || !decodedAudio || !audio.readyState || audio.currentSrc !== audio.src) return;
    if (decodedAudio.seekUrl && audio.src !== decodedAudio.seekUrl) return;
    audio.currentTime = scrub.seconds;
    displayPosition(scrub.seconds);
    audio.playbackRate = Number(speed);
    scrubRef.current = null;
    if (scrub.resume) audio.play().catch(() => setPlaying(false));
  }, [decodedAudio, displayPosition, speed]);

  useEffect(() => { finishSeek(); }, [finishSeek, seekSource]);

  const startScrub = () => {
    const audio = audioRef.current;
    waitingToPlayRef.current = false;
    setLoadingPlayback(false);
    scrubRef.current = { seconds: positionRef.current, resume: scrubRef.current?.resume ?? (audio ? !audio.paused : playing) };
    audio?.pause();
    stopPreviewRef.current?.();
    setPlaying(false);
  };

  const endScrub = () => {
    const scrub = scrubRef.current;
    if (!scrub) return;
    scrub.released = true;
    if (audioRef.current) {
      setSeekSource(audioUrl);
      finishSeek();
    } else {
      scrubRef.current = null;
      if (scrub.resume) startPreviewSweep();
    }
  };

  const seekCompactAudio = (seconds) => {
    const audio = audioRef.current;
    if (!audio?.readyState || !Number.isFinite(audio.duration)) return;
    const target = Math.min(seconds, audio.duration);
    const canSeekDirectly = Array.from({ length: audio.seekable.length }, (_, index) => index)
      .some(index => target >= audio.seekable.start(index) && target <= audio.seekable.end(index));
    if (canSeekDirectly) {
      audio.currentTime = target;
      displayPosition(target);
      return;
    }

    scrubRef.current = { seconds: target, resume: scrubRef.current?.resume ?? !audio.paused, released: true };
    audio.pause();
    displayPosition(target);
    setSeekSource(audioUrl);
    finishSeek();
  };

  if (!hasPlayableFile && !timedPlayback) {
    const unavailableMessage = isSilent
      ? 'No audio recorded for this attempt.'
      : audioLabel === 'question audio' || audioLabel === 'prompt audio'
        ? 'Audio prompt unavailable.'
        : 'Original recording unavailable.';
    return (
      <div className="w-full self-start rounded-xl border border-[#e2e2e2] dark:border-zinc-700 bg-white dark:bg-[#1a1f27] px-4 py-3.5 flex items-center gap-2.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
        <VolumeX className="size-4 shrink-0 text-slate-400 dark:text-zinc-500" />
        <span>{unavailableMessage}</span>
      </div>
    );
  }

  return (
    <div className={`w-full self-start rounded-xl border bg-white dark:bg-[#1a1f27] ${preview ? 'border-theme-primary/45' : compact ? 'border-[#48c9cc] dark:border-teal-700' : 'border-[#e2e2e2] dark:border-zinc-700'}`}>
      {hasPlayableFile && (
        <audio
          ref={audioRef}
          muted={isMuted}
          src={bufferedRecording && !decodedAudio ? undefined : ((bufferedRecording && decodedAudio?.seekUrl) || (seekSource === audioUrl && decodedAudio?.seekUrl) || decodedAudio?.clipUrl ||
            (Number.isFinite(limit) ? `${audioUrl.split('#')[0]}#t=0,${limit}` : audioUrl))}
          onTimeUpdate={event => {
            const el = event.currentTarget;
            if (scrubRef.current) return;
            if (!el.paused && el.currentTime >= limit) el.pause();
            syncPlayhead(el);
          }}
          onPlaying={event => {
            mediaWaiting.current = false;
            setLoadingPlayback(false);
            syncPlayhead(event.currentTarget);
            onPlaybackStarted?.();
          }}
          onWaiting={event => {
            mediaWaiting.current = true;
            if (bufferedRecording && !event.currentTarget.paused) setLoadingPlayback(true);
            syncPlayhead(event.currentTarget);
          }}
          onSeeking={event => {
            if (!scrubRef.current && !event.currentTarget.paused) displayPosition(event.currentTarget.currentTime);
          }}
          onSeeked={event => syncPlayhead(event.currentTarget)}
          onRateChange={event => syncPlayhead(event.currentTarget)}
          preload={preload}
          data-practice-recording=""
          onPlay={(event) => {
            if (!event.currentTarget.paused) manuallyPausedRef.current = false;
            mediaWaiting.current = true;
            stopPronunciation();
            pauseAllPageAudioPlayers(event.currentTarget);
            setPlaying(true);
            onPlayingChange?.(true);
          }}
          onPause={event => {
            setLoadingPlayback(false);
            mediaWaiting.current = false;
            onPlayingChange?.(false);
            syncPlayhead(event.currentTarget);
            setPlaying(false);
          }}
          onError={() => {
            waitingToPlayRef.current = false;
            mediaWaiting.current = false;
            setLoadingPlayback(false);
            onPlayingChange?.(false);
            setAudioUnavailable(true);
            onAudioUnavailable?.();
            setPlaying(false);
          }}
          onLoadedMetadata={(e) => {
            finishSeek();
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setAudioDuration(dur);
            }
          }}
          onDurationChange={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setAudioDuration(dur);
            }
          }}
          onEnded={() => {
            onPlayingChange?.(false);
            onEnded?.();
            setPlaying(false);
            if (!manuallyPausedRef.current) displayPosition(compact ? effectiveTotalDuration : 0);
          }}
          className="hidden"
        />
      )}

        {!compact && <div className="overflow-hidden rounded-t-xl border-b border-[#e2e2e2] dark:border-zinc-700 bg-white dark:bg-[#1a1f27]">
          <RealtimeWaveformCanvas
            samples={displayedSamples}
            progressRef={progressRef}
            onScrubStart={startScrub}
            onScrubEnd={endScrub}
            onSeekRatio={allowScrub && effectiveTotalDuration > 0 ? ratio => {
              if (!scrubRef.current) return;
              scrubRef.current.seconds = ratio * effectiveTotalDuration;
              displayPosition(scrubRef.current.seconds);
            } : undefined}
          />
        </div>}

      <div className={`flex flex-wrap items-center justify-between gap-3 px-3 sm:px-4 ${compact ? 'py-3.5 sm:flex-nowrap' : 'py-1.5'}`}>
        <div className={`flex items-center gap-2.5 ${compact ? 'min-w-0 flex-1 basis-full sm:basis-auto' : ''}`}>
          <button
            type="button"
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              pausedOnPressRef.current = false;
              const audio = audioRef.current;
              if (compact || playDisabled || timedPlayback?.onStart || !(playing || (audio && !audio.paused))) return;
              pausedOnPressRef.current = true;
              handleTogglePlay();
            }}
            onPointerCancel={() => { pausedOnPressRef.current = false; }}
            onClick={event => {
              const pausedOnPress = pausedOnPressRef.current;
              pausedOnPressRef.current = false;
              if (pausedOnPress && (event.detail > 0 || event.nativeEvent.pointerType)) return;
              if (timedPlayback?.onStart) {
                stopPronunciation();
                pauseAllPageAudioPlayers();
                timedPlayback.onStart();
              } else {
                handleTogglePlay();
              }
            }}
            disabled={playDisabled || (loadingPlayback && !bufferRecording)}
            aria-busy={loadingPlayback}
            aria-label={loadingPlayback ? (bufferRecording ? 'Cancel audio loading' : 'Loading recording') : `${playing ? 'Pause' : 'Play'} ${audioLabel}`}
            className={`rounded-full bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover flex items-center justify-center shrink-0 transition enabled:cursor-pointer disabled:opacity-50 ${preview ? 'size-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary' : compact ? 'size-9' : 'size-8'}`}
          >
            {loadingPlayback ? <Loader2 className="size-4 animate-spin" /> : playing || timedPlaying ? <Pause className="size-3.5 fill-current" /> : <Play className="size-4 ml-0.5 fill-current" />}
          </button>
          {compact ? (
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex justify-between text-xs sm:text-sm font-medium text-slate-700 dark:text-zinc-200 tabular-nums">
                <span>{formatSec(currentTime)}</span>
                <span>{formatSec(effectiveTotalDuration)}</span>
              </div>
              <input
                ref={compactSeekRef}
                type="range"
                min={0}
                max={effectiveTotalDuration || 1}
                step="any"
                defaultValue={0}
                disabled={playDisabled || !allowScrub || audioDuration <= 0}
                onChange={(event) => seekCompactAudio(Number(event.target.value))}
                aria-label="Question audio position"
                aria-valuetext={`${formatSec(currentTime)} of ${formatSec(effectiveTotalDuration)}`}
                className={`recording-volume w-full ${preview ? previewSlider : ''}`}
                style={{ height: '0.5rem', '--volume': '0%' }}
              />
            </div>
          ) : (
            <span className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 tabular-nums">
              {formatSec(currentTime)} /{' '}
              {effectiveTotalDuration > 0 ? formatSec(effectiveTotalDuration) : durationLabel}
            </span>
          )}
        </div>

        <div className={`flex items-center gap-2.5 sm:gap-3.5 shrink-0 ${compact ? 'ml-auto' : ''}`}>
          {audioUrl && downloadName && (
            <a
              href={audioUrl}
              download={downloadName || true}
              aria-label="Download recording"
              className="flex size-7 items-center justify-center rounded-full border border-[#41c9cd] text-[#41c9cd] hover:bg-cyan-50 dark:hover:bg-zinc-800 transition"
            >
              <Download className="size-3.5" />
            </a>
          )}
          {preview ? <div className="relative text-theme-on-primary">
            <select aria-label="Playback speed" disabled={!allowScrub} value={speed} onChange={(event) => setSpeed(event.target.value)}
              className="preview-audio-speed-select peer min-h-10 cursor-pointer appearance-none rounded-full bg-theme-primary ps-3 pe-7 text-sm font-semibold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary sm:min-h-8">
              {SPEED_OPTIONS.map((option) => <option key={option} value={option} className="bg-white text-slate-800 dark:bg-zinc-900 dark:text-zinc-100">{option}</option>)}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-2 top-1/2 size-3.5 -translate-y-1/2 peer-hover:text-theme-on-primary-hover motion-safe:transition-transform" />
          </div> : <div ref={speedControlRef} className="relative">
            <button
              type="button"
              aria-label="Playback speed"
              disabled={!allowScrub}
              aria-expanded={speedMenuOpen}
              onClick={() => setSpeedMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover px-2.5 py-1 text-xs font-bold cursor-pointer disabled:opacity-50 transition"
            >
              <span>{speed}</span>
              {speedMenuOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
            </button>

            {speedMenuOpen && (
              <div className={`absolute left-1/2 z-30 w-16 -translate-x-1/2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#181c23] py-1 shadow-xl text-center text-xs ${compact ? 'top-full mt-2' : 'bottom-full mb-2'}`}>
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSpeed(opt);
                      setSpeedMenuOpen(false);
                    }}
                    className={`block w-full py-1.5 cursor-pointer transition ${
                      opt === speed
                        ? 'bg-cyan-50 dark:bg-cyan-950 text-[#0b4a7b] dark:text-cyan-300 font-bold'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>}

          <div className={`inline-flex items-center ${preview ? 'gap-1 text-theme-primary dark:text-theme-dark-accent' : 'gap-2 text-[#45d0c7]'}`}>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              title={isMuted ? 'Unmute' : 'Mute'}
              className={`flex shrink-0 cursor-pointer items-center justify-center rounded ${preview ? 'size-11 hover:bg-theme-primary/10 focus-visible:outline-2 focus-visible:outline-theme-primary sm:size-9' : 'size-6 hover:text-teal-600 dark:hover:text-teal-200'}`}
            >
              {isMuted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volumePct}
              onChange={(e) => handleVolumeUpdate(Number(e.target.value))}
              aria-label={preview ? 'Question audio volume' : 'Recording playback volume'}
              className={`recording-volume w-20 sm:w-24 ${preview ? previewSlider : ''}`}
              style={{ '--volume': `${isMuted ? 0 : volumePct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
