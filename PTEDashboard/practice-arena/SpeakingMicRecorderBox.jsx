import { Lock, Mic, Square } from 'lucide-react';
import AudioWaveformPlayer from '../shared/history/AudioWaveformPlayer';

function defaultFormatTimer(totalSec = 0) {
  const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Shared parent Speaking Recorder box used across every Speaking module
 * so styling, timer bar, meter, and strictly "Click to Start" / "Click to Stop"
 * center controls behave identically on every question type.
 */
export default function SpeakingMicRecorderBox({
  taskCode,
  questionId,
  recorderState = 'idle',
  isQuestionReady = true,
  hasAudioPrompt = false,
  isRepeatSentence = false,
  onStartRecording,
  onStopRecording,
  recordElapsed = 0,
  totalRecordSeconds = 40,
  recordedAudioUrl = '',
  recordedWaveformBars = [],
  recordedDurationSec = 0,
  audioExtension = 'webm',
  volumePct = 80,
  onVolumeChange,
  micMeter = null,
  formatTimer = defaultFormatTimer,
}) {
  const isRecording = recorderState === 'recording';
  const isStarting = recorderState === 'starting';
  const isStopping = recorderState === 'stopping';
  const isRecordingActive = isRecording || isStarting;
  const isInRecordingPhase = isRecordingActive || isStopping;
  const recordButtonDisabled = !isQuestionReady || isStarting || isStopping;
  const panelClickable = !recordButtonDisabled;
  const toggleRecording = isRecording ? onStopRecording : onStartRecording;

  return (
    <div className="space-y-1.5">
      {hasAudioPrompt && isQuestionReady && !isRepeatSentence && (
        <p className={`text-xs font-medium text-slate-700 dark:text-zinc-200 ${recorderState === 'idle' ? '' : 'invisible'}`}>
          Recording will start soon
        </p>
      )}
      {recorderState === 'recorded' ? (
        <AudioWaveformPlayer
          key={recordedAudioUrl}
          taskCode={taskCode}
          audioUrl={recordedAudioUrl}
          waveformBars={recordedWaveformBars}
          durationSeconds={recordedDurationSec || recordElapsed}
          downloadName={`${taskCode}-${questionId}-voice.${audioExtension}`}
          volume={volumePct}
          onVolumeChange={onVolumeChange}
        />
      ) : (
        <div
          className={`relative flex min-h-[188px] flex-col justify-end rounded-xl bg-theme-accent-soft px-4 pb-6 pt-8 text-slate-950 dark:bg-theme-primary/15 dark:text-white sm:px-6 ${!isQuestionReady ? 'opacity-65' : ''}`}
        >
          {!isQuestionReady ? (
            <span className="self-center inline-flex items-center gap-2 text-sm sm:text-base font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="size-4 shrink-0" />
              <span>Recording Locked</span>
            </span>
          ) : isInRecordingPhase ? (
            <button
              type="button"
              onClick={onStopRecording}
              disabled={isStarting || isStopping}
              className="relative z-10 self-center text-lg font-semibold enabled:cursor-pointer disabled:cursor-default sm:text-xl"
            >
              Click to Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartRecording}
              className="relative z-10 self-center cursor-pointer text-lg font-semibold sm:text-xl"
            >
              Click to Start
            </button>
          )}
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={toggleRecording}
              disabled={recordButtonDisabled}
              aria-label={isInRecordingPhase ? 'Stop recording' : 'Start recording'}
              className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-theme-primary text-theme-on-primary enabled:cursor-pointer enabled:hover:bg-theme-primary-hover enabled:hover:text-theme-on-primary-hover disabled:cursor-default sm:size-14 ${
                !isQuestionReady ? 'opacity-50' : ''
              } ${panelClickable ? 'after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2' : ''}`}
            >
              {!isQuestionReady ? (
                <Lock className="size-5" />
              ) : isInRecordingPhase ? (
                <Square className="size-5 fill-current" />
              ) : (
                <Mic className="size-7" />
              )}
            </button>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex justify-between text-base font-semibold tabular-nums sm:text-xl">
                <span>{formatTimer(recordElapsed)}</span>
                <span>{formatTimer(totalRecordSeconds)}</span>
              </div>
              <div className="h-3.5 overflow-hidden rounded-full bg-theme-primary/20">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, (recordElapsed / totalRecordSeconds) * 100))}%`,
                    background: 'repeating-linear-gradient(45deg, var(--theme-primary) 0 13px, var(--theme-primary-hover) 13px 26px)',
                  }}
                />
              </div>
            </div>
            <div className="h-[68px] w-7 shrink-0 sm:w-12">{isRecordingActive ? micMeter : null}</div>
          </div>
        </div>
      )}
    </div>
  );
}
