import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Volume2 } from 'lucide-react';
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
  isSilent = false,
  compact = false,
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1.0');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [volumePct, setVolumePct] = useState(90);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef(null);
  const rafRef = useRef(null);

  const effectiveTotalDuration =
    Number.isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : durationSeconds > 0
        ? durationSeconds
        : parseDurationLabelToSec(durationLabel);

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
        audioRef.current.play().catch(() => {});
        setPlaying(true);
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
    <div className="space-y-2.5">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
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
        <div className="rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 overflow-hidden">
          <RealtimeWaveformCanvas
            samples={waveformBars}
            progressRatio={progressRatio}
            isSilent={isSilent}
            height={82}
            activeColor="#38c6bd"
            idleColor="#b9bdc5"
            cursorColor="#0e9f98"
            onSeekRatio={audioUrl ? handleSeekRatio : null}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? 'Pause recording' : 'Play recording'}
            className="w-7 h-7 rounded-full bg-[#45d0c7] hover:bg-[#32b9b0] text-white flex items-center justify-center transition cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            {formatSec(currentTime)} /{' '}
            {effectiveTotalDuration > 0 ? formatSec(effectiveTotalDuration) : durationLabel}
          </span>
        </div>

        <div className="flex items-center gap-3 relative">
          <button
            type="button"
            onClick={() => setSpeedMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full bg-[#45d0c7] px-2.5 py-0.5 text-[11px] font-bold text-white cursor-pointer"
          >
            <span>{speed}</span>
            {speedMenuOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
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

          <div className="inline-flex items-center gap-1.5 text-[#45d0c7]">
            <Volume2 className="w-4 h-4 shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              onChange={(e) => setVolumePct(Number(e.target.value))}
              aria-label="Recording playback volume"
              className="w-16 accent-[#45d0c7] cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
