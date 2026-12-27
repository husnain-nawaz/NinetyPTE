import { useEffect } from 'react';
import AudioWaveformPlayer from './AudioWaveformPlayer';
import { Globe, Mic, Volume2, X } from 'lucide-react';
import { speakWord as playNeuralVoice, stopPronunciation, VOICE_OPTIONS } from '../../practice-arena/services/pronunciation';
import CyanBarsLoader from '../CyanBarsLoader';

function speakWord(word, lang) {
  const voiceOption =
    VOICE_OPTIONS.find((v) => v.lang.toLowerCase() === String(lang || '').toLowerCase()) ||
    VOICE_OPTIONS[0];
  playNeuralVoice(word, voiceOption, 1);
}

function getAccuracyTheme(pct) {
  if (pct >= 80) {
    return {
      text: 'text-emerald-600',
      bar: 'bg-emerald-600',
      badge: 'bg-emerald-600 text-white',
      label: 'Good',
    };
  }
  if (pct >= 50) {
    return {
      text: 'text-amber-500',
      bar: 'bg-amber-500',
      badge: 'bg-amber-500 text-white',
      label: 'Average',
    };
  }
  return {
    text: 'text-rose-500',
    bar: 'bg-rose-500',
    badge: 'bg-rose-500 text-white',
    label: 'Poor',
  };
}

/**
 * Interactive Word Pronunciation Details popup displaying US/UK/Student IPA,
 * native accent TTS audio buttons, and phoneme-by-phoneme accuracy cards.
 */
export default function WordPronunciationModal({
  word,
  loading,
  detail,
  userAudioUrl = '',
  onClose,
}) {
  useEffect(() => {
    if (!word) return undefined;
    return () => stopPronunciation();
  }, [word]);

  if (!word) return null;

  const handleClose = () => {
    stopPronunciation();
    onClose?.();
  };

  const pct = detail?.accuracy ?? 0;
  const theme = getAccuracyTheme(pct);
  const phonemes = Array.isArray(detail?.phonemes) ? detail.phonemes : [];

  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl p-5 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close word pronunciation details"
          className="absolute right-4 top-4 w-7 h-7 rounded-full border border-[#0b4a7b]/40 text-[#0b4a7b] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Panel: Word Header + US / UK / Student IPA */}
          <div className="md:col-span-4 rounded-2xl bg-[#f4fafc] p-5 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-white shadow-2xs flex items-center justify-center text-[#0b4a7b] shrink-0">
                <Volume2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#0b4a7b] leading-snug">
                Word Pronunciation Details
              </h3>
            </div>

            <p className="text-base font-extrabold text-slate-800">{detail?.word || word}</p>

            <div className="space-y-3">
              <div className="rounded-xl bg-white p-3.5 shadow-2xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Globe className="w-4 h-4 text-[#0b4a7b] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">US Pronunciation</p>
                    <p className="text-xs font-bold text-[#0b4a7b] truncate">
                      {detail?.usIpa || `/${word}/`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakWord(word, 'en-US')}
                  aria-label="Play US pronunciation"
                  className="p-1.5 text-[#0b4a7b] hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-white p-3.5 shadow-2xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Globe className="w-4 h-4 text-[#0b4a7b] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">UK Pronunciation</p>
                    <p className="text-xs font-bold text-[#0b4a7b] truncate">
                      {detail?.ukIpa || detail?.usIpa || `/${word}/`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakWord(word, 'en-GB')}
                  aria-label="Play UK pronunciation"
                  className="p-1.5 text-[#0b4a7b] hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-white p-3.5 shadow-2xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mic className="w-4 h-4 text-[#0b4a7b] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">Yours</p>
                    <p className="text-xs font-bold truncate">
                      <span>/</span>
                      {phonemes.length ? (
                        phonemes.map((ph, i) => (
                          <span key={i} className={getAccuracyTheme(ph.accuracy).text}>
                            {ph.symbol}
                          </span>
                        ))
                      ) : (
                        <span className={theme.text}>{word}</span>
                      )}
                      <span>/</span>
                    </p>
                  </div>
                </div>
                {!userAudioUrl && <button type="button" onClick={() => speakWord(word, 'en-US')}
                  aria-label="Play pronunciation preview" className="p-1.5 text-[#0b4a7b] cursor-pointer">
                  <Volume2 className="w-4 h-4" />
                </button>}
              </div>
              {userAudioUrl && <AudioWaveformPlayer smoothReviewProgress audioUrl={userAudioUrl} audioLabel="your pronunciation" />}
            </div>
          </div>

          {/* Right Panel: Overall Percentage Bar + Phoneme Cards Grid */}
          <div className="md:col-span-8 space-y-4 pt-2">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <CyanBarsLoader />
                <p className="text-xs text-slate-500">Analyzing word phonemes with Gemini AI...</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xl font-black ${theme.text}`}>{pct}%</span>
                  <span className={`px-3 py-0.5 rounded-full text-xs font-bold ${theme.badge}`}>
                    {detail?.rating || theme.label}
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${theme.bar}`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>

                <div className="rounded-2xl bg-[#f8fbfd] border border-slate-100 p-4 space-y-3">
                  <h4 className="text-sm font-extrabold text-[#0b4a7b]">Your Pronunciation</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                    {phonemes.map((ph, idx) => {
                      const phTheme = getAccuracyTheme(ph.accuracy);
                      return (
                        <div
                          key={`${ph.symbol}-${idx}`}
                          className="rounded-xl bg-white border border-slate-100 p-3.5 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-extrabold text-[#0b4a7b] text-sm">{ph.symbol}</span>
                            <span className="text-slate-600 font-semibold truncate">
                              {ph.soundLabel}
                            </span>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">Pronunciation Accuracy:</p>
                            <p className={`text-xs font-black mt-0.5 ${phTheme.text}`}>
                              {ph.accuracy}%
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
