import { getAuthToken } from '../../../frontend/src/utils/auth';

export const VOICE_OPTIONS = [
  { id: 'female-in', label: 'Female (IN)', lang: 'en-IN', name: 'Neerja' },
  { id: 'male-au', label: 'Male (AU)', lang: 'en-AU', name: 'William' },
  { id: 'male-us', label: 'Male (US)', lang: 'en-US', name: 'Guy' },
  { id: 'female-uk', label: 'Female (UK)', lang: 'en-GB', name: 'Sonia' },
];

export function availableAccents(cloudIds = []) {
  const voices = window.speechSynthesis?.getVoices() || [];
  return VOICE_OPTIONS.flatMap(option => {
    const regional = voices.filter(v => v.lang.replaceAll('_', '-').toLowerCase() === option.lang.toLowerCase());
    const natural = regional.filter(v => /natural|neural|premium|enhanced/i.test(v.name) ||
      (!v.localService && /google|microsoft/i.test(v.name)));
    // Web Speech exposes names and locales, but has no standard gender field.
    const maleNames = option.id === 'male-au'
      ? /\b(male|william|james|gordon|duncan|darren|ken|neil|tim)\b/i
      : /\b(male|guy|david|mark|alex|tom|evan|nathan|aaron|christopher|andrew|brian|joey|matthew)\b/i;
    const isMale = option.id.startsWith('male-');
    const candidates = isMale ? natural.filter(v => maleNames.test(v.name)) : natural;
    const named = candidates.find(v => v.name.toLowerCase().includes(option.name.toLowerCase()));
    if (named) return [{ ...option, deviceVoice: named }];
    if (cloudIds.includes(option.id)) return [{ ...option, cloud: true }];
    const deviceVoice = candidates[0] || (isMale && regional.find(v => maleNames.test(v.name)));
    return deviceVoice ? [{ ...option, deviceVoice }] : [];
  });
}

let selected = VOICE_OPTIONS[0];
let stopActive;
let retryCloudAt = 0;
export const selectedAccent = () => selected;
export function selectAccent(option) {
  selected = option;
}

export function speakWord(text, option = selected, volume = 1, onFinish, onStart) {
  return playPronunciation(text, option, volume, onFinish, false, onStart);
}

export function speakScoreWord(token) {
  const word = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (word) return playPronunciation(word, selected, 1, undefined, true);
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
      window.speechSynthesis.cancel();
    }
    onFinish?.(failed === true);
  }
  stopActive = stop;
  async function play() {
    try {
      if (!option.deviceVoice && (option.cloud || !(preferDevice && window.speechSynthesis && window.SpeechSynthesisUtterance)) && Date.now() >= retryCloudAt) {
        const token = getAuthToken();
        const res = await fetch('/api/practice/pronunciation', {
          method: 'POST', credentials: 'include', signal: request.signal,
          headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
          body: JSON.stringify({ text, voice: option.id }),
        });
        if (res.status === 503) retryCloudAt = Date.now() + 60000;
        if (res.ok && res.headers.get('Content-Type')?.startsWith('audio/')) {
          const blob = await res.blob();
          if (request.signal.aborted) return;
          url = URL.createObjectURL(blob);
          audio = new Audio(url);
          audio.volume = volume;
          audio.onplaying = onStart || null;
          audio.onended = stop;
          await audio.play();
          audio.onerror = () => stop(true);
          return;
        }
      }
    } catch {
      // Network or playback failure: use the device's closest regional voice.
    }
    if (request.signal.aborted) return;
    if (option.cloud) return stop(true);
    const synth = window.speechSynthesis;
    if (!synth) return stop(true);
    const voices = synth.getVoices().filter(v => v.lang.replaceAll('_', '-').toLowerCase() === option.lang.toLowerCase());
    utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = option.deviceVoice || voices.find(v => v.name.includes(option.name)) ||
      voices.find(v => /natural|neural|premium|enhanced/i.test(v.name)) || voices[0] || null;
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
