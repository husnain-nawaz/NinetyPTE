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

// Use one display scale throughout a take. Cap the gain on quiet input and
// leave the recording itself untouched.
function displayPeak(peak) {
  const signal = Math.max(0, Math.min(1, peak) - 0.001);
  return (3 * signal) / (1 + 2 * signal);
}

export async function analyzeAudioBlobWaveform(blob) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !blob?.size) {
      return { waveformBars: null, peakAmplitude: null, isSilent: !blob?.size, decodedDuration: 0 };
    }
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
      const count = Math.min(WAVEFORM_POINTS, decoded.length);
      const peaks = new Float32Array(count);
      let globalPeak = 0;
      for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
        const channel = decoded.getChannelData(ch);
        let start = 0;
        for (let i = 0; i < count; i += 1) {
          const end = Math.floor((i + 1) * channel.length / count);
          let peak = peaks[i];
          for (let j = start; j < end; j += 1) {
            peak = Math.max(peak, Math.abs(channel[j]));
          }
          peaks[i] = peak;
          globalPeak = Math.max(globalPeak, peak);
          start = end;
        }
      }

      const waveformBars = Array.from(peaks, peak => Number(displayPeak(peak).toFixed(4)));
      const isSilent = globalPeak < 0.012;
      const safeDuration =
        Number.isFinite(decoded.duration) && decoded.duration > 0
          ? Number(decoded.duration.toFixed(2))
          : 0;

      return {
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
export function createVoiceRecorderController() {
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
        playStartBeep().catch(() => {});
        return { active: true, mimeType: recorder.mimeType || mimeType || 'audio/webm' };
      } catch {
        cleanupStream();
        return { active: false };
      }
    },

    sampleMicLevel() {
      if (!liveAnalyser || !liveDataBuf) return 0;
      liveAnalyser.getFloatTimeDomainData(liveDataBuf);
      let peak = 0;
      for (const sample of liveDataBuf) peak = Math.max(peak, Math.abs(sample));
      return Math.max(0, Math.min(1, (20 * Math.log10(peak) + 60) / 60));
    },

    stop() {
      return new Promise((resolve) => {
        if (!recorder || recorder.state === 'inactive') {
          cleanupStream();
          resolve(null);
          return;
        }

        const mimeType = recorder.mimeType || 'audio/webm';
        recorder.onstop = async () => {
          cleanupStream();
          const blob = new Blob(chunks, { type: mimeType });
          chunks = [];
          const elapsedFallback = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const objectUrl = URL.createObjectURL(blob);
          const [audioBase64, waveStats] = await Promise.all([
            blobToBase64(blob).catch(() => ''),
            analyzeAudioBlobWaveform(blob),
          ]);
          const durationSeconds =
            waveStats.decodedDuration > 0
              ? Math.max(1, Math.round(waveStats.decodedDuration))
              : elapsedFallback;
          resolve({
            blob,
            objectUrl,
            audioBase64,
            mimeType,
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
