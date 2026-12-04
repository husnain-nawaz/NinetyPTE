import { env } from '../../../config/env.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function clampPteScore(value, min = 0, max = 90) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  if (num <= 0) return 0;
  return Math.round(Math.min(max, Math.max(min, num)));
}

function buildScoringPrompt({
  track,
  skill,
  taskSlug,
  taskTitle,
  promptText,
  transcriptText,
  responseText,
  durationSeconds,
}) {
  const trackLabel = track === 'core' ? 'PTE Core' : 'PTE Academic';
  const isSpeaking = skill === 'speaking';
  const lines = [
    `You are an official ${trackLabel} examiner strictly scoring a "${taskTitle || taskSlug}" (${skill}) attempt on the 0-90 PTE scale.`,
    'Return ONLY a compact JSON object with keys:',
    isSpeaking
      ? 'overallScore (integer 0-90, MUST be 0 if silent/noise-only), contentScore (integer 0-90), pronunciationScore (integer 0-90), fluencyScore (integer 0-90), feedbackSummary (concise 1-2 sentence coaching tip), detectedTranscript (exact verbatim words spoken by the student WITHOUT correcting mistakes or auto-completing skipped words; "" if silent), wordScores (array aligned strictly in order for each word in the Task Prompt: { "w": "<prompt word>", "a": <0-100 pronunciation accuracy integer; 0 if omitted or wrong word spoken; 45-75 if mispronounced/hesitant; 80-98 if clear> }).'
      : 'overallScore (integer 10-90), contentScore (integer 0-90), grammarScore (integer 0-90), spellingScore (integer 0-90), vocabularyScore (integer 0-90), feedbackSummary (concise 1-2 sentence coaching tip), detectedTranscript (null).',
    '',
    promptText ? `Task Prompt:\n${promptText.slice(0, 1800)}` : '',
    transcriptText ? `Reference Script:\n${transcriptText.slice(0, 1200)}` : '',
    durationSeconds ? `Recorded Audio Duration: ${durationSeconds}s` : '',
    responseText ? `Student Written/Spoken Response:\n${responseText.slice(0, 3500)}` : '',
    isSpeaking
      ? 'CRITICAL: Transcribe literally what is actually in the audio. Do NOT hallucinate prompt words the speaker skipped or replaced with off-script speech/other languages. Penalize off-script insertions, hesitations, and missed words severely.'
      : 'Score strictly: off-topic or incoherent attempts receive <= 20; strong accurate responses receive 75-90.',
  ];
  return lines.filter(Boolean).join('\n');
}

function parseJsonResponse(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

export function maskApiKey(key = '') {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return '****';
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

/**
 * Returns non-secret Gemini configuration status for dashboards.
 */
export function getGeminiProviderStatus({ apiKey = env.geminiApiKey, model = env.geminiModel } = {}) {
  const effectiveKey = String(apiKey || env.geminiApiKey || '').trim();
  const effectiveModel = String(model || env.geminiModel || 'gemini-3.5-flash-lite').trim();
  return {
    provider: 'google-gemini',
    configured: Boolean(effectiveKey),
    maskedKey: maskApiKey(effectiveKey),
    model: effectiveModel,
    supportsAudioInput: true,
    tierMode: 'free-or-low-cost',
  };
}

/**
 * Calls Google Gemini (`gemini-2.5-flash-lite` by default) to grade Speaking audio or Writing text.
 */
export async function evaluateWithGemini({
  track = 'academic',
  skill = 'speaking',
  taskSlug = 'read-aloud',
  taskTitle = '',
  promptText = '',
  transcriptText = '',
  responseText = '',
  audioBase64 = '',
  audioMimeType = 'audio/webm',
  durationSeconds = 0,
  apiKeyOverride = '',
  modelOverride = '',
}) {
  const activeApiKey = String(apiKeyOverride || env.geminiApiKey || '').trim();
  if (!activeApiKey) {
    const err = new Error(
      'GEMINI_API_KEY is missing. Add it in backend/.env, Hostinger Environment Variables, or Super Admin -> AI Scoring.'
    );
    err.statusCode = 503;
    throw err;
  }

  const primaryModel = String(modelOverride || env.geminiModel || 'gemini-3.5-flash-lite').trim();
  const modelCandidates = Array.from(
    new Set([
      primaryModel,
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
    ])
  );

  const parts = [
    {
      text: buildScoringPrompt({
        track,
        skill,
        taskSlug,
        taskTitle,
        promptText,
        transcriptText,
        responseText,
        durationSeconds,
      }),
    },
  ];

  if (audioBase64) {
    const normalizedBase64 = audioBase64.includes(',') ? audioBase64.split(',').pop() : audioBase64;
    parts.push({
      inlineData: {
        mimeType: audioMimeType || 'audio/webm',
        data: normalizedBase64,
      },
    });
  }

  let usedModel = primaryModel;
  let payload = null;
  let lastError = null;

  for (const candidateModel of modelCandidates) {
    usedModel = candidateModel;
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(activeApiKey)}`;
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: skill === 'speaking' ? 2400 : 400,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch (fetchErr) {
      lastError = new Error(fetchErr?.message || 'Gemini request timed out');
      lastError.statusCode = 504;
      continue;
    }

    payload = await response.json().catch(() => null);
    if (response.ok) {
      lastError = null;
      break;
    }

    const apiMessage = payload?.error?.message || `Gemini API returned HTTP ${response.status}`;
    const isFallbackEligible =
      response.status === 404 ||
      response.status === 503 ||
      /no longer available|not found for api version|not supported for generateContent|high demand|overloaded|unavailable/i.test(
        apiMessage
      );

    if (response.status === 429) {
      const err = new Error('Free AI scoring rate limit reached briefly. Please retry in a few seconds.');
      err.statusCode = 429;
      throw err;
    }

    lastError = new Error(apiMessage);
    lastError.statusCode = response.status === 503 ? 503 : 502;
    if (!isFallbackEligible) {
      throw lastError;
    }
  }

  if (lastError) {
    throw lastError;
  }

  const textPart = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = parseJsonResponse(textPart);
  if (!parsed || typeof parsed !== 'object') {
    const err = new Error('Gemini returned an unreadable evaluation payload.');
    err.statusCode = 502;
    throw err;
  }

  const isSpeaking = skill === 'speaking';
  const minScore = isSpeaking ? 0 : 10;
  return {
    overallScore: clampPteScore(parsed.overallScore, minScore, 90),
    contentScore: clampPteScore(parsed.contentScore ?? parsed.overallScore, 0, 90),
    pronunciationScore: isSpeaking
      ? clampPteScore(parsed.pronunciationScore ?? parsed.overallScore, 0, 90)
      : null,
    fluencyScore: isSpeaking
      ? clampPteScore(parsed.fluencyScore ?? parsed.overallScore, 0, 90)
      : null,
    grammarScore: !isSpeaking
      ? clampPteScore(parsed.grammarScore ?? parsed.overallScore, 0, 90)
      : null,
    spellingScore: !isSpeaking
      ? clampPteScore(parsed.spellingScore ?? parsed.overallScore, 0, 90)
      : null,
    vocabularyScore: !isSpeaking
      ? clampPteScore(parsed.vocabularyScore ?? parsed.overallScore, 0, 90)
      : null,
    feedbackSummary: String(parsed.feedbackSummary || 'AI evaluation complete.').slice(0, 500),
    breakdown: {
      provider: 'gemini',
      detectedTranscript: parsed.detectedTranscript ?? null,
      wordScores: Array.isArray(parsed.wordScores) ? parsed.wordScores : [],
    },
    modelVersion: usedModel,
  };
}

/**
 * Generates real IPA + phoneme-by-phoneme pronunciation breakdown for a single clicked word.
 */
export async function analyzeWordPronunciationWithGemini({
  word,
  wordAccuracy = 65,
  referenceText = '',
  audioBase64 = '',
  audioMimeType = 'audio/webm',
  apiKeyOverride = '',
  modelOverride = '',
}) {
  const activeApiKey = String(apiKeyOverride || env.geminiApiKey || '').trim();
  if (!activeApiKey) {
    const err = new Error('GEMINI_API_KEY is missing.');
    err.statusCode = 503;
    throw err;
  }

  const primaryModel = String(modelOverride || env.geminiModel || 'gemini-3.5-flash-lite').trim();
  const modelCandidates = Array.from(
    new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest'])
  );

  const prompt = [
    `Analyze the English pronunciation of the target word "${word}" (overall word score ~${Math.round(wordAccuracy)}%) in the context of: "${referenceText.slice(0, 350)}".`,
    'Return ONLY valid JSON with keys:',
    'word (string), accuracy (integer 0-100), rating ("Good" | "Average" | "Poor"), usIpa (e.g. "/mɪsəndəˈstændɪŋ/"), ukIpa (e.g. "/mɪsʌndəˈstændɪŋ/"), phonemes (array of objects for each phoneme sound in the word: { "symbol": "<IPA symbol e.g. s, ɪ, z, dʒ, ə, æ, ŋ>", "soundLabel": "<short learner label e.g. Sound: M, Sound: Short I, Sound: Uh, Sound: Er, Sound: Short A, Sound: NG>", "accuracy": <0-100 integer>, "status": "<good|avg|bad>" }).',
    Number(wordAccuracy) === 0
      ? 'Note: the student missed or mispronounced this word completely, so keep phoneme accuracies low (0-25).'
      : 'Ensure phoneme accuracies average reasonably close to the overall word accuracy.',
  ].join('\n');

  const parts = [{ text: prompt }];
  if (audioBase64) {
    const normalizedBase64 = audioBase64.includes(',') ? audioBase64.split(',').pop() : audioBase64;
    parts.push({
      inlineData: {
        mimeType: audioMimeType || 'audio/webm',
        data: normalizedBase64,
      },
    });
  }

  for (const candidateModel of modelCandidates) {
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(activeApiKey)}`;
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1200,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch {
      continue;
    }

    const payload = await response.json().catch(() => null);
    if (response.ok) {
      const parsed = parseJsonResponse(payload?.candidates?.[0]?.content?.parts?.[0]?.text || '');
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.phonemes)) {
        const acc = Math.round(Math.max(0, Math.min(100, Number(parsed.accuracy ?? wordAccuracy))));
        const wrapIpa = (val) => {
          const s = String(val || `/${word}/`).trim();
          return s.startsWith('/') ? s : `/${s}/`;
        };
        return {
          word: String(parsed.word || word),
          accuracy: acc,
          rating: parsed.rating || (acc >= 80 ? 'Good' : acc >= 50 ? 'Average' : 'Poor'),
          usIpa: wrapIpa(parsed.usIpa),
          ukIpa: wrapIpa(parsed.ukIpa || parsed.usIpa),
          phonemes: parsed.phonemes.map((ph) => {
            const pAcc = Math.round(Math.max(0, Math.min(100, Number(ph.accuracy ?? acc))));
            return {
              symbol: String(ph.symbol || '?'),
              soundLabel: String(ph.soundLabel || 'Sound'),
              accuracy: pAcc,
              status: pAcc >= 80 ? 'good' : pAcc >= 50 ? 'avg' : 'bad',
            };
          }),
          source: candidateModel,
        };
      }
    }
    if (response.status === 429) {
      const err = new Error('AI rate limit reached briefly.');
      err.statusCode = 429;
      throw err;
    }
  }

  const err = new Error('Unable to analyze word phonemes right now.');
  err.statusCode = 502;
  throw err;
}
