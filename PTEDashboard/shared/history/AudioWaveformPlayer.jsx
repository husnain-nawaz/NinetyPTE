import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Volume2 } from 'lucide-react';

const DEFAULT_WAVEFORM_BARS = [
  14, 24, 18, 32, 46, 28, 38, 52, 22, 44, 58, 30, 48, 26, 54, 42, 34, 56, 40, 28,
  50, 36, 44, 22, 48, 54, 30, 40, 26, 36, 52, 28, 42, 18, 30, 46, 24, 34, 20, 16,
];

const SPEED_OPTIONS = ['0.5', '0.8', '1.0', '1.2', '1.5', '2.0'];

function formatSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Interactive recording waveform & audio player supporting real recorded Blob/URL
 * playback, variable playback rates (0.5x–2.0x), and volume control.
 */
export default function AudioWaveformPlayer({
  audioUrl = '',
  waveformBars = null,
  durationLabel = '00:00',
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

  const bars =
    Array.isArray(waveformBars) && waveformBars.length
      ? waveformBars
      : isSilent
        ? Array.from({ length: 42 }, () => 2)
        : DEFAULT_WAVEFORM_BARS;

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
    if (!audioUrl && playing) {
      const timer = setTimeout(() => setPlaying(false), 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [audioUrl, playing]);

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

  const progressRatio =
    audioDuration > 0 ? Math.min(1, currentTime / audioDuration) : playing ? 0.35 : 0;
  const activeBarLimit = Math.floor(bars.length * progressRatio);

  return (
    <div className="space-y-2.5">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          className="hidden"
        />
      )}

      {!compact && (
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 flex items-center justify-center gap-1.5 h-20 overflow-hidden relative">
          {bars.map((h, i) => (
            <span
              key={i}
              className={`w-1 rounded-full transition-colors ${
                i < activeBarLimit ? 'bg-[#eb8c44]' : 'bg-slate-300'
              }`}
              style={{ height: `${Math.max(2, h)}px` }}
            />
          ))}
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
            {audioUrl ? formatSec(currentTime) : playing ? '00:02' : '00:00'} /{' '}
            {audioDuration > 0 ? formatSec(audioDuration) : durationLabel}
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
