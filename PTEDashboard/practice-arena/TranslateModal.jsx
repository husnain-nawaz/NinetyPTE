import { useEffect, useMemo, useState } from 'react';
import { getAuthToken } from '../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../frontend/src/utils/fetchWithServiceRetry';
import { X } from 'lucide-react';
import CyanBarsLoader from '../shared/CyanBarsLoader';
import { toFriendlyUserError } from './services/userFacingError';

const TRANSLATION_LANGUAGES = [
  'Arabic',
  'Bangla',
  'Dutch',
  'Filipino',
  'French',
  'German',
  'Gujarati',
  'Hindi',
  'Indonesian',
  'Italian',
  'Japanese',
  'Korean',
  'Malay',
  'Malayalam',
  'Mandarin',
  'Marathi',
  'Nepali',
  'Persian',
  'Portuguese',
  'Punjabi',
  'Sinhalese',
  'Spanish',
  'Tamil',
  'Telugu',
  'Thai',
  'Turkish',
  'Urdu',
  'Vietnamese',
];

function splitIntoSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Interactive bilingual translation modal with 28-language selector and animated transition state.
 */
export default function TranslateModal({ questionId, promptText, onClose }) {
  const [selectedLanguage, setSelectedLanguage] = useState('Urdu');
  const [pendingLanguage, setPendingLanguage] = useState('Urdu');
  const [pickingLanguage, setPickingLanguage] = useState(false);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [feedbackSent, setFeedbackSent] = useState(false);

  const sentences = useMemo(() => splitIntoSentences(promptText), [promptText]);
  const current = result?.sentences === sentences && result.language === selectedLanguage ? result : null;

  useEffect(() => {
    const request = new AbortController();
    async function translate() {
      const token = getAuthToken();
      const response = await fetchWithServiceRetry('/api/practice/translate', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify({ sentences, language: selectedLanguage }),
        signal: request.signal,
      }, { readOnly: true });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(toFriendlyUserError(body?.message, 'Translation is temporarily unavailable.'));
      const translations = body.data?.translations;
      if (!Array.isArray(translations) || translations.length !== sentences.length) {
        throw new Error('Translation is temporarily unavailable.');
      }
      if (!request.signal.aborted) setResult({ sentences, language: selectedLanguage, translations });
    }
    translate().catch(error => {
      if (!request.signal.aborted) {
        setResult({
          sentences,
          language: selectedLanguage,
          error: toFriendlyUserError(error, 'Translation is temporarily unavailable. Please try again.'),
        });
      }
    });
    return () => request.abort();
  }, [sentences, selectedLanguage, retry]);

  const handleConfirmLanguage = () => {
    setPickingLanguage(false);
    setSelectedLanguage(pendingLanguage);
  };

  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Teal Modal Top Bar */}
        <div className="bg-[#38c6bd] px-5 py-3 text-white flex items-center justify-between gap-3">
          <span className="w-16" />
          <span className="text-sm sm:text-base font-extrabold">#{questionId}</span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFeedbackSent(true)}
              className="rounded border border-white/80 px-2.5 py-0.5 text-[11px] font-semibold hover:bg-white/15 transition cursor-pointer"
            >
              {feedbackSent ? 'Feedback Sent' : 'Feedback'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close translate modal"
              className="w-6 h-6 rounded-full bg-white text-[#38c6bd] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {pickingLanguage ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="max-h-[340px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1 pr-1">
              {TRANSLATION_LANGUAGES.map((lang) => {
                const active = pendingLanguage === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setPendingLanguage(lang)}
                    className={`px-3.5 py-2 text-left text-xs rounded-md transition cursor-pointer ${
                      active
                        ? 'bg-[#ebfbfa] text-[#28b5ac] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={handleConfirmLanguage}
                className="rounded-full bg-[#4bd5cc] hover:bg-[#38c6bd] px-6 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {!current ? (
              <div className="py-12 flex items-center justify-center">
                <CyanBarsLoader label="Translating question" />
              </div>
            ) : current.error ? (
              <div role="alert" className="space-y-2 text-sm text-slate-700">
                <p>{promptText}</p>
                <p>Could not load the {selectedLanguage} translation.</p>
                <button type="button" onClick={() => { setResult(null); setRetry(n => n + 1); }}
                  className="font-semibold text-teal-700 underline">Try again</button>
              </div>
            ) : (
              <div className="max-h-[340px] overflow-y-auto pr-2 space-y-4 text-xs sm:text-[13px]">
                {sentences.map((sentence, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <p className="text-slate-800 leading-relaxed">{sentence}</p>
                    <p
                      dir={
                        selectedLanguage === 'Urdu' ||
                        selectedLanguage === 'Arabic' ||
                        selectedLanguage === 'Persian'
                          ? 'rtl'
                          : 'ltr'
                      }
                      className="text-slate-600 leading-relaxed"
                    >
                      {current.translations[idx]}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingLanguage(selectedLanguage);
                  setPickingLanguage(true);
                }}
                className="rounded-full border border-[#72e0d9] text-[#2cc3b9] hover:bg-[#f0fcfb] px-5 py-1.5 text-xs font-semibold transition cursor-pointer"
              >
                Choose Language
              </button>

              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-[#4bd5cc] hover:bg-[#38c6bd] px-6 py-1.5 text-xs font-bold text-white transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
