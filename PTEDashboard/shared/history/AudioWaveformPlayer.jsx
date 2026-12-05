import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Pause, Play, Volume2 } from 'lucide-react';
import { analyzeAudioBlobWaveform, REPEAT_SENTENCE_SECONDS } from '../../practice-arena/services/audioRecorder';
import { loadProfileVolumePct, saveProfileVolumePct, speakWord } from '../../practice-arena/services/pronunciation';
import RealtimeWaveformCanvas from './RealtimeWaveformCanvas';

const SPEED_OPTIONS = ['0.5', '0.8', '1.0', '1.2', '1.5', '2.0'];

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

function buildLegacyWaveformEnvelope(seedKey = '', isSilent = false) {
  const points = 360;
  if (isSilent) {
    return Array.from({ length: points }, () => 0.012);
  }
  let hash = 2166136261;
  const seed = String(seedKey || 'legacy-voice');
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const phaseA = ((hash >>> 0) % 97) * 0.13;
  const phaseB = (((hash >>> 8) & 0xff) % 61) * 0.17;
  return Array.from({ length: points }, (_, idx) => {
    const t = idx / points;
    const gate = Math.sin(t * Math.PI * (6 + (hash % 4)) + phaseA);
    if (gate < -0.52) return 0.04;
    const syllable = Math.abs(Math.sin(t * Math.PI * 34 + phaseB));
    const modulation = 0.55 + 0.45 * Math.abs(Math.cos(t * Math.PI * 13 + phaseA));
    const amp = Math.max(0.05, Math.min(0.92, syllable * modulation * 0.88));
    return Number(amp.toFixed(4));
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
  onManualPlay,
  onEnded,
  playDisabled = false,
  allowScrub = true,
  timedPlayback,
  pausePreview = false,
  startSpeechPreview = false,
  isSilent = false,
  speechText = '',
  seedKey = '',
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1.0');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [localVolume, setLocalVolume] = useState(loadProfileVolumePct);
  const volumePct = volume ?? localVolume;
  const handleVolumeUpdate = (nextVal) => {
    const clamped = saveProfileVolumePct(nextVal);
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
  const progressRef = useRef(null);
  const waitingToPlayRef = useRef(false);
  const scrubRef = useRef(null);
  const [seekSource, setSeekSource] = useState('');
  const internalAudioRef = useRef(null);
  const audioRef = mediaRef || internalAudioRef;
  const rafRef = useRef(null);
  const stopPreviewRef = useRef(null);

  useEffect(() => {
    setAudioUnavailable(false);
    setPlaying(false);
    setAudioDuration(0);
    waitingToPlayRef.current = false;
    scrubRef.current = null;
    setSeekSource('');
    positionRef.current = 0;
    progressRef.current?.(0);
    setCurrentTime(0);
  }, [audioUrl]);

  const hasPlayableFile = Boolean(audioUrl) && !audioUnavailable;
  const limit = taskCode === 'RS' ? REPEAT_SENTENCE_SECONDS : Infinity;
  const checkSavedRecording = Number.isFinite(limit) && Boolean(audioUrl) && !audioUrl.startsWith('blob:');

  // Recover detail for older attempts that stored only a coarse outline.
  useEffect(() => {
    if (!audioUrl) return;
    const request = new AbortController();
    let clipUrl;
    async function loadWaveform() {
      const response = await fetch(audioUrl, { signal: request.signal });
      if (!response.ok) throw new Error('Recording unavailable');
      if (request.signal.aborted) return;
      const blob = await response.blob();
      // MediaRecorder WebM files can lack a seek index. A local PCM copy supports
      // exact seeks even when the recording endpoint does not serve byte ranges.
      const stats = await analyzeAudioBlobWaveform(blob, limit, true);
      if (request.signal.aborted) return;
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
  }, [audioUrl, limit]);

  const decodedAudio = decoded?.url === audioUrl ? decoded : null;
  const storedDuration =
    durationSeconds > 0 ? durationSeconds : parseDurationLabelToSec(durationLabel) || 10;
  const sourceDuration =
    Number.isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : decodedAudio?.decodedDuration || storedDuration;
  const effectiveTotalDuration = Math.min(limit, sourceDuration);
  const preparingClip = checkSavedRecording && !decodedAudio && !(audioDuration > 0 && audioDuration <= limit);

  const displayPosition = useCallback((seconds, rate = 0) => {
    seconds = Math.min(seconds, effectiveTotalDuration);
    const wholeSeconds = Math.floor(seconds);
    if (wholeSeconds !== Math.floor(positionRef.current)) setCurrentTime(wholeSeconds);
    positionRef.current = seconds;
    progressRef.current?.(seconds / effectiveTotalDuration, effectiveTotalDuration, rate);
  }, [effectiveTotalDuration]);

  const syncPlayhead = useCallback(audio => {
    if (scrubRef.current) return;
    const moving = !audio.paused && !audio.seeking && audio.readyState >= 3;
    displayPosition(audio.ended ? 0 : audio.currentTime, moving ? audio.playbackRate : 0);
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

  const fallbackSamples = useMemo(() => {
    if (decodedAudio?.waveformBars?.length || waveformBars?.length) return null;
    return buildLegacyWaveformEnvelope(seedKey || durationLabel || speechText, isSilent);
  }, [decodedAudio, waveformBars, seedKey, durationLabel, speechText, isSilent]);

  const samples = decodedAudio?.waveformBars || waveformBars || fallbackSamples;
  const displayedSamples = useMemo(() => !decodedAudio?.clipUrl && sourceDuration > limit && samples
    ? samples.slice(0, Math.max(1, Math.ceil(samples.length * limit / sourceDuration)))
    : samples, [samples, limit, sourceDuration, decodedAudio]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number(speed) || 1;
    }
  }, [speed]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volumePct / 100));
    }
  }, [volumePct]);

  useEffect(() => {
    return () => {
      stopPreviewRef.current?.();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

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
    if (!isSilent && speechText) {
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

  const handleTogglePlay = () => {
    onManualPlay?.();
    if (hasPlayableFile && audioRef.current) {
      const el = audioRef.current;
      if (preparingClip) {
        waitingToPlayRef.current = true;
        return;
      }
      if (playing) {
        el.pause();
        setPlaying(false);
      } else {
        if (el.ended || (effectiveTotalDuration > 0 && el.currentTime >= effectiveTotalDuration - 0.05)) {
          el.currentTime = 0;
          displayPosition(0);
        }
        el.playbackRate = Number(speed) || 1;
        el.play().catch(() => {
          setAudioUnavailable(true);
          startPreviewSweep();
        });
      }
      return;
    }

    if (playing) {
      stopPreviewRef.current?.();
      stopPreviewRef.current = null;
      displayPosition(positionRef.current);
      setPlaying(false);
      return;
    }

    startPreviewSweep();
  };

  useEffect(() => {
    if (pausePreview) {
      stopPreviewRef.current?.();
      setPlaying(false);
      displayPosition(positionRef.current);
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
      audioRef.current.play().catch(() => setPlaying(false));
    }
  }, [preparingClip]);

  const finishSeek = useCallback(() => {
    const scrub = scrubRef.current;
    const audio = audioRef.current;
    if (!scrub?.released || !audio || !decodedAudio || !audio.readyState || audio.currentSrc !== audio.src) return;
    if (decodedAudio.seekUrl && audio.src !== decodedAudio.seekUrl) return;
    audio.currentTime = scrub.seconds;
    audio.playbackRate = Number(speed);
    scrubRef.current = null;
    if (scrub.resume) audio.play().catch(() => setPlaying(false));
  }, [decodedAudio, speed]);

  useEffect(() => { finishSeek(); }, [finishSeek, seekSource]);

  const startScrub = () => {
    const audio = audioRef.current;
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

  return (
    <div className="self-start rounded-xl border border-[#e2e2e2] bg-white">
      {!hasPlayableFile && !timedPlayback && audioLabel === 'recording' && speechText && !isSilent && (
        <p className="px-3 pt-2 text-xs text-slate-600">Transcript preview · Original recording unavailable</p>
      )}
      {hasPlayableFile && (
        <audio
          ref={audioRef}
          src={(seekSource === audioUrl && decodedAudio?.seekUrl) || decodedAudio?.clipUrl ||
            (Number.isFinite(limit) ? `${audioUrl.split('#')[0]}#t=0,${limit}` : audioUrl)}
          onTimeUpdate={event => {
            const el = event.currentTarget;
            if (scrubRef.current) return;
            if (!el.paused && el.currentTime >= limit) el.pause();
            const seconds = Math.min(el.currentTime, effectiveTotalDuration);
            positionRef.current = seconds;
            setCurrentTime(Math.floor(seconds));
          }}
          onPlaying={event => syncPlayhead(event.currentTarget)}
          onWaiting={event => !scrubRef.current && displayPosition(event.currentTarget.currentTime)}
          onSeeking={event => !scrubRef.current && displayPosition(event.currentTarget.currentTime)}
          onSeeked={event => syncPlayhead(event.currentTarget)}
          onRateChange={event => syncPlayhead(event.currentTarget)}
          preload="auto"
          data-practice-recording=""
          onPlay={(event) => {
            document.querySelectorAll('audio[data-practice-recording]').forEach((other) => {
              if (other !== event.currentTarget && !other.paused) other.pause();
            });
            setPlaying(true);
            onPlayingChange?.(true);
          }}
          onPause={event => {
            onPlayingChange?.(false);
            const audio = event.currentTarget;
            if (!scrubRef.current) displayPosition(audio.ended ? 0 : audio.currentTime);
            setPlaying(false);
          }}
          onError={() => {
            onPlayingChange?.(false);
            setAudioUnavailable(true);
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
            displayPosition(0);
          }}
          className="hidden"
        />
      )}

        <div className="overflow-hidden rounded-t-xl border-b border-[#e2e2e2]">
          <RealtimeWaveformCanvas
            samples={displayedSamples}
            progressRef={progressRef}
            height={80}
            onScrubStart={startScrub}
            onScrubEnd={endScrub}
            onSeekRatio={allowScrub ? ratio => {
              if (!scrubRef.current) return;
              scrubRef.current.seconds = ratio * effectiveTotalDuration;
              displayPosition(scrubRef.current.seconds);
            } : undefined}
          />
        </div>

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 px-3 py-1 sm:px-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={timedPlayback?.onStart || handleTogglePlay}
            disabled={playDisabled}
            aria-label={`${playing ? 'Pause' : 'Play'} ${audioLabel}`}
            className="size-7 rounded-full bg-[#45d0c7] hover:bg-[#32b9b0] text-white flex items-center justify-center transition cursor-pointer"
          >
            {playing || timedPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="size-4 ml-0.5 fill-current" />}
          </button>
          <span className="text-base text-neutral-600 tabular-nums">
            {formatSec(currentTime)} /{' '}
            {effectiveTotalDuration > 0 ? formatSec(effectiveTotalDuration) : durationLabel}
          </span>
        </div>

        <div className="relative flex items-center gap-3 sm:gap-5">
          {audioUrl && downloadName && (
            <a
              href={audioUrl}
              download={downloadName || true}
              aria-label="Download recording"
              className="flex size-[29px] items-center justify-center rounded-full border-2 border-[#41c9cd] text-[#41c9cd]"
            >
              <Download className="size-4" />
            </a>
          )}
          <button
            type="button"
            aria-label="Playback speed"
            disabled={!allowScrub}
            aria-expanded={speedMenuOpen}
            onClick={() => setSpeedMenuOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-full bg-[#49cacc] px-3 text-white cursor-pointer text-lg`}
          >
            <span>{speed}</span>
            {speedMenuOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {speedMenuOpen && (
            <div className="absolute right-20 bottom-8 z-30 w-16 rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-center text-xs">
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
                      ? 'bg-cyan-50 text-[#0b4a7b] font-bold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex items-center gap-3 text-[#49cacc]">
            <Volume2 className="size-7 shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              onChange={(e) => handleVolumeUpdate(Number(e.target.value))}
              aria-label="Recording playback volume"
              className="recording-volume w-20 sm:w-28"
              style={{ '--volume': `${volumePct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
