import dns from 'node:dns';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

// Avoid slow IPv6 CDN hangs on Windows/Node sockets
dns.setDefaultResultOrder('ipv4first');

const TTS_CACHE_MAX_SIZE = 250;
const TTS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TTS_TIMEOUT_MS = 10000;
const VOICE_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Curated Microsoft Neural voice actors (distinct voice per locale + gender).
 * `edgeSupported: false` is reserved for voices deprecated on free Edge TTS that still work via Azure Speech.
 */
export const NEURAL_VOICE_MAP = new Map([
  ['female-uk', { name: 'en-GB-SoniaNeural', lang: 'en-GB', gender: 'Female', edgeSupported: true }],
  ['male-uk', { name: 'en-GB-RyanNeural', lang: 'en-GB', gender: 'Male', edgeSupported: true }],
  ['female-us', { name: 'en-US-JennyNeural', lang: 'en-US', gender: 'Female', edgeSupported: true }],
  ['male-us', { name: 'en-US-AndrewNeural', lang: 'en-US', gender: 'Male', edgeSupported: true }],
  ['female-au', { name: 'en-AU-NatashaNeural', lang: 'en-AU', gender: 'Female', edgeSupported: true }],
  ['male-au', { name: 'en-AU-WilliamNeural', lang: 'en-AU', gender: 'Male', edgeSupported: false }],
  ['female-in', { name: 'en-IN-NeerjaNeural', lang: 'en-IN', gender: 'Female', edgeSupported: true }],
  ['male-in', { name: 'en-IN-PrabhatNeural', lang: 'en-IN', gender: 'Male', edgeSupported: true }],
]);

const audioCache = new Map();
const inFlightSyntheses = new Map();
const temporarilyFailedVoices = new Map();

function hasAzureConfigured() {
  const region = process.env.AZURE_SPEECH_REGION;
  const key = process.env.AZURE_SPEECH_KEY;
  return Boolean(key && region && /^[a-z0-9]+$/.test(region));
}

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
  if (!buffer || buffer.length === 0) return;
  if (audioCache.size >= TTS_CACHE_MAX_SIZE) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey !== undefined) audioCache.delete(oldestKey);
  }
  audioCache.set(cacheKey, {
    buffer,
    expiresAt: Date.now() + TTS_CACHE_TTL_MS,
  });
}

function markVoiceFailed(voiceId) {
  temporarilyFailedVoices.set(voiceId, Date.now() + VOICE_FAILURE_COOLDOWN_MS);
}

function clearVoiceFailed(voiceId) {
  temporarilyFailedVoices.delete(voiceId);
}

export function listAvailableNeuralVoiceIds() {
  const azureActive = hasAzureConfigured();
  const now = Date.now();
  const ids = [];

  for (const [id, info] of NEURAL_VOICE_MAP.entries()) {
    if (!azureActive && !info.edgeSupported) continue;
    const failedUntil = temporarilyFailedVoices.get(id) || 0;
    if (!azureActive && failedUntil > now) continue;
    ids.push(id);
  }

  return ids;
}

async function synthesizeWithAzureIfConfigured(text, voiceInfo) {
  if (!hasAzureConfigured()) return null;
  const region = process.env.AZURE_SPEECH_REGION;
  const key = process.env.AZURE_SPEECH_KEY;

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
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) return null;
  const buf = Buffer.from(await response.arrayBuffer());
  return buf.length > 0 ? buf : null;
}

async function streamOnceWithEdgeTts(text, voiceName, clientSignal, onChunk) {
  const tts = new MsEdgeTTS();
  let timer = null;

  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);

    const chunks = [];
    const readPromise = (async () => {
      for await (const rawChunk of audioStream) {
        if (clientSignal?.aborted) {
          throw new Error('TTS request aborted by client.');
        }
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        chunks.push(chunk);
        onChunk?.(chunk);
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
 * Buffers neural speech for `voiceId` + `text` with deduplication across concurrent requests.
 */
export async function synthesizeNeuralSpeech(text, voiceId, clientSignal) {
  const voiceInfo = NEURAL_VOICE_MAP.get(voiceId);
  if (!voiceInfo) return null;

  const trimmed = String(text || '').trim();
  if (!trimmed) return null;

  const cacheKey = `${voiceId}::${trimmed}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) return cached;

  const existingPromise = inFlightSyntheses.get(cacheKey);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    const azureBuffer = await synthesizeWithAzureIfConfigured(trimmed, voiceInfo).catch(() => null);
    if (azureBuffer) {
      setCachedAudio(cacheKey, azureBuffer);
      return azureBuffer;
    }

    if (!voiceInfo.edgeSupported) {
      return null;
    }

    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (clientSignal?.aborted) throw new Error('TTS request aborted.');
      try {
        const buffer = await streamOnceWithEdgeTts(trimmed, voiceInfo.name, clientSignal);
        clearVoiceFailed(voiceId);
        setCachedAudio(cacheKey, buffer);
        return buffer;
      } catch (err) {
        lastError = err;
      }
    }
    markVoiceFailed(voiceId);
    throw lastError || new Error('Neural speech synthesis failed.');
  })().finally(() => {
    inFlightSyntheses.delete(cacheKey);
  });

  inFlightSyntheses.set(cacheKey, task);
  return task;
}

/**
 * Progressively streams MP3 chunks straight to Express `res` as soon as the first frame arrives.
 */
export async function streamNeuralSpeechToResponse(text, voiceId, res, clientSignal) {
  const voiceInfo = NEURAL_VOICE_MAP.get(voiceId);
  if (!voiceInfo) return false;

  const trimmed = String(text || '').trim();
  if (!trimmed) return false;

  const cacheKey = `${voiceId}::${trimmed}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(cached.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(cached);
    return true;
  }

  const inFlight = inFlightSyntheses.get(cacheKey);
  if (inFlight) {
    const buffer = await inFlight.catch(() => null);
    if (!buffer || res.writableEnded) return false;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(buffer);
    return true;
  }

  const azureBuffer = await synthesizeWithAzureIfConfigured(trimmed, voiceInfo).catch(() => null);
  if (azureBuffer) {
    setCachedAudio(cacheKey, azureBuffer);
    if (!res.writableEnded) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(azureBuffer.length));
      res.end(azureBuffer);
    }
    return true;
  }

  if (!voiceInfo.edgeSupported) return false;

  let headersSent = false;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (clientSignal?.aborted || res.writableEnded) return false;
    let wroteChunk = false;
    try {
      const fullBuffer = await streamOnceWithEdgeTts(trimmed, voiceInfo.name, clientSignal, (chunk) => {
        if (res.writableEnded || clientSignal?.aborted) return;
        if (!headersSent) {
          headersSent = true;
          res.status(200);
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'private, max-age=3600');
        }
        wroteChunk = true;
        res.write(chunk);
      });
      clearVoiceFailed(voiceId);
      setCachedAudio(cacheKey, fullBuffer);
      if (!res.writableEnded) res.end();
      return true;
    } catch (err) {
      lastError = err;
      if (wroteChunk) {
        if (!res.writableEnded) res.end();
        return true;
      }
    }
  }

  markVoiceFailed(voiceId);
  throw lastError || new Error('Neural speech stream failed.');
}
