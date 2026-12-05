import { useEffect, useState } from 'react';
import AudioWaveformPlayer from '../../shared/history/AudioWaveformPlayer';

/**
 * Reusable Pearson-style blue (#3792b5) audio prompt box used across
 * Speaking audio items and all Listening mock test items.
 */
export default function PearsonAudioClipPlayer({
  promptSpeechText,
  delaySeconds = 6,
  playDuration = 6,
  initialCompleted = false,
  onStartPlayback,
  onCompletePlayback,
}) {
  const [clipPhase, setClipPhase] = useState(initialCompleted ? 'done' : 'delay'); // 'delay' | 'playing' | 'done'
  const [delayLeft, setDelayLeft] = useState(delaySeconds);
  const [playElapsed, setPlayElapsed] = useState(0);
  const [volume, setVolume] = useState(85);

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore speech synthesis cleanup errors
      }
    };
  }, []);

  const triggerPlayNow = () => {
    setClipPhase('playing');
    setPlayElapsed(1);
    onStartPlayback?.();

    try {
      if ('speechSynthesis' in window && promptSpeechText) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(promptSpeechText);
        utterance.volume = Math.max(0.1, volume / 100);
        utterance.rate = 0.96;
        window.speechSynthesis.speak(utterance);
      }
    } catch {
      // Fallback silently when SpeechSynthesis is restricted
    }
  };

  useEffect(() => {
    if (clipPhase === 'done') return undefined;

    const timer = setInterval(() => {
      if (clipPhase === 'delay') {
        setDelayLeft((prev) => {
          if (prev > 1) return prev - 1;
          triggerPlayNow();
          return 0;
        });
      } else if (clipPhase === 'playing') {
        setPlayElapsed((prev) => {
          if (prev < playDuration) return prev + 1;
          setClipPhase('done');
          onCompletePlayback?.();
          return playDuration;
        });
      }
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipPhase, playDuration]);

  return (
    <div className="w-full max-w-xl space-y-2">
      <p className="min-h-4 text-xs text-slate-600">
        {clipPhase === 'delay' ? `The clip will begin in ${delayLeft} seconds` : clipPhase === 'done' ? 'Completed' : ''}
      </p>
      <AudioWaveformPlayer
        audioLabel="exam prompt"
        durationSeconds={playDuration}
        seedKey={promptSpeechText}
        volume={volume}
        onVolumeChange={setVolume}
        playDisabled={clipPhase !== 'delay'}
        allowScrub={false}
        timedPlayback={{ seconds: clipPhase === 'done' ? playDuration : playElapsed, playing: clipPhase === 'playing', onStart: triggerPlayNow }}
      />
    </div>
  );
}
