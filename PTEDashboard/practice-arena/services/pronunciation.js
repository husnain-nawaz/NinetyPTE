import { getAuthToken } from '../../../frontend/src/utils/auth';

export const VOICE_OPTIONS = [
  { id: 'female-uk', label: 'Female (UK)', lang: 'en-GB', name: 'Sonia' },
  { id: 'male-uk', label: 'Male (UK)', lang: 'en-GB', name: 'Ryan' },
  { id: 'female-us', label: 'Female (US)', lang: 'en-US', name: 'Jenny' },
  { id: 'male-us', label: 'Male (US)', lang: 'en-US', name: 'Guy' },
  { id: 'female-au', label: 'Female (AU)', lang: 'en-AU', name: 'Natasha' },
  { id: 'male-au', label: 'Male (AU)', lang: 'en-AU', name: 'William' },
  { id: 'female-in', label: 'Female (IN)', lang: 'en-IN', name: 'Neerja' },
  { id: 'male-in', label: 'Male (IN)', lang: 'en-IN', name: 'Prabhat' },
];

const MALE_VOICE_NAMES =
  /\b(male|guy|ryan|william|prabhat|david|mark|alex|tom|evan|nathan|aaron|christopher|andrew|brian|joey|matthew|george|daniel|oliver|james|gordon|rishi)\b/i;

const FEMALE_VOICE_NAMES =
  /\b(female|sonia|jenny|natasha|neerja|libby|aria|ava|zira|samantha|hazel|susan|catherine|karen|veena|heera)\b/i;

function matchLocalVoice(option) {
  const voices = window.speechSynthesis?.getVoices() || [];
  const regional = voices.filter(
    (v) => v.lang.replaceAll('_', '-').toLowerCase() === option.lang.toLowerCase()
  );
  const natural = regional.filter(
    (v) =>
      /natural|neural|premium|enhanced/i.test(v.name) ||
      (!v.localService && /google|microsoft/i.test(v.name))
  );
  const isMale = option.id.startsWith('male-');
  const genderPattern = isMale ? MALE_VOICE_NAMES : FEMALE_VOICE_NAMES;
  const pool = natural.length ? natural : regional;
  const gendered = pool.filter((v) => genderPattern.test(v.name));
  return (
    gendered.find((v) => v.name.toLowerCase().includes(option.name.toLowerCase())) ||
    gendered[0] ||
    pool.find((v) => v.name.toLowerCase().includes(option.name.toLowerCase())) ||
    natural[0] ||
    null
  );
}

/**
 * Resolves playable accents, always prioritizing natural neural cloud voices over robotic OS speech.
 */
export function availableAccents(cloudIds = []) {
  const cloudSet = new Set(cloudIds);
  return VOICE_OPTIONS.flatMap((option) => {
    const deviceVoice = matchLocalVoice(option);
    if (cloudSet.has(option.id)) {
      return [{ ...option, cloud: true, ...(deviceVoice ? { deviceVoice } : {}) }];
    }
    return deviceVoice ? [{ ...option, deviceVoice }] : [];
  });
}

let selected = VOICE_OPTIONS[0];
let stopActive;
let retryCloudAt = 0;

export function stopPronunciation() {
  stopActive?.();
}

export const selectedAccent = () => selected;
export function selectAccent(option) {
  selected = option;
}

export function speakWord(text, option = selected, volume = 1, onFinish, onStart) {
  return playPronunciation(text, option, volume, onFinish, false, onStart);
}

export function speakScoreWord(token) {
  const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (word) return playPronunciation(word, selected, 1, undefined, false);
}

function playPronunciation(text, option, volume, onFinish, preferDevice, onStart) {
  stopActive?.();
  const request = new AbortController();
  let audio;
  let url;
  let utterance;

  function stop(failed = false) {
    if (request.signal.aborted) return;
    request.abort();
    stopActive = undefined;
    if (audio) {
      audio.onplaying = null;
      audio.pause();
    }
    if (url) URL.revokeObjectURL(url);
    if (utterance) {
      utterance.onstart = utterance.onend = utterance.onerror = null;
      window.speechSynthesis?.cancel();
    }
    onFinish?.(failed === true);
  }
  stopActive = stop;

  async function play() {
    try {
      if (Date.now() >= retryCloudAt) {
        const token = getAuthToken();
        const res = await fetch('/api/practice/pronunciation', {
          method: 'POST',
          credentials: 'include',
          signal: request.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: JSON.stringify({ text, voice: option.id }),
        });

        if (res.status === 503) retryCloudAt = Date.now() + 15000;
        if (res.ok && res.headers.get('Content-Type')?.startsWith('audio/')) {
          const blob = await res.blob();
          if (request.signal.aborted) return;
          url = URL.createObjectURL(blob);
          audio = new Audio(url);
          audio.volume = volume;
          audio.onplaying = onStart || null;
          audio.onended = stop;
          audio.onerror = () => stop(true);
          await audio.play();
          return;
        }
      }
    } catch {
      // Transient cloud failure: fall back to natural local device voice if available.
    }

    if (request.signal.aborted) return;
    const synth = window.speechSynthesis;
    const localVoice = option.deviceVoice || matchLocalVoice(option);
    if (!synth || (!localVoice && !synth.getVoices().length)) {
      return stop(true);
    }

    utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = localVoice;
    utterance.lang = option.lang;
    utterance.volume = volume;
    utterance.onstart = onStart || null;
    utterance.onend = stop;
    utterance.onerror = () => stop(true);
    synth.speak(utterance);
  }

  play().catch(() => stop(true));
  return stop;
}
