import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Info,
  Loader2,
  Mic,
  Pause,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import AudioWaveformPlayer from '../shared/history/AudioWaveformPlayer';

import {
  selectedAccent,
  selectAccent,
  speakWord,
  availableAccents,
  warmPronunciation,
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
      aria-valuenow={level} className="flex h-14 w-7 shrink-0 flex-col-reverse gap-0.5 sm:w-12">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`flex-1 ${i < level ? 'bg-[#ffa57c]' : 'bg-[#fae3d8]'}`} />
      ))}
    </div>
  );
}

export default function SpeakingRecorderPanel({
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
}) {
  const [voiceOptions, setVoiceOptions] = useState(availableAccents);
  const [voiceId, setVoiceId] = useState(() => selectedAccent().id);
  const selectedVoice = voiceOptions.find(option => option.id === voiceId) || voiceOptions[0];
  const [voiceError, setVoiceError] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [readingState, setReadingState] = useState('idle');
  const reading = readingState === 'playing';
  const [audioPlaying, setAudioPlaying] = useState(false);
  const stopReadingRef = useRef(null);
  const promptPlaying = activeQuestion.audioUrl ? audioPlaying : reading;
  const [volumePct, setVolumePct] = useState(85);
  const [difficultyInfoOpen, setDifficultyInfoOpen] = useState(false);
  const promptAudioElRef = useRef(null);
  const promptContent = activeQuestion.transcriptText || activeQuestion.contentSnippet || taskMeta.promptText;

  useEffect(() => {
    if (promptAudioElRef.current) {
      promptAudioElRef.current.volume = volumePct / 100;
    }
  }, [volumePct]);

  useEffect(() => {
    const request = new AbortController();
    let cloudIds = [];
    const refresh = () => setVoiceOptions(availableAccents(cloudIds));
    window.speechSynthesis?.addEventListener('voiceschanged', refresh);
    refresh();
    fetch('/api/practice/pronunciation/voices', { signal: request.signal })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!request.signal.aborted && Array.isArray(data?.voices)) {
          cloudIds = data.voices;
          refresh();
        }
      }).catch(() => {});
    return () => {
      request.abort();
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh);
      stopReadingRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (selectedVoice) selectAccent(selectedVoice);
  }, [selectedVoice]);

  // Pre-warm the selected neural voice so clicking Play starts speaking right away.
  useEffect(() => {
    if (!promptContent || !selectedVoice?.cloud) return undefined;
    const request = new AbortController();
    const timer = setTimeout(() => {
      warmPronunciation(promptContent, selectedVoice, request.signal);
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [promptContent, selectedVoice]);

  useEffect(() => {
    if (recorderState === 'starting') promptAudioElRef.current?.pause();
  }, [recorderState]);

  const stopReading = () => stopReadingRef.current?.();

  const startReading = (option = selectedVoice) => {
    if (!promptContent || !option) return;
    selectAccent(option);
    setVoiceError(false);
    promptAudioElRef.current?.pause();
    stopReading();
    setReadingState('loading');
    stopReadingRef.current = speakWord(promptContent, option, volumePct / 100, failed => {
      setVoiceError(failed);
      stopReadingRef.current = null;
      setReadingState('idle');
    }, () => setReadingState('playing'));
  };

  const toggleReading = () => {
    setVoiceMenuOpen(false);
    if (stopReadingRef.current) stopReading();
    else startReading();
  };

  const handleToggleUploadedPromptAudio = () => {
    const audio = promptAudioElRef.current;
    if (!audio) return toggleReading();
    if (!audio.paused) audio.pause();
    else {
      if (stopReadingRef.current) stopReading();
      audio.play().catch(() => setAudioPlaying(false));
    }
  };

  const isRecording = recorderState === 'recording';
  const isStarting = recorderState === 'starting';
  const toggleRecording = isRecording ? onStopRecording : onStartRecording;
  const statusLabel = {
    starting: 'Connecting microphone',
    recording: 'Recording',
    stopping: 'Finishing recording',
    recorded: 'Recording Finished',
    unavailable: 'Ready to record',
  }[recorderState];
  const audioExtension = { 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' }[recordedMimeType?.split(';')[0]] || 'webm';

  const isStopping = recorderState === 'stopping';

  return (
    <div className="space-y-3.5">
      {/* Meta Status Row: Countdown / Recording Status + Difficulty & Practiced Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-semibold text-slate-600">
          {recorderState === 'idle' ? (
            <>
              <span>Recording in </span>
              <span className="font-bold text-[#1db3a8] tabular-nums">{prepSecondsLeft} sec</span>
            </>
          ) : (
            <span className="font-semibold text-slate-700">{statusLabel}</span>
          )}
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setDifficultyInfoOpen((p) => !p)}
            className="inline-flex items-center gap-1 rounded bg-[#fdf2e6] px-2.5 py-0.5 text-[11px] font-semibold text-[#e67e22] cursor-pointer"
          >
            <span>{activeQuestion.difficulty || 'Medium'}</span>
            <Info className="w-3 h-3" />
          </button>

          {difficultyInfoOpen && (
            <div className="absolute right-16 top-6 z-20 w-56 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600 shadow-lg">
              Difficulty rating is aggregated from recent student attempts on #{activeQuestion.id}.
            </div>
          )}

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

      {/* Audio / Image Prompt Extras when task requires them */}
      {taskMeta.hasAudioPrompt && (
        <div className="rounded-xl border border-slate-200/90 bg-slate-50 px-4 py-3 flex items-center gap-3">
          {activeQuestion.audioUrl && (
            <audio
              ref={promptAudioElRef}
              src={activeQuestion.audioUrl}
              onPlay={() => setAudioPlaying(true)}
              onPause={() => setAudioPlaying(false)}
              onEnded={() => setAudioPlaying(false)}
              className="hidden"
            />
          )}
          <button
            type="button"
            onClick={handleToggleUploadedPromptAudio}
            aria-label={promptPlaying ? 'Pause prompt audio' : 'Play prompt audio'}
            className="w-8 h-8 rounded-full bg-[#0d5488] hover:bg-[#093e66] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            {promptPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <span className="text-[11px] font-mono font-semibold text-slate-600 shrink-0">
            {activeQuestion.audioUrl ? 'AUDIO' : 'TTS'}
          </span>
          <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
            <div className={`h-full rounded-full bg-[#00b4c6] transition-all ${promptPlaying ? 'w-1/2' : 'w-0'}`} />
          </div>
          <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
        </div>
      )}

      {taskMeta.hasImagePrompt && (
        <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-5 flex flex-col sm:flex-row items-center gap-6">
          {activeQuestion.imageUrl ? (
            <img
              src={activeQuestion.imageUrl}
              alt={activeQuestion.title}
              className="max-h-48 w-auto rounded-xl border border-slate-200 object-contain bg-white"
            />
          ) : (
            <div className="flex items-end gap-3 h-28 px-4 pt-4 pb-2 border-l-2 border-b-2 border-slate-300">
              <div className="w-8 h-12 rounded-t bg-[#0d5488]" />
              <div className="w-8 h-20 rounded-t bg-[#00b4c6]" />
              <div className="w-8 h-16 rounded-t bg-[#eb8c44]" />
              <div className="w-8 h-24 rounded-t bg-[#22c55e]" />
            </div>
          )}
          <div className="space-y-1 text-center sm:text-left">
            <span className="inline-block rounded-full bg-[#e5f0fa] px-2.5 py-0.5 text-[11px] font-bold text-[#0c4a7e]">
              {activeQuestion.imageType || 'Chart Visual'}
            </span>
            <h3 className="text-sm font-bold text-slate-800">{activeQuestion.title}</h3>
            <p className="text-xs text-slate-500 max-w-md">{activeQuestion.contentSnippet || taskMeta.promptText}</p>
          </div>
        </div>
      )}

      {/* Main Prompt Card with Bottom-Right Speaker Accent Selector */}
      {((!taskMeta.hasAudioPrompt && !taskMeta.hasImagePrompt) || showAnswer) && (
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
      )}

      {/* Recorder Box: Idle / Live Mic Recording vs Real Post-Record Waveform Player */}
      {recorderState === 'recorded' ? (
        <AudioWaveformPlayer
          key={recordedAudioUrl}
          audioUrl={recordedAudioUrl}
          waveformBars={recordedWaveformBars}
          durationSeconds={recordedDurationSec || recordElapsed}
          downloadName={`${taskMeta.code}-${activeQuestion.id}-voice.${audioExtension}`}
          volume={volumePct}
          onVolumeChange={setVolumePct}
        />
      ) : (
        <div className="flex min-h-[188px] flex-col justify-end rounded-xl bg-[#fcf3ee] px-4 pb-6 pt-8 text-slate-950 dark:bg-[#352920] dark:text-white sm:px-6">
          <button type="button" onClick={toggleRecording} disabled={isStarting || isStopping}
            className="self-center text-lg font-semibold disabled:cursor-wait sm:text-xl">
            {isStarting || isStopping ? statusLabel : isRecording ? 'Click to Stop' : 'Click to Start'}
          </button>
          <div className="flex items-center gap-3 sm:gap-5">
            <button type="button" onClick={toggleRecording} disabled={isStarting || isStopping}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
              className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#ef945d] text-white sm:size-14">
              {isStarting || isStopping ? <Loader2 className="size-6 animate-spin" />
                : isRecording ? <Square className="size-5 fill-current" /> : <Mic className="size-7" />}
            </button>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex justify-between text-base font-semibold tabular-nums sm:text-xl">
                <span>{formatTimer(recordElapsed)}</span><span>{formatTimer(totalRecordSeconds)}</span>
              </div>
              <div className="h-3.5 overflow-hidden rounded-full bg-[#e3dad5]">
                <div className="h-full transition-[width] duration-300" style={{
                  width: `${Math.min(100, recordElapsed / totalRecordSeconds * 100)}%`,
                  background: 'repeating-linear-gradient(45deg,#13c9c8 0 13px,#37d5d2 13px 26px)',
                }} />
              </div>
            </div>
            {isRecording && <MicrophoneMeter recorderRef={recorderRef} />}
          </div>
        </div>
      )}
    </div>
  );
}
