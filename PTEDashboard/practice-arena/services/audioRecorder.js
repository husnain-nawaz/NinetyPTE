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

const FLAT_WAVEFORM = Array.from({ length: 42 }, () => 2);

/**
 * Decodes recorded audio PCM samples in-browser to extract real waveform peaks
 * and detect silent/empty microphone captures cleanly before scoring.
 */
async function analyzeAudioBlobWaveform(blob) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !blob || !blob.size) {
      return { waveformBars: FLAT_WAVEFORM, peakAmplitude: 0, isSilent: true };
    }
    const ctx = new AudioCtx();
    try {
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      const channel = decoded.getChannelData(0);
      const barCount = 42;
      const step = Math.max(1, Math.floor(channel.length / barCount));
      const bars = [];
      let globalPeak = 0;

      for (let i = 0; i < barCount; i += 1) {
        const start = i * step;
        const end = Math.min(channel.length, start + step);
        let maxAbs = 0;
        for (let j = start; j < end; j += 8) {
          const val = Math.abs(channel[j]);
          if (val > maxAbs) maxAbs = val;
        }
        if (maxAbs > globalPeak) globalPeak = maxAbs;
        bars.push(Math.max(2, Math.min(54, Math.round(maxAbs * 110))));
      }

      const isSilent = globalPeak < 0.015;
      return {
        waveformBars: isSilent ? FLAT_WAVEFORM : bars,
        peakAmplitude: Number(globalPeak.toFixed(4)),
        isSilent,
      };
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return { waveformBars: null, peakAmplitude: null, isSilent: false };
  }
}

/**
 * Browser MediaRecorder controller capturing compressed voice (~32 kbps),
 * computing real PCM waveform bars and detecting silent recordings.
 */
export function createVoiceRecorderController() {
  let mediaStream = null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;

  const cleanupStream = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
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
        recorder.start(250);
        return { active: true, mimeType: recorder.mimeType || mimeType || 'audio/webm' };
      } catch {
        cleanupStream();
        return { active: false };
      }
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
          const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const objectUrl = URL.createObjectURL(blob);
          const [audioBase64, waveStats] = await Promise.all([
            blobToBase64(blob).catch(() => ''),
            analyzeAudioBlobWaveform(blob),
          ]);
          resolve({
            blob,
            objectUrl,
            audioBase64,
            mimeType,
            durationSeconds,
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
