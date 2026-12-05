import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Pause, Play, Volume2 } from 'lucide-react';
import { analyzeAudioBlobWaveform, WAVEFORM_POINTS } from '../../practice-arena/services/audioRecorder';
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

/**
 * Interactive WaveSurfer-style mirrored audio player supporting real Hostinger-stored
 * recordings, finite duration fallback (preventing Infinity:NaN on WebM streams),
 * 60fps cursor sweep, click/drag scrubbing, speed control, and volume slider.
 */
export default function AudioWaveformPlayer({
  audioUrl = '',
  waveformBars = null,
  durationLabel = '00:00',
  durationSeconds = 0,
  downloadName,
  volume,
  onVolumeChange,
  compact = false,
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1.0');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [localVolume, setLocalVolume] = useState(90);
  const volumePct = volume ?? localVolume;
  const [decoded, setDecoded] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef(null);
  const rafRef = useRef(null);

  // Recover detail for older attempts that stored only a coarse outline.
  useEffect(() => {
    if (compact || !audioUrl || waveformBars?.length >= WAVEFORM_POINTS) return;
    const request = new AbortController();
    async function loadWaveform() {
      const response = await fetch(audioUrl, { signal: request.signal });
      if (!response.ok || request.signal.aborted) return;
      const stats = await analyzeAudioBlobWaveform(await response.blob());
      if (!request.signal.aborted) setDecoded({ ...stats, url: audioUrl });
    }
    loadWaveform().catch(() => {}); // The saved outline is usable if the audio is unavailable.
    return () => request.abort();
  }, [audioUrl, compact, waveformBars]);

  const decodedAudio = decoded?.url === audioUrl ? decoded : null;
  const storedDuration = durationSeconds > 0 ? durationSeconds : parseDurationLabelToSec(durationLabel);
  const effectiveTotalDuration =
    Number.isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : decodedAudio?.decodedDuration || storedDuration;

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

  // Smooth 60fps cursor animation while audio is playing
  useEffect(() => {
    if (!playing || !audioUrl) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }

    const tick = () => {
      if (audioRef.current && Number.isFinite(audioRef.current.currentTime)) {
        setCurrentTime(audioRef.current.currentTime);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, audioUrl]);

  const handleTogglePlay = () => {
    if (audioUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = Number(speed) || 1;
        audioRef.current.play().catch(() => setPlaying(false));
      }
      return;
    }
    setPlaying((prev) => !prev);
  };

  const handleSeekRatio = (ratio) => {
    if (!audioRef.current || !effectiveTotalDuration) return;
    const nextSec = ratio * effectiveTotalDuration;
    audioRef.current.currentTime = nextSec;
    setCurrentTime(nextSec);
  };

  const progressRatio =
    effectiveTotalDuration > 0 ? Math.min(1, currentTime / effectiveTotalDuration) : 0;

  return (
    <div className={compact ? 'space-y-2.5' : 'rounded-xl border border-[#e2e2e2] bg-white'}>
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          data-practice-recording=""
          onPlay={event => {
            document.querySelectorAll('audio[data-practice-recording]').forEach(other => {
              if (other !== event.currentTarget && !other.paused) other.pause();
            });
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => {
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
            setPlaying(false);
            setCurrentTime(0);
          }}
          className="hidden"
        />
      )}

      {!compact && (
        <div className="overflow-hidden rounded-t-xl border-b border-[#e2e2e2]">
          <RealtimeWaveformCanvas
            samples={decodedAudio?.waveformBars || waveformBars}
            progressRatio={progressRatio}
            height={138}
            onSeekRatio={audioUrl ? handleSeekRatio : null}
          />
        </div>
      )}

      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? '' : 'min-h-[47px] px-3 py-1 sm:px-5 sm:pr-9'}`}>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? 'Pause recording' : 'Play recording'}
            disabled={!compact && !audioUrl}
            className={`${compact ? 'size-7' : 'size-8'} rounded-full bg-[#45d0c7] hover:bg-[#32b9b0] text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50`}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="size-4 ml-0.5 fill-current" />}
          </button>
          <span className={compact ? 'text-[11px] text-slate-500 tabular-nums' : 'text-base text-neutral-600 tabular-nums'}>
            {formatSec(currentTime)} /{' '}
            {effectiveTotalDuration > 0 ? formatSec(effectiveTotalDuration) : durationLabel}
          </span>
        </div>

        <div className="relative flex items-center gap-3 sm:gap-5">
          {audioUrl && downloadName && !compact && (
            <a href={audioUrl} download={downloadName || true} aria-label="Download recording"
              className="flex size-[29px] items-center justify-center rounded-full border-2 border-[#41c9cd] text-[#41c9cd]">
              <Download className="size-4" />
            </a>
          )}
          <button
            type="button"
            aria-label="Playback speed"
            aria-expanded={speedMenuOpen}
            onClick={() => setSpeedMenuOpen(prev => !prev)}
            className={`inline-flex items-center gap-1 rounded-full bg-[#49cacc] px-3 text-white cursor-pointer ${compact ? 'text-xs' : 'text-lg'}`}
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
            <Volume2 className={compact ? 'size-4 shrink-0' : 'size-7 shrink-0'} />
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              onChange={(e) => (onVolumeChange || setLocalVolume)(Number(e.target.value))}
              aria-label="Recording playback volume"
              className={compact ? 'w-16 cursor-pointer accent-[#45d0c7]' : 'recording-volume w-20 sm:w-28'}
              style={compact ? undefined : { '--volume': `${volumePct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
