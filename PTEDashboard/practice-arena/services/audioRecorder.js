function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const base64 = raw.includes(',') ? raw.split(',').pop() : raw;
      resolve(base64 || '');
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function chooseSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || '';
}

export const WAVEFORM_POINTS = 4096;
export const REPEAT_SENTENCE_SECONDS = 15;

// YIN's first confident period avoids picking a multiple of the voice period.
export function detectFundamentalPitchHz(samples, sampleRate) {
  if (!samples?.length || !(sampleRate > 0)) return 0;
  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const rate = sampleRate / stride;
  const signal = new Float32Array(Math.floor(samples.length / stride));
  let energy = 0;
  let sum = 0;
  for (let i = 0; i < signal.length; i++) {
    let value = 0;
    for (let j = 0; j < stride; j++) value += samples[i * stride + j];
    signal[i] = value / stride;
    sum += signal[i];
    energy += signal[i] * signal[i];
  }
  if (energy / signal.length - (sum / signal.length) ** 2 < 0.000009) return 0;
  const minLag = Math.max(2, Math.floor(rate / 400));
  const maxLag = Math.min(Math.ceil(rate / 65) + 1, Math.floor(signal.length / 2));
  const windowSize = signal.length - maxLag;
  const differences = new Float32Array(maxLag + 1);
  let total = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let difference = 0;
    for (let i = 0; i < windowSize; i++) {
      difference += (signal[i] - signal[i + lag]) ** 2;
    }
    total += difference;
    differences[lag] = total ? difference * lag / total : 1;
    const k = lag - 1;
    if (k < minLag || differences[k] >= 0.16 || differences[k] > differences[lag]) continue;
    const left = differences[k - 1], center = differences[k], right = differences[lag];
    const curvature = left + right - 2 * center;
    if (curvature <= 0 || left < center) continue;
    const hz = Math.round(rate / (k + (left - right) / (2 * curvature)));
    if (hz >= 65 && hz <= 400) return hz;
  }
  return 0;
}

// MediaRecorder can deliver its final chunk late when the browser suspends a tab.
function encodePcmWav(audio, frames) {
  const channels = audio.numberOfChannels;
  const bytes = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(bytes);
  const writeTag = (offset, tag) => {
    for (let i = 0; i < tag.length; i++) view.setUint8(offset + i, tag.charCodeAt(i));
  };
  writeTag(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  writeTag(8, 'WAVE');
  writeTag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, 'data');
  view.setUint32(40, bytes.byteLength - 44, true);
  for (let ch = 0; ch < channels; ch++) {
    const pcm = audio.getChannelData(ch);
    for (let i = 0; i < frames; i++) {
      const sample = Math.max(-1, Math.min(1, pcm[i]));
      view.setInt16(44 + 2 * (i * channels + ch), Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
    }
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

export async function analyzeAudioBlobWaveform(blob, maxSeconds = Infinity, preparePlayback = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !blob?.size) {
      return { waveformBars: null, peakAmplitude: null, isSilent: !blob?.size, decodedDuration: 0 };
    }
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      const frames = Math.min(decoded.length, Math.floor(maxSeconds * decoded.sampleRate));
      const count = Math.min(WAVEFORM_POINTS, frames);
      const envelope = new Float32Array(count);
      let globalPeak = 0;
      for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
        const channel = decoded.getChannelData(ch);
        let start = 0;
        for (let i = 0; i < count; i += 1) {
          const end = Math.floor((i + 1) * frames / count);
          let peak = 0;
          let energy = 0;
          for (let j = start; j < end; j += 1) {
            peak = Math.max(peak, Math.abs(channel[j]));
            energy += channel[j] * channel[j];
          }
          const rms = Math.sqrt(energy / Math.max(1, end - start));
          envelope[i] = Math.max(envelope[i], 0.85 * peak + 0.15 * rms);
          globalPeak = Math.max(globalPeak, peak);
          start = end;
        }
      }

      // Normalize linearly against the take's peak without compressing dynamic range
      // so subtle vocal intensity and pitch changes remain distinct across syllables.
      const reference = Math.max(0.08, globalPeak);
      const waveformBars = Array.from(envelope, (level) =>
        Number(Math.min(1, Math.max(0, level - 0.002) / reference).toFixed(4))
      );
      const isSilent = globalPeak < 0.012;
      const safeDuration =
        Number.isFinite(decoded.duration) && decoded.duration > 0
          ? Number((frames / decoded.sampleRate).toFixed(2))
          : 0;

      return {
        trimmedBlob: frames < decoded.length ? encodePcmWav(decoded, frames) : null,
        playbackBlob: preparePlayback && frames === decoded.length ? encodePcmWav(decoded, frames) : null,
        waveformBars,
        peakAmplitude: Number(globalPeak.toFixed(4)),
        isSilent,
        decodedDuration: safeDuration,
      };
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return { waveformBars: null, peakAmplitude: null, isSilent: false, decodedDuration: 0 };
  }
}

/**
 * Browser MediaRecorder controller capturing compressed voice (~32 kbps),
 * providing live microphone AnalyserNode peak levels during recording and dense PCM envelopes on stop.
 */
export function createVoiceRecorderController({ maxSeconds = Infinity, onDeadline, playBeep = true } = {}) {
  let deadlineTimer;
  let mediaStream = null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;
  let aborted = false;
  let liveCtx = null;
  let liveAnalyser = null;
  let liveDataBuf = null;

  const cleanupLiveAnalyser = () => {
    liveAnalyser = null;
    liveDataBuf = null;
    if (liveCtx) {
      liveCtx.close().catch(() => {});
      liveCtx = null;
    }
  };

  const cleanupStream = () => {
    cleanupLiveAnalyser();
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
  };

  const playStartBeep = async () => {
    const ctx = liveCtx;
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    if (aborted || ctx !== liveCtx || recorder?.state !== 'recording' || Date.now() - startedAt > 500) return;

    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.setValueAtTime(0.18, now + 0.12);
    gain.gain.linearRampToValueAtTime(0, now + 0.16);
    tone.connect(gain).connect(ctx.destination);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
    tone.start(now);
    tone.stop(now + 0.16);
  };

  return {
    async start() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        return { active: false };
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (aborted) {
          cleanupStream();
          return { active: false };
        }

        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            liveCtx = new AudioCtx();
            const source = liveCtx.createMediaStreamSource(mediaStream);
            liveAnalyser = liveCtx.createAnalyser();
            liveAnalyser.fftSize = 2048;
            source.connect(liveAnalyser);
            liveDataBuf = new Float32Array(liveAnalyser.fftSize);
          }
        } catch {
          cleanupLiveAnalyser();
        }

        const mimeType = chooseSupportedMimeType();
        const options = {
          audioBitsPerSecond: 32000,
          ...(mimeType ? { mimeType } : {}),
        };
        recorder = new MediaRecorder(mediaStream, options);
        chunks = [];
        startedAt = Date.now();
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.start(200);
        if (Number.isFinite(maxSeconds)) deadlineTimer = setTimeout(onDeadline, maxSeconds * 1000);
        if (playBeep) playStartBeep().catch(() => {});
        return {
          active: true,
          mimeType: recorder.mimeType || mimeType || 'audio/webm',
          audioTrack: mediaStream.getAudioTracks()[0],
        };
      } catch (error) {
        cleanupStream();
        return { active: false, errorName: error?.name };
      }
    },

    sampleTelemetry() {
      if (!liveAnalyser || !liveDataBuf || !liveCtx) {
        return { level: 0, pitchHz: 0 };
      }
      liveAnalyser.getFloatTimeDomainData(liveDataBuf);
      let peak = 0;
      for (const sample of liveDataBuf) peak = Math.max(peak, Math.abs(sample));
      const level = Math.max(0, Math.min(1, (20 * Math.log10(peak || 1e-6) + 60) / 60));
      const pitchHz = detectFundamentalPitchHz(liveDataBuf, liveCtx.sampleRate);
      return { level, pitchHz };
    },

    sampleMicLevel() {
      if (!liveAnalyser || !liveDataBuf) return 0;
      liveAnalyser.getFloatTimeDomainData(liveDataBuf);
      let peak = 0;
      for (const sample of liveDataBuf) peak = Math.max(peak, Math.abs(sample));
      return Math.max(0, Math.min(1, (20 * Math.log10(peak) + 60) / 60));
    },

    stop({ playbackOnly = false } = {}) {
      clearTimeout(deadlineTimer);
      return new Promise((resolve) => {
        if (!recorder || recorder.state === 'inactive') {
          cleanupStream();
          resolve(null);
          return;
        }

        const mimeType = recorder.mimeType || 'audio/webm';
        const elapsedSeconds = (Date.now() - startedAt) / 1000;
        recorder.onstop = async () => {
          cleanupStream();
          const blob = new Blob(chunks, { type: mimeType });
          chunks = [];
          if (playbackOnly) {
            resolve(blob.size ? { objectUrl: URL.createObjectURL(blob) } : null);
            return;
          }
          const elapsedFallback = Math.max(1, Math.round(elapsedSeconds));
          const waveStats = await analyzeAudioBlobWaveform(blob, maxSeconds);
          if (!waveStats.decodedDuration && elapsedSeconds > maxSeconds) {
            resolve(null);
            return;
          }
          const recording = waveStats.trimmedBlob || blob;
          const objectUrl = URL.createObjectURL(recording);
          const audioBase64 = await blobToBase64(recording).catch(() => '');
          const durationSeconds =
            waveStats.decodedDuration > 0
              ? Math.max(1, Math.round(waveStats.decodedDuration))
              : elapsedFallback;
          resolve({
            blob: recording,
            objectUrl,
            audioBase64,
            mimeType: recording.type,
            durationSeconds,
            exactDurationSec: waveStats.decodedDuration || elapsedFallback,
            waveformBars: waveStats.waveformBars,
            peakAmplitude: waveStats.peakAmplitude,
            isSilent: Boolean(waveStats.isSilent),
          });
        };

        try {
          recorder.stop();
        } catch {
          cleanupStream();
          resolve(null);
        }
      });
    },

    abort() {
      clearTimeout(deadlineTimer);
      aborted = true;
      try {
        if (recorder && recorder.state !== 'inactive') {
          recorder.onstop = null;
          recorder.stop();
        }
      } catch {
        // Ignore abort errors
      }
      chunks = [];
      cleanupStream();
    },
  };
}
