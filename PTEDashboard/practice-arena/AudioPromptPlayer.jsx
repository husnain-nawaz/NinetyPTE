import { useEffect, useRef, useState } from 'react';
import AudioWaveformPlayer from '../shared/history/AudioWaveformPlayer';

export default function AudioPromptPlayer({
  audioSrc = '',
  audioLabel = 'prompt audio',
  speechText = '',
  volumePct = 80,
  onVolumeChange,
  onPlayingChange,
  onPlaybackStarted,
  onEnded,
  onAutoPlayBlocked,
  pauseTrigger = false,
  cancelAutoPlay = false,
  autoPlay = false,
  autoPlayDelaySeconds = 0,
  onCountdownChange,
  compact = true,
}) {
  const audioRef = useRef(null);
  const autoPlayHandledRef = useRef(false);
  const onCountdownRef = useRef(onCountdownChange);
  onCountdownRef.current = onCountdownChange;
  const onAutoPlayBlockedRef = useRef(onAutoPlayBlocked);
  onAutoPlayBlockedRef.current = onAutoPlayBlocked;

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, [audioSrc]);
  const [countdownLeft, setCountdownLeft] = useState(() =>
    autoPlay && autoPlayDelaySeconds > 0 ? autoPlayDelaySeconds : 0
  );
  const countdownRef = useRef(countdownLeft);

  // Reset per question/audioSrc
  useEffect(() => {
    autoPlayHandledRef.current = false;
    const nextDelay = autoPlay && audioSrc && autoPlayDelaySeconds > 0 ? autoPlayDelaySeconds : 0;
    countdownRef.current = nextDelay;
    setCountdownLeft(nextDelay);
    onCountdownRef.current?.(nextDelay);
    // Reset only when audioSrc / autoPlay config changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSrc, autoPlay, autoPlayDelaySeconds]);

  // Permanently cancels any pending auto-play countdown once user interacts / starts recording
  useEffect(() => {
    if (!cancelAutoPlay && !pauseTrigger) return;
    autoPlayHandledRef.current = true;
    if (countdownRef.current > 0) {
      countdownRef.current = 0;
      setCountdownLeft(0);
      onCountdownRef.current?.(0);
    }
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

    if (countdownRef.current > 0) {
      const timer = setTimeout(() => {
        if (autoPlayHandledRef.current) return;
        const next = --countdownRef.current;
        setCountdownLeft(next);
        onCountdownRef.current?.(next);
      }, 1000);
      return () => clearTimeout(timer);
    }

    autoPlayHandledRef.current = true;
    const el = audioRef.current;
    if (el) {
      el.play().catch(() => {
        onAutoPlayBlockedRef.current?.();
      });
    }
    return undefined;
    // Intentionally trigger autoPlay once when countdown hits 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSrc, autoPlay, autoPlayDelaySeconds, countdownLeft, pauseTrigger, cancelAutoPlay]);

  return (
    <div>
      {countdownLeft > 0 && !onCountdownChange && <p className="text-xs">Audio starts in {countdownLeft} sec</p>}
      <AudioWaveformPlayer
        key={audioSrc}
        audioUrl={audioSrc}
        audioLabel={audioLabel}
        speechText={speechText}
        compact={compact}
        playDisabled={compact && pauseTrigger}
        pausePreview={pauseTrigger}
        startSpeechPreview={autoPlay && !audioSrc && !cancelAutoPlay && !pauseTrigger}
        preload={autoPlay && !cancelAutoPlay && !pauseTrigger && countdownLeft <= 1 ? 'auto' : 'none'}
        mediaRef={audioRef}
        volume={volumePct}
        onVolumeChange={onVolumeChange}
        onPlayingChange={onPlayingChange}
        onPlaybackStarted={onPlaybackStarted}
        onEnded={onEnded}
        onManualPlay={() => {
          autoPlayHandledRef.current = true;
          countdownRef.current = 0;
          setCountdownLeft(0);
          onCountdownRef.current?.(0);
        }}
      />
    </div>
  );
}
