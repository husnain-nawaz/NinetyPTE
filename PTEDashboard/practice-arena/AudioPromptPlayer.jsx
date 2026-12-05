import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Volume2 } from 'lucide-react';

const SPEED_OPTIONS = ['0.5', '0.8', '1.0', '1.2', '1.5', '2.0'];

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Interactive Repeat Sentence / Prompt Audio player with 60fps smooth progress bar,
 * coral Play button, elapsed/duration labels, speed pill, and profile-persistent volume slider.
 */
export default function AudioPromptPlayer({
  audioSrc = '',
  volumePct = 80,
  onVolumeChange,
  onPlayingChange,
  onEnded,
  pauseTrigger = false,
  cancelAutoPlay = false,
  autoPlay = false,
  autoPlayDelaySeconds = 0,
  onCountdownChange,
}) {
  const audioRef = useRef(null);
  const trackRef = useRef(null);
  const rafRef = useRef(null);
  const autoPlayHandledRef = useRef(false);
  const onCountdownRef = useRef(onCountdownChange);
  onCountdownRef.current = onCountdownChange;

  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [speed, setSpeed] = useState('1.0');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, [audioSrc]);
  const [countdownLeft, setCountdownLeft] = useState(() =>
    autoPlay && autoPlayDelaySeconds > 0 ? autoPlayDelaySeconds : 0
  );

  // Reset per question/audioSrc
  useEffect(() => {
    autoPlayHandledRef.current = false;
    setPlaying(false);
    setCurrentSec(0);
    setDurationSec(0);
    const nextDelay = autoPlay && autoPlayDelaySeconds > 0 ? autoPlayDelaySeconds : 0;
    setCountdownLeft(nextDelay);
    onCountdownRef.current?.(nextDelay);
    // Reset only when audioSrc / autoPlay config changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSrc, autoPlay, autoPlayDelaySeconds]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, Number(volumePct) / 100));
    }
  }, [volumePct]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number(speed) || 1;
    }
  }, [speed]);

  // Permanently cancels any pending auto-play countdown once user interacts / starts recording
  useEffect(() => {
    if (!cancelAutoPlay && !pauseTrigger) return;
    autoPlayHandledRef.current = true;
    setCountdownLeft((prev) => {
      if (prev > 0) onCountdownRef.current?.(0);
      return 0;
    });
  }, [cancelAutoPlay, pauseTrigger]);

  // Only pause audio while microphone is actively recording (never block post-recording manual Play)
  useEffect(() => {
    if (pauseTrigger && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [pauseTrigger]);

  // Countdown tick -> trigger autoPlay strictly once before recording starts
  useEffect(() => {
    if (!autoPlay || !audioSrc || autoPlayHandledRef.current || pauseTrigger || cancelAutoPlay) {
      return undefined;
    }

    if (countdownLeft > 0) {
      const timer = setTimeout(() => {
        if (autoPlayHandledRef.current) return;
        const next = countdownLeft - 1;
        setCountdownLeft(next);
        onCountdownRef.current?.(next);
      }, 1000);
      return () => clearTimeout(timer);
    }

    autoPlayHandledRef.current = true;
    const el = audioRef.current;
    if (el) {
      el.playbackRate = Number(speed) || 1;
      el.play().catch(() => {});
    }
    return undefined;
    // Intentionally trigger autoPlay once when countdown hits 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSrc, autoPlay, countdownLeft, pauseTrigger, cancelAutoPlay]);

  // Smooth 60fps progress animation while playing
  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }

    const tick = () => {
      const el = audioRef.current;
      if (el && Number.isFinite(el.currentTime)) {
        setCurrentSec(el.currentTime);
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDurationSec(el.duration);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing]);

  const notifyPlaying = (nextPlaying) => {
    setPlaying(nextPlaying);
    onPlayingChange?.(nextPlaying);
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    autoPlayHandledRef.current = true;
    if (countdownLeft > 0) {
      setCountdownLeft(0);
      onCountdownRef.current?.(0);
    }
    if (!el.paused) {
      el.pause();
    } else {
      document.querySelectorAll('audio[data-practice-recording]').forEach((other) => {
        if (!other.paused) other.pause();
      });
      if (el.ended || (Number.isFinite(el.duration) && el.duration > 0 && el.currentTime >= el.duration - 0.05)) {
        el.currentTime = 0;
        setCurrentSec(0);
      }
      el.playbackRate = Number(speed) || 1;
      el.play().catch(() => notifyPlaying(false));
    }
  };

  const seekAtClientX = (clientX) => {
    const el = audioRef.current;
    const track = trackRef.current;
    if (!el || !track || !durationSec) return;
    const rect = track.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextSec = ratio * durationSec;
    el.currentTime = nextSec;
    setCurrentSec(nextSec);
  };

  const progressPct =
    durationSec > 0 ? Math.max(0, Math.min(100, (currentSec / durationSec) * 100)) : 0;

  return (
    <div className="rounded-xl border border-[#8ce2dc] dark:border-teal-800 bg-white dark:bg-[#181c23] px-4 sm:px-5 py-3 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 shadow-2xs">
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          onPlay={() => notifyPlaying(true)}
          onPause={() => notifyPlaying(false)}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setDurationSec(dur);
          }}
          onDurationChange={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setDurationSec(dur);
          }}
          onEnded={() => {
            notifyPlaying(false);
            setCurrentSec(0);
            onEnded?.();
          }}
          className="hidden"
        />
      )}

      <button
        type="button"
        onClick={togglePlay}
        disabled={!audioSrc}
        aria-label={playing ? 'Pause prompt audio' : 'Play prompt audio'}
        className="size-9 rounded-full bg-[#ef8a52] hover:bg-[#dd7840] text-white flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-50"
      >
        {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
      </button>

      <div className="flex-1 min-w-[160px] space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium tabular-nums text-slate-600 dark:text-zinc-300">
          <span>{countdownLeft > 0 && !onCountdownChange ? `Audio starts in ${countdownLeft} sec` : formatTime(currentSec)}</span>
          <span>{formatTime(durationSec)}</span>
        </div>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(durationSec) || 0}
          aria-valuenow={Math.round(currentSec) || 0}
          onClick={(e) => seekAtClientX(e.clientX)}
          className="relative h-2 rounded-full bg-slate-200 dark:bg-zinc-700 cursor-pointer flex items-center"
        >
          <div
            className="h-full rounded-full bg-[#2cc3b9]"
            style={{ width: `${progressPct}%` }}
          />
          <span
            aria-hidden="true"
            className="absolute -translate-x-1/2 size-3.5 rounded-full bg-white border border-slate-200 shadow-sm pointer-events-none"
            style={{ left: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="relative flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setSpeedMenuOpen((p) => !p)}
          aria-label="Prompt audio speed"
          aria-expanded={speedMenuOpen}
          className="inline-flex items-center gap-1 rounded-full bg-[#45d0c7] hover:bg-[#32b9b0] px-2.5 py-0.5 text-xs font-bold text-white cursor-pointer"
        >
          <span>{speed}</span>
          {speedMenuOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {speedMenuOpen && (
          <div className="absolute right-20 bottom-8 z-30 w-16 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#181c23] py-1 shadow-xl text-center text-xs">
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

        <div className="inline-flex items-center gap-2 text-[#45d0c7]">
          <Volume2 className="w-4 h-4 shrink-0" />
          <input
            type="range"
            min={0}
            max={100}
            value={volumePct}
            onChange={(e) => onVolumeChange?.(Number(e.target.value))}
            aria-label="Prompt audio volume"
            className="recording-volume w-16 sm:w-20"
            style={{ '--volume': `${volumePct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
