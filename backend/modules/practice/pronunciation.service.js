import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const TTS_CACHE_MAX_SIZE = 200;
const TTS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TTS_TIMEOUT_MS = 15000;

/**
 * Natural Microsoft Neural voices covering Male & Female across UK, US, AU, and IN accents.
 * Works free via Edge Read Aloud neural TTS without paid API keys, or via Azure Speech if configured.
 */
export const NEURAL_VOICE_MAP = new Map([
  ['female-uk', { name: 'en-GB-SoniaNeural', lang: 'en-GB' }],
  ['male-uk', { name: 'en-GB-RyanNeural', lang: 'en-GB' }],
  ['female-us', { name: 'en-US-JennyNeural', lang: 'en-US' }],
  ['male-us', { name: 'en-US-GuyNeural', lang: 'en-US' }],
  ['female-au', { name: 'en-AU-NatashaNeural', lang: 'en-AU' }],
  ['male-au', { name: 'en-AU-WilliamNeural', lang: 'en-AU' }],
  ['female-in', { name: 'en-IN-NeerjaNeural', lang: 'en-IN' }],
  ['male-in', { name: 'en-IN-PrabhatNeural', lang: 'en-IN' }],
]);

const audioCache = new Map();

function getCachedAudio(cacheKey) {
  const hit = audioCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    audioCache.delete(cacheKey);
    return null;
  }
  return hit.buffer;
}

function setCachedAudio(cacheKey, buffer) {
  if (audioCache.size >= TTS_CACHE_MAX_SIZE) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) audioCache.delete(oldestKey);
  }
  audioCache.set(cacheKey, {
    buffer,
    expiresAt: Date.now() + TTS_CACHE_TTL_MS,
  });
}

export function listAvailableNeuralVoiceIds() {
  return [...NEURAL_VOICE_MAP.keys()];
}

async function synthesizeWithAzureIfConfigured(text, voiceInfo) {
  const region = process.env.AZURE_SPEECH_REGION;
  const key = process.env.AZURE_SPEECH_KEY;
  if (!key || !region || !/^[a-z0-9]+$/.test(region)) return null;

  const escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

  const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'NinetyPTE',
    },
    body: `<speak version="1.0" xml:lang="${voiceInfo.lang}"><voice name="${voiceInfo.name}">${escaped}</voice></speak>`,
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) return null;
  const buf = Buffer.from(await response.arrayBuffer());
  return buf.length > 0 ? buf : null;
}

async function synthesizeOnceWithEdgeTts(text, voiceName, clientSignal) {
  const tts = new MsEdgeTTS();
  let timer = null;

  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);

    const chunks = [];
    const readPromise = (async () => {
      for await (const chunk of audioStream) {
        if (clientSignal?.aborted) {
          throw new Error('TTS request aborted by client.');
        }
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    })();

    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Edge TTS synthesis timed out.')), TTS_TIMEOUT_MS);
    });

    const buffer = await Promise.race([readPromise, timeoutPromise]);
    if (!buffer || buffer.length === 0) {
      throw new Error('Empty audio stream received.');
    }
    return buffer;
  } finally {
    if (timer) clearTimeout(timer);
    try {
      tts.close?.();
    } catch {
      // Ignore WebSocket cleanup errors
    }
  }
}

/**
 * Generates realistic human neural speech (MP3 Buffer) for the requested voice & text.
 */
export async function synthesizeNeuralSpeech(text, voiceId, clientSignal) {
  const voiceInfo = NEURAL_VOICE_MAP.get(voiceId);
  if (!voiceInfo) return null;

  const trimmed = String(text || '').trim();
  if (!trimmed) return null;

  const cacheKey = `${voiceId}::${trimmed}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) return cached;

  const azureBuffer = await synthesizeWithAzureIfConfigured(trimmed, voiceInfo).catch(() => null);
  if (azureBuffer) {
    setCachedAudio(cacheKey, azureBuffer);
    return azureBuffer;
  }

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (clientSignal?.aborted) {
      throw new Error('TTS request aborted.');
    }
    try {
      const buffer = await synthesizeOnceWithEdgeTts(trimmed, voiceInfo.name, clientSignal);
      setCachedAudio(cacheKey, buffer);
      return buffer;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Neural speech synthesis failed.');
}
