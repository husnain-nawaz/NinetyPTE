import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Info, Loader2, Mic, RotateCcw, Sparkles, Square, Volume2 } from 'lucide-react';
import { createVoiceRecorderController } from '../../practice-arena/services/audioRecorder';
import { runQuickAudioCheck } from '../../practice-arena/services/aiScoringApi';
import { speakWord, stopPronunciation, VOICE_OPTIONS } from '../../practice-arena/services/pronunciation';

const pad2 = (num) => String(Math.max(0, Math.round(Number(num) || 0))).padStart(2, '0');

const PITCH_MAX_SECONDS = 10;
const SPEECH_MAX_SECONDS = 12;

function computeArcGeometry(pitchHz) {
  const clamped = pitchHz > 0 ? Math.max(65, Math.min(300, pitchHz)) : 0;
  const ratio = clamped > 0 ? Math.max(0.05, Math.min(1, (clamped - 65) / (300 - 65))) : 0;
  const theta = ratio * Math.PI;
  const cx = 60;
  const cy = 60;
  const r = 46;
  const endX = cx - r * Math.cos(theta);
  const endY = cy - r * Math.sin(theta);
  const needleX = cx - 34 * Math.cos(theta);
  const needleY = cy - 34 * Math.sin(theta);
  return { ratio, endX, endY, needleX, needleY };
}

/**
 * Real-time microphone Pitch Analyzer backed by Web Audio autocorrelation + Gemini verification.
 */
export function PitchAnalyzerCard() {
  const [analyzing, setAnalyzing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [pitchHz, setPitchHz] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stats, setStats] = useState({ min: 0, max: 0, avg: 0 });
  const [aiResult, setAiResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const recorderRef = useRef(null);
  const samplerRef = useRef(null);
  const samplesRef = useRef([]);
  const mountedRef = useRef(true);
  const finalizingRef = useRef(false);

  const clearSampler = () => {
    if (samplerRef.current) {
      clearInterval(samplerRef.current);
      samplerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearSampler();
      recorderRef.current?.abort();
      recorderRef.current = null;
    };
  }, []);

  const finalizeAnalysis = useCallback(async () => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    clearSampler();
    setAnalyzing(false);
    setMicLevel(0);

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      finalizingRef.current = false;
      return;
    }

    const recording = await recorder.stop();
    if (!mountedRef.current) return;

    const frames = samplesRef.current;
    const computedStats = frames.length
      ? {
          min: Math.min(...frames),
          max: Math.max(...frames),
          avg: Math.round(frames.reduce((sum, v) => sum + v, 0) / frames.length),
        }
      : { min: 0, max: 0, avg: 0 };
    setStats(computedStats);

    if (!recording || !recording.audioBase64 || (recording.isSilent && !frames.length)) {
      setPitchHz(0);
      setAiResult(null);
      setErrorMsg('No voice detected. Check microphone permission and speak clearly.');
      finalizingRef.current = false;
      return;
    }

    setVerifying(true);
    setErrorMsg('');
    try {
      const result = await runQuickAudioCheck({
        mode: 'pitch',
        audioBase64: recording.audioBase64,
        audioMimeType: recording.mimeType,
        measuredPitchHz: computedStats.avg,
        pitchRangeHz: computedStats,
        durationSeconds: recording.durationSeconds,
      });
      if (!mountedRef.current) return;
      setAiResult(result);
      const displayHz = result.voiceDetected ? (computedStats.avg || result.estimatedPitchHz || 0) : 0;
      setPitchHz(displayHz);
      if (!result.voiceDetected) {
        setStats({ min: 0, max: 0, avg: 0 });
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err?.message || 'Unable to verify pitch with Gemini right now.');
    } finally {
      if (mountedRef.current) setVerifying(false);
      finalizingRef.current = false;
    }
  }, []);

  const handleTogglePitch = async () => {
    if (verifying) return;
    if (analyzing) {
      finalizeAnalysis();
      return;
    }

    setErrorMsg('');
    setAiResult(null);
    setStats({ min: 0, max: 0, avg: 0 });
    setPitchHz(0);
    setElapsedSec(0);
    samplesRef.current = [];
    finalizingRef.current = false;

    const recorder = createVoiceRecorderController({
      maxSeconds: PITCH_MAX_SECONDS,
      playBeep: false,
      onDeadline: () => {
        if (mountedRef.current) finalizeAnalysis();
      },
    });
    recorderRef.current = recorder;

    const started = await recorder.start();
    if (!mountedRef.current) {
      recorder.abort();
      return;
    }
    if (!started.active) {
      recorderRef.current = null;
      setErrorMsg('Microphone unavailable. Allow browser mic access to measure real-time pitch.');
      return;
    }

    const startTime = Date.now();
    setAnalyzing(true);

    samplerRef.current = setInterval(() => {
      if (!recorderRef.current) return;
      const { level, pitchHz: liveHz } = recorderRef.current.sampleTelemetry();
      setMicLevel(level);
      setElapsedSec(Math.min(PITCH_MAX_SECONDS, Math.ceil((Date.now() - startTime) / 1000)));
      if (liveHz > 0) {
        samplesRef.current.push(liveHz);
        setPitchHz(liveHz);
        const frames = samplesRef.current;
        setStats({
          min: Math.min(...frames),
          max: Math.max(...frames),
          avg: Math.round(frames.reduce((sum, v) => sum + v, 0) / frames.length),
        });
      }
    }, 75);
  };

  const { ratio, endX, endY, needleX, needleY } = computeArcGeometry(pitchHz);
  const clarityOk = aiResult?.clarityStatus === 'Clear';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <h3 className="text-sm font-bold text-slate-800">Pitch Analyzer</h3>
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/70 px-2.5 py-0.5 text-[10px] font-bold text-[#0d5488] dark:text-sky-300">
          <Sparkles className="w-3 h-3" />
          <span>{analyzing ? `Live Mic ${elapsedSec}s` : verifying ? 'Gemini AI...' : 'Gemini AI'}</span>
        </span>
      </div>

      <div className="flex items-center gap-5">
        <svg className="w-36 h-20 shrink-0" viewBox="0 0 120 70" aria-hidden="true">
          <path d="M 14 60 A 46 46 0 0 1 106 60" fill="none" stroke="#e2e8f0" strokeWidth="12" strokeDasharray="3 3" />
          {ratio > 0 && (
            <path
              d={`M 14 60 A 46 46 0 0 1 ${endX.toFixed(1)} ${endY.toFixed(1)}`}
              fill="none"
              stroke={analyzing || aiResult?.voiceDetected ? '#0d5488' : '#64748b'}
              strokeWidth="12"
              strokeDasharray="3 3"
            />
          )}
          {ratio > 0 && (
            <line
              x1="60"
              y1="60"
              x2={needleX.toFixed(1)}
              y2={needleY.toFixed(1)}
              stroke="#0d5488"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          <circle cx="60" cy="60" r="4" fill={analyzing || ratio > 0 ? '#0d5488' : '#64748b'} />
        </svg>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1.5">
            <p className="text-2xl font-extrabold text-[#0d5488]">
              {pad2(pitchHz)} <span className="text-xs font-bold text-slate-400">HZ</span>
            </p>
            {stats.avg > 0 && (
              <span className="text-[11px] font-semibold text-slate-400 truncate">
                ({stats.min}–{stats.max})
              </span>
            )}
          </div>

          {analyzing ? (
            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0d5488] transition-all duration-75"
                  style={{ width: `${Math.max(8, Math.round(micLevel * 100))}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">Speak naturally, then click Stop & Verify.</p>
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-snug mt-1">
              {verifying
                ? 'Analyzing vocal pitch & mic clarity with Gemini...'
                : 'Measure your live mic pitch & verify clarity.'}
            </p>
          )}

          <button
            type="button"
            disabled={verifying}
            onClick={handleTogglePitch}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0d5488] hover:bg-[#093e66] disabled:opacity-60 text-white px-5 py-2 text-xs font-bold transition cursor-pointer"
          >
            {verifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {verifying ? 'Analyzing...' : analyzing ? 'Stop & Verify' : 'Start Analysis'}
            </span>
          </button>
        </div>
      </div>

      {aiResult && (
        <div className="mt-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/40 px-3.5 py-2.5 text-xs space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-bold">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                clarityOk
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {aiResult.clarityStatus} · {aiResult.clarityScore}%
            </span>
            <span className="text-slate-600 dark:text-slate-300">Tone: {aiResult.register}</span>
          </div>
          {aiResult.feedback && <p className="text-slate-600 dark:text-slate-300 leading-snug">{aiResult.feedback}</p>}
        </div>
      )}

      {errorMsg && (
        <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
      )}
    </div>
  );
}

/**
 * Real-time Speech Test (Gemini audio transcription + clarity check) & Listening Test
 * (Gemini prompt generation + Neural TTS playback + Gemini comprehension evaluation).
 */
export function SpeechListeningTestCard() {
  const [quickTestMode, setQuickTestMode] = useState('speech');
  const [responseText, setResponseText] = useState('');
  const [recording, setRecording] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [speechFeedback, setSpeechFeedback] = useState(null);

  const [listeningPrompt, setListeningPrompt] = useState('');
  const [listeningTopic, setListeningTopic] = useState('');
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [listeningFeedback, setListeningFeedback] = useState(null);
  const [showTargetPrompt, setShowTargetPrompt] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const recorderRef = useRef(null);
  const samplerRef = useRef(null);
  const finalizingRef = useRef(false);
  const pastPromptsRef = useRef([]);
  const mountedRef = useRef(true);
  const voiceIdxRef = useRef(0);

  const clearSampler = () => {
    if (samplerRef.current) {
      clearInterval(samplerRef.current);
      samplerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearSampler();
      recorderRef.current?.abort();
      recorderRef.current = null;
      stopPronunciation();
    };
  }, []);

  const fetchListeningPrompt = useCallback(async () => {
    setLoadingPrompt(true);
    setErrorMsg('');
    try {
      const res = await runQuickAudioCheck({
        mode: 'listening',
        action: 'prompt',
        excludeSentences: pastPromptsRef.current,
      });
      if (!mountedRef.current) return null;
      const sentence = String(res?.sentence || '').trim();
      if (sentence) {
        pastPromptsRef.current = [...pastPromptsRef.current.slice(-5), sentence];
        setListeningPrompt(sentence);
        setListeningTopic(res.topic || 'Academic Listening');
      }
      return sentence;
    } catch (err) {
      if (mountedRef.current) {
        setErrorMsg(err?.message || 'Unable to generate a Gemini listening prompt right now.');
      }
      return null;
    } finally {
      if (mountedRef.current) setLoadingPrompt(false);
    }
  }, []);

  const stopSpeechRecordingAndAnalyze = useCallback(async () => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    clearSampler();
    setRecording(false);
    setMicLevel(0);

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      finalizingRef.current = false;
      return;
    }

    const recorded = await recorder.stop();
    if (!mountedRef.current) return;

    if (!recorded || recorded.isSilent || !recorded.audioBase64) {
      setResponseText('');
      setSpeechFeedback(null);
      setErrorMsg('No clear speech detected — speak into your microphone and try again.');
      finalizingRef.current = false;
      return;
    }

    setEvaluating(true);
    setErrorMsg('');
    try {
      const result = await runQuickAudioCheck({
        mode: 'speech',
        audioBase64: recorded.audioBase64,
        audioMimeType: recorded.mimeType,
        durationSeconds: recorded.durationSeconds,
      });
      if (!mountedRef.current) return;
      setSpeechFeedback(result);
      if (result.englishSpeechDetected && result.transcript) {
        setResponseText(result.transcript);
      } else {
        setResponseText('');
        setErrorMsg(
          result.feedback || 'Only English speech is accepted — non-English words or gibberish were skipped.'
        );
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err?.message || 'Gemini speech analysis failed. Please try again.');
    } finally {
      if (mountedRef.current) setEvaluating(false);
      finalizingRef.current = false;
    }
  }, []);

  const handleSpeechMicClick = async () => {
    if (evaluating) return;
    if (recording) {
      stopSpeechRecordingAndAnalyze();
      return;
    }

    setErrorMsg('');
    setSpeechFeedback(null);
    setRecordSeconds(0);
    finalizingRef.current = false;

    const recorder = createVoiceRecorderController({
      maxSeconds: SPEECH_MAX_SECONDS,
      playBeep: false,
      onDeadline: () => {
        if (mountedRef.current) stopSpeechRecordingAndAnalyze();
      },
    });
    recorderRef.current = recorder;

    const started = await recorder.start();
    if (!mountedRef.current) {
      recorder.abort();
      return;
    }
    if (!started.active) {
      recorderRef.current = null;
      setErrorMsg('Microphone permission is required for the Speech Test.');
      return;
    }

    const startTime = Date.now();
    setRecording(true);
    samplerRef.current = setInterval(() => {
      if (!recorderRef.current) return;
      setMicLevel(recorderRef.current.sampleMicLevel());
      setRecordSeconds(Math.min(SPEECH_MAX_SECONDS, Math.ceil((Date.now() - startTime) / 1000)));
    }, 75);
  };

  const handlePlayListeningPrompt = async () => {
    if (loadingPrompt) return;
    if (playingAudio) {
      stopPronunciation();
      setPlayingAudio(false);
      return;
    }

    setErrorMsg('');
    const sentence = listeningPrompt || (await fetchListeningPrompt());
    if (!sentence || !mountedRef.current) return;

    const voiceOpt = { ...VOICE_OPTIONS[voiceIdxRef.current % 6], cloud: true };
    setPlayingAudio(true);
    speakWord(
      sentence,
      voiceOpt,
      0.95,
      (failed) => {
        if (!mountedRef.current) return;
        setPlayingAudio(false);
        if (failed) {
          setErrorMsg('Audio playback could not start. Click the speaker icon again.');
        }
      },
      () => {
        if (mountedRef.current) setPlayingAudio(true);
      }
    );
  };

  const handleCheckListeningResponse = async (e) => {
    if (e) e.preventDefault();
    if (evaluating || loadingPrompt) return;

    if (!listeningPrompt) {
      setErrorMsg('Click the speaker icon to generate and play an audio sentence first.');
      return;
    }
    if (!responseText.trim()) {
      setErrorMsg('Type what you heard in the response box first.');
      return;
    }

    setEvaluating(true);
    setErrorMsg('');
    try {
      const result = await runQuickAudioCheck({
        mode: 'listening',
        action: 'evaluate',
        targetPrompt: listeningPrompt,
        userResponse: responseText.trim(),
      });
      if (!mountedRef.current) return;
      setListeningFeedback(result);
      setShowTargetPrompt(true);
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMsg(err?.message || 'Unable to verify your listening answer with Gemini.');
    } finally {
      if (mountedRef.current) setEvaluating(false);
    }
  };

  const handleSwitchMode = (nextMode) => {
    if (nextMode === quickTestMode) return;
    clearSampler();
    recorderRef.current?.abort();
    recorderRef.current = null;
    finalizingRef.current = false;
    stopPronunciation();

    setQuickTestMode(nextMode);
    setRecording(false);
    setPlayingAudio(false);
    setEvaluating(false);
    setMicLevel(0);
    setRecordSeconds(0);
    setResponseText('');
    setSpeechFeedback(null);
    setListeningFeedback(null);
    setShowTargetPrompt(false);
    setErrorMsg('');

    if (nextMode === 'listening' && !listeningPrompt) {
      fetchListeningPrompt();
    }
  };

  const handleRefresh = () => {
    clearSampler();
    recorderRef.current?.abort();
    recorderRef.current = null;
    finalizingRef.current = false;
    stopPronunciation();

    setRecording(false);
    setPlayingAudio(false);
    setEvaluating(false);
    setMicLevel(0);
    setRecordSeconds(0);
    setResponseText('');
    setSpeechFeedback(null);
    setListeningFeedback(null);
    setShowTargetPrompt(false);
    setErrorMsg('');

    if (quickTestMode === 'listening') {
      voiceIdxRef.current += 1;
      fetchListeningPrompt();
    }
  };

  const ringScale = recording ? 1 + micLevel * 0.14 : 1;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
      <div className="grid grid-cols-2 rounded-full border border-slate-200 p-1 mb-4">
        <button
          type="button"
          onClick={() => handleSwitchMode('speech')}
          className={`rounded-full py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            quickTestMode === 'speech' ? 'bg-[#634ce6] text-white shadow-xs' : 'text-slate-600'
          }`}
        >
          Speech Test
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode('listening')}
          className={`rounded-full py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            quickTestMode === 'listening' ? 'bg-[#634ce6] text-white shadow-xs' : 'text-slate-600'
          }`}
        >
          Listening Test
        </button>
      </div>

      <div className="flex items-center gap-4">
        {quickTestMode === 'speech' ? (
          <button
            type="button"
            disabled={evaluating}
            onClick={handleSpeechMicClick}
            aria-label={recording ? 'Stop speech recording' : 'Start speech test recording'}
            className={`relative w-24 h-24 rounded-full border flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-60 ${
              recording
                ? 'border-[#634ce6] bg-[#efeafd] dark:bg-indigo-950/60'
                : 'border-indigo-100 bg-[#faf9ff] dark:bg-indigo-950/30 dark:border-indigo-900'
            }`}
          >
            {recording && (
              <span
                className="absolute inset-1 rounded-full border-2 border-[#634ce6]/35 transition-transform duration-75"
                style={{ transform: `scale(${ringScale.toFixed(2)})` }}
              />
            )}
            <span className="w-14 h-14 rounded-full border border-indigo-200 dark:border-indigo-700 flex items-center justify-center text-[#634ce6]">
              {evaluating ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : recording ? (
                <Square className="w-5 h-5 fill-current" />
              ) : (
                <Mic className="w-6 h-6" />
              )}
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled={loadingPrompt || evaluating}
            onClick={handlePlayListeningPrompt}
            aria-label={playingAudio ? 'Stop listening audio' : 'Play listening test audio'}
            className={`relative w-24 h-24 rounded-full border flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-60 ${
              playingAudio
                ? 'border-[#634ce6] bg-[#efeafd] dark:bg-indigo-950/60 animate-pulse'
                : 'border-indigo-100 bg-[#faf9ff] dark:bg-indigo-950/30 dark:border-indigo-900'
            }`}
          >
            <span className="w-14 h-14 rounded-full border border-indigo-200 dark:border-indigo-700 flex items-center justify-center text-[#634ce6]">
              {loadingPrompt ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : playingAudio ? (
                <Square className="w-5 h-5 fill-current" />
              ) : (
                <Volume2 className="w-6 h-6" />
              )}
            </span>
          </button>
        )}

        <form onSubmit={handleCheckListeningResponse} className="flex-1 min-w-0 space-y-2.5">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {quickTestMode === 'speech'
                ? evaluating
                  ? 'Gemini is transcribing & checking clarity...'
                  : recording
                    ? `Speaking (${recordSeconds}s) — click mic to stop.`
                    : 'Click mic and speak English — other languages skipped.'
                : loadingPrompt
                  ? 'Gemini is preparing a listening sentence...'
                  : playingAudio
                    ? 'Listening playback active — focus carefully.'
                    : listeningPrompt
                      ? `Click speaker to listen (${listeningTopic || 'Audio ready'}).`
                      : 'Click speaker to load & play a sentence.'}
            </span>
          </p>

          <input
            type="text"
            value={responseText}
            onChange={(e) => setResponseText(e.target.value)}
            readOnly={quickTestMode === 'speech' && (recording || evaluating)}
            placeholder={
              quickTestMode === 'speech'
                ? 'Gemini live transcript...'
                : 'Type what you heard...'
            }
            className="w-full rounded-full border border-slate-200 px-3.5 py-2 text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400"
          />

          <div className="flex flex-wrap items-center gap-2">
            {quickTestMode === 'listening' && (
              <button
                type="submit"
                disabled={evaluating || loadingPrompt || !listeningPrompt || !responseText.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#634ce6] hover:bg-[#523bc9] disabled:opacity-50 px-4 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
              >
                {evaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{evaluating ? 'Checking...' : 'Check'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={evaluating}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-300 px-4 py-1.5 text-xs font-semibold text-[#634ce6] hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{quickTestMode === 'listening' ? 'New Audio' : 'Refresh'}</span>
            </button>
          </div>
        </form>
      </div>

      {quickTestMode === 'speech' && speechFeedback?.voiceDetected && (
        <div className="mt-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/40 px-3.5 py-2.5 text-xs space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-bold">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                speechFeedback.clarityStatus === 'Clear'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {speechFeedback.clarityStatus} · {speechFeedback.clarityScore}%
            </span>
            {speechFeedback.skippedNonEnglishOrGibberish && (
              <span className="rounded-full px-2 py-0.5 text-[10px] bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                Non-English skipped
              </span>
            )}
            <span className="text-slate-600 dark:text-slate-300">
              Pron: {speechFeedback.pronunciationScore}/90 · Fluency: {speechFeedback.fluencyScore}/90
            </span>
          </div>
          {speechFeedback.feedback && (
            <p className="text-slate-600 dark:text-slate-300 leading-snug">{speechFeedback.feedback}</p>
          )}
        </div>
      )}

      {quickTestMode === 'listening' && listeningFeedback && (
        <div className="mt-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/40 px-3.5 py-2.5 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] ${
                listeningFeedback.matched
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {listeningFeedback.accuracyPct}% Match
            </span>
            {showTargetPrompt && listeningPrompt && (
              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">Gemini Evaluated</span>
            )}
          </div>
          {showTargetPrompt && listeningPrompt && (
            <p className="text-slate-700 dark:text-slate-200 font-medium">
              Target: <span className="font-normal">{listeningPrompt}</span>
            </p>
          )}
          {listeningFeedback.missedWords?.length > 0 && (
            <p className="text-amber-700 dark:text-amber-300">
              Missed / altered: {listeningFeedback.missedWords.join(', ')}
            </p>
          )}
          {listeningFeedback.feedback && (
            <p className="text-slate-600 dark:text-slate-300 leading-snug">{listeningFeedback.feedback}</p>
          )}
        </div>
      )}

      {errorMsg && (
        <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
      )}
    </div>
  );
}
