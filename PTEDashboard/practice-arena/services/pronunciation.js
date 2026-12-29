import { getAuthToken, getStoredUser } from '../../../frontend/src/utils/auth';
import { isListeningMultipleChoice } from '../../../backend/modules/question-bank/mcqOptions.js';

const DEFAULT_PROFILE_VOLUME_PCT = 80;

function getVolumeStorageKey() {
  try {
    const user = getStoredUser();
    const identity = user?.id ?? user?.email ?? 'guest';
    return `ninetypte_voice_volume_${identity}`;
  } catch {
    return 'ninetypte_voice_volume_guest';
  }
}

export function loadProfileVolumePct() {
  try {
    const raw = localStorage.getItem(getVolumeStorageKey());
    if (raw === null || raw === '') return DEFAULT_PROFILE_VOLUME_PCT;
    const n = Number(raw);
    if (!Number.isFinite(n)) return DEFAULT_PROFILE_VOLUME_PCT;
    return Math.max(0, Math.min(100, Math.round(n)));
  } catch {
    return DEFAULT_PROFILE_VOLUME_PCT;
  }
}

export function saveProfileVolumePct(pct) {
  const safe = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  try {
    localStorage.setItem(getVolumeStorageKey(), String(safe));
  } catch {
    // Ignore storage quota / private mode errors
  }
  return safe;
}

export const VOICE_OPTIONS = [
  { id: 'female-uk', label: 'Female (UK)', lang: 'en-GB', name: 'Sonia', gender: 'Female' },
  { id: 'male-uk', label: 'Male (UK)', lang: 'en-GB', name: 'Ryan', gender: 'Male' },
  { id: 'female-us', label: 'Female (US)', lang: 'en-US', name: 'Jenny', gender: 'Female' },
  { id: 'male-us', label: 'Male (US)', lang: 'en-US', name: 'Andrew', gender: 'Male' },
  { id: 'female-au', label: 'Female (AU)', lang: 'en-AU', name: 'Natasha', gender: 'Female' },
  { id: 'male-au', label: 'Male (AU)', lang: 'en-AU', name: 'William', gender: 'Male' },
  { id: 'female-in', label: 'Female (IN)', lang: 'en-IN', name: 'Neerja', gender: 'Female' },
  { id: 'male-in', label: 'Male (IN)', lang: 'en-IN', name: 'Prabhat', gender: 'Male' },
];

const MALE_VOICE_NAMES =
  /\b(male|guy|ryan|william|prabhat|david|mark|alex|tom|evan|nathan|aaron|christopher|andrew|brian|joey|matthew|george|daniel|oliver|james|gordon|rishi)\b/i;

const FEMALE_VOICE_NAMES =
  /\b(female|sonia|jenny|natasha|neerja|libby|aria|ava|zira|samantha|hazel|susan|catherine|karen|veena|heera)\b/i;

function matchLocalVoice(option, usedUris) {
  const voices = window.speechSynthesis?.getVoices() || [];
  const regional = voices.filter(
    (v) =>
      v.lang.replaceAll('_', '-').toLowerCase() === option.lang.toLowerCase() &&
      !usedUris.has(v.voiceURI || v.name)
  );
  const natural = regional.filter(
    (v) =>
      /natural|neural|premium|enhanced/i.test(v.name) ||
      (!v.localService && /google|microsoft/i.test(v.name))
  );
  const pool = natural.length ? natural : regional;
  const isMale = option.gender === 'Male';
  const strictGendered = pool.filter((v) =>
    isMale
      ? MALE_VOICE_NAMES.test(v.name) && !FEMALE_VOICE_NAMES.test(v.name)
      : FEMALE_VOICE_NAMES.test(v.name) && !MALE_VOICE_NAMES.test(v.name)
  );
  // Strict gender match ONLY: never pick an unknown/opposite-gender fallback voice.
  const matched =
    strictGendered.find((v) => v.name.toLowerCase().includes(option.name.toLowerCase())) ||
    strictGendered[0] ||
    null;

  if (matched) {
    usedUris.add(matched.voiceURI || matched.name);
  }
  return matched;
}

/**
 * Returns only verified, non-duplicate accents where gender matches strictly.
 */
export function availableAccents(cloudIds = []) {
  const cloudSet = new Set(cloudIds);
  const usedUris = new Set();

  return VOICE_OPTIONS.flatMap((option) => {
    const deviceVoice = matchLocalVoice(option, usedUris);
    if (cloudSet.has(option.id)) {
      return [{ ...option, cloud: true, ...(deviceVoice ? { deviceVoice } : {}) }];
    }
    return deviceVoice ? [{ ...option, deviceVoice }] : [];
  });
}

let selected = VOICE_OPTIONS[0];
let stopActive;

export function pauseAllPageAudioPlayers(exceptElement = null) {
  if (typeof document !== 'undefined') {
    document.querySelectorAll('audio[data-practice-recording], video[data-practice-recording]').forEach((media) => {
      if (media !== exceptElement && !media.paused) {
        media.pause();
      }
    });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('practice-audio-preempt', { detail: { exceptElement } }));
  }
}

export function stopPronunciation() {
  stopActive?.();
}

export const selectedAccent = () => selected;
export function selectAccent(option) {
  if (option) selected = option;
}

export function speakWord(text, option = selected, volume = 1, onFinish, onStart) {
  return playPronunciation(text, option, volume, onFinish, onStart);
}

export function speakDictionaryWord(word, audioUrl, onFinish) {
  return playPronunciation(word, selected, loadProfileVolumePct() / 100, onFinish, undefined, { audioUrl });
}

export function speakScoreWord(token) {
  const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (word) return playPronunciation(word, selected, 1);
}

const ROTATING_PROMPT_AGENT_IDS = [
  'female-uk',
  'male-uk',
  'female-us',
  'male-us',
  'female-au',
  'female-in',
  'male-in',
];

/**
 * Resolves a playable audio URL for any audio-prompt question (Repeat Sentence, RL, ASQ, WFD, etc.):
 * prefers Super Admin uploaded/generated `.audioUrl`, otherwise streams via a distinct human Voice Agent.
 */
export function resolveQuestionPromptAudioUrl(question, taskMeta) {
  if (isListeningMultipleChoice(taskMeta?.skill, taskMeta?.slug)) return question?.audioUrl?.trim() || '';
  const audioUrl = question?.audioUrl?.trim();
  if (audioUrl) return audioUrl;
  if (taskMeta?.hasOptionalQuestionVisuals && question?.videoUrl?.trim()) return '';
  const text = String(
    question?.transcriptText || question?.contentSnippet || taskMeta?.promptText || ''
  ).trim();
  if (!text) return '';

  const preferredAgent = question?.voiceAgent || question?.modelAnswer?.voiceAgent;
  let voiceId = preferredAgent;
  if (!ROTATING_PROMPT_AGENT_IDS.includes(voiceId)) {
    const seed = String(question?.id || text);
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    voiceId = ROTATING_PROMPT_AGENT_IDS[hash % ROTATING_PROMPT_AGENT_IDS.length];
  }

  return `/api/practice/pronunciation?voice=${encodeURIComponent(voiceId)}&text=${encodeURIComponent(
    text.slice(0, 1500)
  )}`;
}

function playPronunciation(text, option, volume, onFinish, onStart, dictionary) {
  pauseAllPageAudioPlayers();
  stopActive?.();
  const request = new AbortController();
  let audio;
  let blobUrl;
  let utterance;
  let finished = false;

  function cleanupMedia() {
    if (audio) {
      audio.onplaying = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio = null;
    }
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
      blobUrl = null;
    }
    if (utterance) {
      utterance.onstart = utterance.onend = utterance.onerror = null;
      window.speechSynthesis?.cancel();
      utterance = null;
    }
  }

  function stop(failed = false) {
    if (finished) return;
    finished = true;
    if (!request.signal.aborted) request.abort();
    if (stopActive === stop) stopActive = undefined;
    cleanupMedia();
    onFinish?.(failed === true);
  }
  stopActive = stop;

  function playLocalFallbackIfStrictGenderMatch() {
    if (request.signal.aborted) return;
    const localVoice = option.deviceVoice || (dictionary && window.speechSynthesis?.getVoices()
      .find(voice => /^en[-_]/i.test(voice.lang)));
    const synth = window.speechSynthesis;
    // Never speak without a strict same-gender voice (prevents Male playing Female default OS voice).
    if (!synth || !localVoice) {
      return stop(true);
    }
    utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = localVoice;
    utterance.lang = localVoice.lang || option.lang;
    utterance.volume = volume;
    utterance.onstart = () => {
      if (request.signal.aborted) {
        cleanupMedia();
        return;
      }
      onStart?.();
    };
    utterance.onend = () => stop(false);
    utterance.onerror = () => stop(true);
    synth.speak(utterance);
  }

  async function play() {
    const trimmed = String(text || '').trim();
    if (!trimmed || request.signal.aborted) return stop(true);

    if (dictionary?.audioUrl) {
      audio = new Audio(dictionary.audioUrl);
      audio.volume = volume;
      audio.onended = () => stop(false);
      try {
        await audio.play();
        if (request.signal.aborted) cleanupMedia();
        return;
      } catch {
        if (request.signal.aborted) return;
        cleanupMedia();
      }
    }

    // Fast path: direct streaming GET <audio> URL starts playing on the first arriving MP3 frame.
    if (option.cloud !== false && trimmed.length <= 1500) {
      const streamUrl = `/api/practice/pronunciation?voice=${encodeURIComponent(option.id)}&text=${encodeURIComponent(trimmed)}`;
      audio = new Audio(streamUrl);
      audio.volume = volume;
      audio.onplaying = () => {
        if (request.signal.aborted) {
          cleanupMedia();
          return;
        }
        onStart?.();
      };
      audio.onended = () => stop(false);
      audio.onerror = () => {
        if (!request.signal.aborted) {
          audio = null;
          playLocalFallbackIfStrictGenderMatch();
        }
      };
      try {
        await audio.play();
        if (request.signal.aborted) cleanupMedia();
        return;
      } catch {
        if (request.signal.aborted) return;
        audio = null;
      }
    }

    if (request.signal.aborted) return;

    // Long text fallback via POST buffer
    if (option.cloud !== false && trimmed.length <= 2500) {
      try {
        const token = getAuthToken();
        const res = await fetch('/api/practice/pronunciation', {
          method: 'POST',
          credentials: 'include',
          signal: request.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: JSON.stringify({ text: trimmed, voice: option.id }),
        });
        if (request.signal.aborted) return;
        if (res.ok && res.headers.get('Content-Type')?.startsWith('audio/')) {
          const blob = await res.blob();
          if (request.signal.aborted) return;
          blobUrl = URL.createObjectURL(blob);
          audio = new Audio(blobUrl);
          audio.volume = volume;
          audio.onplaying = () => {
            if (request.signal.aborted) {
              cleanupMedia();
              return;
            }
            onStart?.();
          };
          audio.onended = () => stop(false);
          audio.onerror = () => stop(true);
          await audio.play();
          if (request.signal.aborted) cleanupMedia();
          return;
        }
      } catch {
        if (request.signal.aborted) return;
      }
    }

    if (!request.signal.aborted) {
      playLocalFallbackIfStrictGenderMatch();
    }
  }

  play().catch(() => stop(true));
  return stop;
}
