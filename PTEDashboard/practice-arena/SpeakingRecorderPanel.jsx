import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mic,
  Square,
  Volume2,
} from 'lucide-react';
import AudioWaveformPlayer from '../shared/history/AudioWaveformPlayer';
import AudioPromptPlayer from './AudioPromptPlayer';
import QuestionDifficultyBadge from './QuestionDifficultyBadge';

import {
  selectedAccent,
  selectAccent,
  speakWord,
  stopPronunciation,
  availableAccents,
  warmPronunciation,
  resolveQuestionPromptAudioUrl,
  loadProfileVolumePct,
  saveProfileVolumePct,
  pauseAllPageAudioPlayers,
} from './services/pronunciation';

function formatTimer(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${mins}:${rem}`;
}

function MicrophoneMeter({ recorderRef }) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.ceil((recorderRef.current?.sampleMicLevel() || 0) * 10);
      setLevel(prev => Math.max(next, prev - 1));
    }, 40);
    return () => clearInterval(timer);
  }, [recorderRef]);
  return (
    <div role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={10}
      aria-valuenow={level} className="flex h-full flex-col-reverse gap-0.5">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`flex-1 ${i < level ? 'bg-[#ffa57c]' : 'bg-[#fae3d8]'}`} />
      ))}
    </div>
  );
}

export default function SpeakingRecorderPanel({
  attemptNumber,
  taskMeta,
  activeQuestion,
  showAnswer,
  recorderState,
  prepSecondsLeft,
  recordElapsed,
  recordedAudioUrl = '',
  recordedMimeType,
  recordedDurationSec = 0,
  recordedWaveformBars = null,
  recorderRef,
  totalRecordSeconds = 35,
  onLookupWord,
  onStartRecording,
  onStopRecording,
  onPromptPlayingChange,
  onPromptWaitingChange,
  onPromptEnded,
  promptAudioWaiting,
  waitingForLectureVideo = false,
  autoPlayPrompt = true,
  volumePct: controlledVolumePct,
  onVolumeChange: onControlledVolumeChange,
  isQuestionReady = true,
  restrictionReason = '',
}) {
  const isRepeatSentence = taskMeta.slug === 'repeat-sentence';
  const promptDelaySeconds = isRepeatSentence ? 3 : attemptNumber > 0 ? 5 : 0;
  const [voiceOptions, setVoiceOptions] = useState(availableAccents);
  const [voiceId, setVoiceId] = useState(() => selectedAccent().id);
  const selectedVoice = voiceOptions.find(option => option.id === voiceId) || voiceOptions[0];
  const [voiceError, setVoiceError] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [readingState, setReadingState] = useState('idle');
  const reading = readingState === 'playing';
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [promptCountdownLeft, setPromptCountdownLeft] = useState(autoPlayPrompt ? promptDelaySeconds : 0);
  const stopReadingRef = useRef(null);
  const lectureVideoRef = useRef(null);
  const [fallbackVolumePct, setFallbackVolumePct] = useState(loadProfileVolumePct);
  const volumePct = controlledVolumePct ?? fallbackVolumePct;
  const setVolumePct = (nextVal) => {
    const safe = saveProfileVolumePct(nextVal);
    if (onControlledVolumeChange) {
      onControlledVolumeChange(safe);
    } else {
      setFallbackVolumePct(safe);
    }
  };
  const lectureHasOnlyVideo = Boolean(
    taskMeta.hasOptionalLectureVisuals &&
      activeQuestion.videoUrl &&
      !activeQuestion.audioUrl &&
      !String(activeQuestion.transcriptText || '').trim() &&
      !String(activeQuestion.contentSnippet || '').trim()
  );
  const promptContent = activeQuestion.transcriptText || activeQuestion.contentSnippet || taskMeta.promptText;
  const resolvedPromptAudioUrl =
    taskMeta.hasAudioPrompt && !lectureHasOnlyVideo
      ? resolveQuestionPromptAudioUrl(activeQuestion, taskMeta)
      : '';

  useEffect(() => {
    const request = new AbortController();
    let cloudIds = [];
    const refresh = () => setVoiceOptions(availableAccents(cloudIds));
    window.speechSynthesis?.addEventListener('voiceschanged', refresh);
    refresh();
    fetch('/api/practice/pronunciation/voices', { signal: request.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!request.signal.aborted && Array.isArray(data?.voices)) {
          cloudIds = data.voices;
          refresh();
        }
      })
      .catch(() => {});
    return () => {
      request.abort();
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh);
      stopReadingRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (selectedVoice) selectAccent(selectedVoice);
  }, [selectedVoice]);

  useEffect(() => {
    if (recorderState === 'starting') {
      stopReadingRef.current?.();
      if (lectureVideoRef.current && !lectureVideoRef.current.paused) {
        lectureVideoRef.current.pause();
      }
      pauseAllPageAudioPlayers();
    }
  }, [recorderState]);

  useEffect(() => {
    const onPreempt = (event) => {
      if (lectureVideoRef.current && event.detail?.exceptElement !== lectureVideoRef.current && !lectureVideoRef.current.paused) {
        lectureVideoRef.current.pause();
      }
    };
    window.addEventListener('practice-audio-preempt', onPreempt);
    return () => window.removeEventListener('practice-audio-preempt', onPreempt);
  }, []);

  useEffect(() => () => {
    stopReadingRef.current?.();
  }, [promptContent]);

  // Pre-warm the selected neural voice so clicking Play starts speaking right away.
  useEffect(() => {
    if (!promptContent || !selectedVoice?.cloud || activeQuestion.audioUrl) return undefined;
    const request = new AbortController();
    const timer = setTimeout(() => {
      warmPronunciation(promptContent, selectedVoice, request.signal);
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [promptContent, selectedVoice, activeQuestion.audioUrl]);

  const stopReading = () => stopReadingRef.current?.();

  const startReading = (option = selectedVoice) => {
    if (!promptContent || !option) return;
    selectAccent(option);
    setVoiceError(false);
    stopReading();
    setReadingState('loading');
    stopReadingRef.current = speakWord(
      promptContent,
      option,
      volumePct / 100,
      (failed) => {
        setVoiceError(failed);
        stopReadingRef.current = null;
        setReadingState('idle');
      },
      () => setReadingState('playing')
    );
  };

  const toggleReading = () => {
    setVoiceMenuOpen(false);
    if (stopReadingRef.current) stopReading();
    else startReading();
  };

  const isRecording = recorderState === 'recording';
  const isStarting = recorderState === 'starting';
  const isRecordingActive = isRecording || isStarting;
  const toggleRecording = isRecording ? onStopRecording : onStartRecording;
  const statusLabel = {
    starting: 'Recording',
    recording: 'Recording',
    stopping: 'Finishing recording',
    recorded: 'Recording Finished',
    unavailable: 'Ready to record',
  }[recorderState];
  const audioExtension = { 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }[recordedMimeType?.split(';')[0]] || 'webm';

  const isStopping = recorderState === 'stopping';
  const recordButtonDisabled = !isQuestionReady || isStarting || isStopping;
  const recorderPanelClickable = !recordButtonDisabled && (isRepeatSentence || !isRecordingActive);

  return (
    <div className="space-y-3.5">
      {/* Meta Status Row: Playing / Pre-Audio Countdown / Recording Status + Difficulty & Practiced Badges */}
      <div className="flex flex-col items-start gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="font-semibold text-slate-600">
          {!isQuestionReady ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600">
              <Lock className="size-3.5" />
              <span>Recording locked until question content is uploaded</span>
            </span>
          ) : taskMeta.hasAudioPrompt && audioPlaying ? (
            <span className="font-bold text-slate-800">Playing</span>
          ) : taskMeta.hasAudioPrompt && promptCountdownLeft > 0 && recorderState === 'idle' ? (
            <span className="font-semibold text-slate-700">
              {isRepeatSentence ? 'Beginning in' : 'Audio starts in'}{' '}
              <span className="font-bold text-[#1db3a8] tabular-nums">{isRepeatSentence ? String(promptCountdownLeft).padStart(2, '0') : promptCountdownLeft} sec</span>
            </span>
          ) : isRepeatSentence && recorderState === 'idle' && promptAudioWaiting ? (
            <span>Play the question audio to continue</span>
          ) : isRepeatSentence && !promptAudioWaiting ? (
            <span className="font-bold text-slate-800 dark:text-zinc-100">Completed</span>
          ) : lectureHasOnlyVideo && waitingForLectureVideo && recorderState === 'idle' ? (
            <span>Play the lecture video to continue</span>
          ) : recorderState === 'idle' ? (
            <span className="font-semibold text-slate-700">
              Recording in <span className="font-bold text-[#1db3a8] tabular-nums">{prepSecondsLeft} sec</span>
            </span>
          ) : !isRepeatSentence ? (
            <span className="font-semibold text-slate-700">{statusLabel}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 relative">
          <QuestionDifficultyBadge difficulty={activeQuestion.difficulty} />

          {(activeQuestion.prediction || activeQuestion.newPrediction) && (
            <span className="rounded bg-[#e3f4f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#1ea7a1]">
              Prediction
            </span>
          )}

          <span className="rounded bg-[#dff5e3] px-2.5 py-0.5 text-[11px] font-semibold text-[#289c46]">
            Practiced ({activeQuestion.practicedCount || 0})
          </span>
        </div>
      </div>

      {/* Audio / Image Prompt Extras matching Repeat Sentence horizontal teal+orange bar */}
      {taskMeta.hasAudioPrompt && !lectureHasOnlyVideo && (
        isQuestionReady ? (
          <AudioPromptPlayer
            audioSrc={resolvedPromptAudioUrl}
            compact={isRepeatSentence}
            volumePct={volumePct}
            onVolumeChange={setVolumePct}
            pauseTrigger={isRecordingActive}
            cancelAutoPlay={recorderState !== 'idle'}
            autoPlay={autoPlayPrompt && (promptDelaySeconds > 0 || taskMeta.slug === 'answer-short-question')}
            autoPlayDelaySeconds={promptDelaySeconds}
            onCountdownChange={(sec) => {
              setPromptCountdownLeft(sec);
              if (!isRepeatSentence) onPromptWaitingChange?.(sec > 0);
            }}
            onPlayingChange={(nextPlaying) => {
              setAudioPlaying(nextPlaying);
              onPromptPlayingChange?.(nextPlaying);
            }}
            onEnded={isRepeatSentence ? onPromptEnded : undefined}
          />
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex items-center gap-2.5 text-xs font-medium text-amber-800">
            <Lock className="size-4 shrink-0" />
            <span>{restrictionReason || 'Audio has not been uploaded yet for this question.'}</span>
          </div>
        )
      )}

      {taskMeta.hasOptionalLectureVisuals && (activeQuestion.videoUrl || activeQuestion.imageUrl) && (
        <div className="rounded-xl border border-[#8ce2dc] bg-white p-5 sm:p-6 flex flex-col items-center justify-center gap-4">
          {activeQuestion.videoUrl && (
            <video
              ref={lectureVideoRef}
              key={activeQuestion.videoUrl}
              src={activeQuestion.videoUrl}
              controls
              playsInline
              preload="metadata"
              onPlay={(event) => {
                stopPronunciation();
                pauseAllPageAudioPlayers(event.currentTarget);
                onPromptPlayingChange?.(true);
              }}
              onPause={() => onPromptPlayingChange?.(false)}
              onEnded={() => {
                onPromptPlayingChange?.(false);
                onPromptEnded?.();
              }}
              className="max-h-[340px] w-full max-w-2xl rounded-lg bg-black object-contain"
            />
          )}
          {activeQuestion.imageUrl && (
            <img
              src={activeQuestion.imageUrl}
              alt={activeQuestion.title || 'Lecture visual'}
              className="max-h-[340px] w-auto max-w-full rounded-lg object-contain bg-white"
            />
          )}
        </div>
      )}

      {taskMeta.hasImagePrompt && (
        <div className="rounded-xl border border-[#8ce2dc] bg-white p-5 sm:p-6 flex items-center justify-center min-h-[260px]">
          {activeQuestion.imageUrl ? (
            <img
              src={activeQuestion.imageUrl}
              alt={activeQuestion.title || 'Describe image visual'}
              className="max-h-[340px] w-auto max-w-full rounded-lg object-contain bg-white"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-center py-6">
              <div className="size-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                <ImageIcon className="size-6" />
              </div>
              <p className="text-sm font-semibold text-slate-600">No image uploaded yet</p>
              <p className="text-xs text-slate-400">Super Admin can add an image for this Describe Image question.</p>
            </div>
          )}
        </div>
      )}

      {/* Main Prompt Card with Bottom-Right Speaker Accent Selector */}
      {((!taskMeta.hasAudioPrompt && !taskMeta.hasImagePrompt) || showAnswer) && (
        isQuestionReady || showAnswer ? (
        <div className="rounded-xl border border-[#8ce2dc] bg-white px-5 pt-5 pb-4 space-y-4">
          <p className="text-sm sm:text-[15px] leading-relaxed text-slate-800">
            {String(promptContent || '').split(/(\p{L}+(?:['\u2019-]\p{L}+)*)/u).map((part, index) =>
              index % 2 ? (
                <button key={index} type="button" onClick={() => onLookupWord(part)}
                  className="cursor-pointer rounded-sm hover:bg-[#e2f9f7] hover:text-[#117e78] focus-visible:outline-2">
                  {part}
                </button>
              ) : part
            )}
          </p>

          {!voiceOptions.length && <p className="text-sm text-slate-600">Try Microsoft Edge with online voices enabled for natural English playback.</p>}
          {voiceError && <p role="status" className="text-sm text-slate-600">Voice playback failed. Try again or choose another voice.</p>}
          <div className="flex justify-end">
            <div className="relative inline-flex items-center rounded-full bg-[#24b9ae] pl-2.5 pr-1 py-1 gap-1.5 shadow-2xs">
              <button
                type="button"
                disabled={!selectedVoice && readingState === 'idle'}
                onClick={toggleReading}
                aria-label={readingState === 'loading' ? 'Cancel model reading' : reading ? 'Stop model reading' : 'Listen to model reading'}
                className="text-white hover:opacity-90 cursor-pointer"
              >
                {readingState === 'loading' ? <Loader2 className="size-3.5 animate-spin" /> : reading ? <Square className="size-3.5 fill-current" /> : <Volume2 className="size-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setVoiceMenuOpen((p) => !p)}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                <span>{selectedVoice?.label || 'Select voice'}</span>
                <ChevronDown className="w-3 h-3 text-[#24b9ae]" />
              </button>

              {voiceMenuOpen && (
                <div className="absolute right-0 top-9 z-30 w-40 max-h-64 overflow-y-auto rounded-xl border border-slate-100 bg-white py-1 shadow-xl text-xs">
                  {voiceOptions.length === 0 ? (
                    <span className="block px-3.5 py-2 text-[11px] text-slate-400">
                      Loading voices...
                    </span>
                  ) : (
                    voiceOptions.map((opt) => {
                      const active = opt.id === selectedVoice?.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            selectAccent(opt);
                            setVoiceId(opt.id);
                            setVoiceMenuOpen(false);
                            startReading(opt);
                          }}
                          className={`block w-full px-3.5 py-2 text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#45d0c7] text-white font-bold'
                              : 'text-slate-700 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        ) : (
          <div className="rounded-xl border border-[#8ce2dc] bg-white px-5 py-8 flex flex-col items-center justify-center gap-2 text-center">
            <div className="size-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Lock className="size-5" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Question passage not uploaded yet</p>
            <p className="text-xs text-slate-500">
              {restrictionReason || 'Super Admin must add this passage before recording is enabled.'}
            </p>
          </div>
        )
      )}

      {/* Recorder Box: Idle / Live Mic Recording vs Real Post-Record Waveform Player */}
      <div className="space-y-1.5">
        {taskMeta.hasAudioPrompt && isQuestionReady && !isRepeatSentence && (
          <p className={`text-xs font-medium text-slate-700 dark:text-zinc-200 ${recorderState === 'idle' ? '' : 'invisible'}`}>
            Recording will start soon
          </p>
        )}
        {recorderState === 'recorded' ? (
        <AudioWaveformPlayer
          key={recordedAudioUrl}
          taskCode={taskMeta.code}
          audioUrl={recordedAudioUrl}
          waveformBars={recordedWaveformBars}
          durationSeconds={recordedDurationSec || recordElapsed}
          downloadName={`${taskMeta.code}-${activeQuestion.id}-voice.${audioExtension}`}
          volume={volumePct}
          onVolumeChange={setVolumePct}
        />
      ) : (
          <div className={`relative flex min-h-[188px] flex-col justify-end rounded-xl bg-[#fcf3ee] px-4 pb-6 pt-8 text-slate-950 dark:bg-[#352920] dark:text-white sm:px-6 ${!isQuestionReady ? 'opacity-65' : ''}`}>
          {!isQuestionReady ? (
            <span className="self-center inline-flex items-center gap-2 text-sm sm:text-base font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="size-4 shrink-0" />
              <span>Recording Locked</span>
            </span>
          ) : isRecordingActive || isStopping ? (
            (!isRepeatSentence || isRecording) && (
              <button type="button" onClick={onStopRecording} disabled={isStarting || isStopping}
                className="relative z-10 self-center text-lg font-semibold enabled:cursor-pointer disabled:cursor-default sm:text-xl">
                {isStarting ? 'Starting recording' : isStopping ? statusLabel : 'Click to Stop'}
              </button>
            )
          ) : (
            <button type="button" onClick={onStartRecording} className="relative z-10 self-center cursor-pointer text-lg font-semibold sm:text-xl">
              Click to Start
            </button>
          )}
          <div className="flex items-center gap-3 sm:gap-5">
            <button type="button" onClick={toggleRecording} disabled={recordButtonDisabled}
              aria-label={isRecordingActive ? 'Stop recording' : 'Start recording'}
              className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-[#ef945d] text-white enabled:cursor-pointer disabled:cursor-default sm:size-14
                ${!isQuestionReady ? 'opacity-50' : ''}
                ${recorderPanelClickable ? 'after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2' : ''}`}>
              {!isQuestionReady ? <Lock className="size-5" /> : isRecordingActive ? <Square className="size-5 fill-current" /> : <Mic className="size-7" />}
            </button>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex justify-between text-base font-semibold tabular-nums sm:text-xl">
                <span>{formatTimer(recordElapsed)}</span><span>{formatTimer(totalRecordSeconds)}</span>
              </div>
              <div className="h-3.5 overflow-hidden rounded-full bg-[#e3dad5]">
                <div className="h-full" style={{
                  width: `${Math.min(100, Math.max(0, (recordElapsed / totalRecordSeconds) * 100))}%`,
                  background: 'repeating-linear-gradient(45deg,#13c9c8 0 13px,#37d5d2 13px 26px)',
                }} />
              </div>
            </div>
            <div className="h-[68px] w-7 shrink-0 sm:w-12">
              {isRecordingActive && <MicrophoneMeter recorderRef={recorderRef} />}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
