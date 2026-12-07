import { PitchDetector } from 'pitchy';
import { MAX_VOICE_PITCH_HZ, MIN_VOICE_PITCH_HZ } from '../../../backend/shared/voicePitch.js';

const MIN_CLARITY = 0.85;
const SAMPLE_INTERVAL_MS = 1000 / 30;
const PITCH_HOLD_MS = 150;

let activeMic;

// Pitch and speech can share the same granted microphone.
function createMonitor() {
  const listeners = new Set();
  let stream, context, source, analyser, waveform, detector;
  let animation = 0;
  let lastSample = -Infinity;
  let lastVoiced = -Infinity;
  let displayedHz = 0;
  let ready = false;
  let closed = false;

  function sample(now) {
    animation = requestAnimationFrame(sample);
    if (now - lastSample < SAMPLE_INTERVAL_MS || context.state !== 'running') return;
    lastSample = now;
    analyser.getFloatTimeDomainData(waveform);
    let peak = 0;
    let energy = 0;
    for (const value of waveform) {
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
    }
    const rms = Math.sqrt(energy / waveform.length);
    const db = 20 * Math.log10(Math.max(rms, 1e-6));
    const [frequency, clarity] = rms >= 0.003 ? detector.findPitch(waveform, context.sampleRate) : [0, 0];
    const inRange = Math.round(frequency) >= MIN_VOICE_PITCH_HZ && Math.round(frequency) <= MAX_VOICE_PITCH_HZ;
    const hz = clarity > MIN_CLARITY && inRange ? frequency : 0;
    if (hz) {
      const ratio = displayedHz ? Math.abs(hz - displayedHz) / displayedHz : Infinity;
      displayedHz = ratio > 0.12 ? hz : displayedHz + 0.5 * (hz - displayedHz);
      lastVoiced = now;
    } else if (now - lastVoiced >= PITCH_HOLD_MS) {
      displayedHz = 0;
    }
    const frame = { hz: Math.round(hz), displayHz: Math.round(displayedHz), db, rms, peak, clarity };
    for (const listener of listeners) listener.onFrame?.(frame);
  }

  function updateAnalysis() {
    if (context && ready && !animation && [...listeners].some(listener => listener.onFrame)) {
      animation = requestAnimationFrame(sample);
    } else if (animation && ![...listeners].some(listener => listener.onFrame)) {
      cancelAnimationFrame(animation);
      animation = 0;
    }
  }

  const resume = () => {
    if (context?.state === 'suspended') context.resume().catch(() => {});
  };
  function close() {
    closed = true;
    cancelAnimationFrame(animation);
    document.removeEventListener('pointerdown', resume, true);
    document.removeEventListener('keydown', resume, true);
    source?.disconnect();
    stream?.getTracks().forEach(track => track.stop());
    context?.close().catch(() => {});
    if (activeMic === monitor) activeMic = null;
  }
  function fail(message) {
    if (closed) return;
    close();
    for (const listener of listeners) listener.onError(message);
  }
  async function start() {
    if (closed) return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (closed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const track = stream.getAudioTracks()[0];
      track.addEventListener('ended', () => fail('Microphone disconnected. Reconnect it and try again.'));
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        context = new AudioCtx();
        analyser = context.createAnalyser();
        analyser.fftSize = 4096;
        waveform = new Float32Array(analyser.fftSize);
        detector = PitchDetector.forFloat32Array(waveform.length);
        source = context.createMediaStreamSource(stream);
        source.connect(analyser);
        document.addEventListener('pointerdown', resume, true);
        document.addEventListener('keydown', resume, true);
        resume();
      }
      ready = true;
      for (const listener of listeners) notifyReady(listener);
      updateAnalysis();
    } catch (error) {
      fail(error?.name === 'NotAllowedError'
        ? 'Allow microphone access in your browser, then try again.'
        : 'Microphone unavailable. Check the connection and try again.');
    }
  }

  function notifyReady(listener) {
    if (!context && listener.onFrame) {
      listener.onError('Live pitch analysis is unavailable in this browser.');
      return;
    }
    listener.onReady(stream.getAudioTracks()[0]);
  }

  const monitor = {
    get audioTrack() {
      return ready && !closed ? stream.getAudioTracks()[0] : undefined;
    },
    add(listener) {
      listeners.add(listener);
      if (ready) notifyReady(listener);
      updateAnalysis();
      return () => {
        if (!listeners.delete(listener)) return;
        if (!listeners.size && !closed) close();
        else updateAnalysis();
      };
    },
    start,
  };
  return monitor;
}

export function subscribeDashboardMic(listener) {
  if (activeMic) return activeMic.add(listener);
  const monitor = createMonitor();
  activeMic = monitor;
  const unsubscribe = monitor.add(listener);
  queueMicrotask(monitor.start);
  return unsubscribe;
}

export function getDashboardMicTrack() {
  return activeMic?.audioTrack;
}
