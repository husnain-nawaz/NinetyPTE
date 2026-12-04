import { env } from '../../../config/env.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function clampPteScore(value, min = 10, max = 90) {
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
  const lines = [
    `You are an official ${trackLabel} examiner scoring a "${taskTitle || taskSlug}" (${skill}) attempt on the 10-90 PTE scale.`,
    'Return ONLY a compact JSON object with keys:',
    'overallScore (integer 10-90), contentScore (integer 0-90), pronunciationScore (integer 0-90 or null if writing/text), fluencyScore (integer 0-90 or null if writing/text), grammarScore (integer 0-90 or null if speaking), spellingScore (integer 0-90 or null if speaking), vocabularyScore (integer 0-90 or null if speaking), feedbackSummary (concise 1-2 sentence coaching tip), detectedTranscript (string or null).',
    '',
    promptText ? `Task Prompt:\n${promptText.slice(0, 1800)}` : '',
    transcriptText ? `Reference Script:\n${transcriptText.slice(0, 1200)}` : '',
    durationSeconds ? `Recorded Audio Duration: ${durationSeconds}s` : '',
    responseText ? `Student Written/Spoken Response:\n${responseText.slice(0, 3500)}` : '',
    'Score strictly: off-topic, silent, or incoherent attempts receive <= 20; strong accurate responses receive 75-90.',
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

/**
 * Returns non-secret Gemini configuration status for dashboards.
 */
export function getGeminiProviderStatus() {
  return {
    provider: 'google-gemini',
    configured: Boolean(env.geminiApiKey),
    model: env.geminiModel || 'gemini-3.5-flash-lite',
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
}) {
  if (!env.geminiApiKey) {
    const err = new Error('GEMINI_API_KEY is not configured in backend environment variables.');
    err.statusCode = 503;
    throw err;
  }

  const primaryModel = env.geminiModel || 'gemini-3.5-flash-lite';
  const modelCandidates = Array.from(
    new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'])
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
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 280,
          responseMimeType: 'application/json',
        },
      }),
    });

    payload = await response.json().catch(() => null);
    if (response.ok) {
      lastError = null;
      break;
    }

    const apiMessage = payload?.error?.message || `Gemini API returned HTTP ${response.status}`;
    const isModelUnavailable =
      response.status === 404 ||
      /no longer available|not found for api version|not supported for generateContent/i.test(apiMessage);

    if (response.status === 429) {
      const err = new Error('Free AI scoring rate limit reached briefly. Please retry in a few seconds.');
      err.statusCode = 429;
      throw err;
    }

    lastError = new Error(apiMessage);
    lastError.statusCode = 502;
    if (!isModelUnavailable) {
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
  return {
    overallScore: clampPteScore(parsed.overallScore, 10, 90),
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
      detectedTranscript: parsed.detectedTranscript || null,
    },
    modelVersion: usedModel,
  };
}
