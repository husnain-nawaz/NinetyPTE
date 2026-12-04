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

const SAMPLE_COUNT = 160;
const FLAT_WAVEFORM = Array.from({ length: SAMPLE_COUNT }, () => 0.02);

/**
 * Decodes recorded Blob PCM frames into 160 normalized (0.02..1.0) mirrored waveform peaks,
 * applying perceptual compression so even soft speech shows clear detail while silence stays flat.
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
      const step = Math.max(1, Math.floor(channel.length / SAMPLE_COUNT));
      const bars = [];
      let globalPeak = 0;

      for (let i = 0; i < SAMPLE_COUNT; i += 1) {
        const start = i * step;
        const end = Math.min(channel.length, start + step);
        const stride = Math.max(1, Math.floor((end - start) / 24));
        let maxAbs = 0;
        for (let j = start; j < end; j += stride) {
          const val = Math.abs(channel[j]);
          if (val > maxAbs) maxAbs = val;
        }
        if (maxAbs > globalPeak) globalPeak = maxAbs;
        // Perceptual speech curve: soft whispers remain clearly visible, noise floor (<0.01) stays near 0.02
        const shaped = maxAbs < 0.008 ? 0.02 : Math.min(1, Math.max(0.05, Math.pow(maxAbs * 1.6, 0.58)));
        bars.push(Number(shaped.toFixed(3)));
      }

      const isSilent = globalPeak < 0.012;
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
 * providing live microphone AnalyserNode RMS levels during recording and crisp PCM peaks on stop.
 */
export function createVoiceRecorderController() {
  let mediaStream = null;
  let recorder = null;
  let chunks = [];
  let startedAt = 0;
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

        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            liveCtx = new AudioCtx();
            const source = liveCtx.createMediaStreamSource(mediaStream);
            liveAnalyser = liveCtx.createAnalyser();
            liveAnalyser.fftSize = 256;
            source.connect(liveAnalyser);
            liveDataBuf = new Uint8Array(liveAnalyser.frequencyBinCount);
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
        recorder.start(250);
        return { active: true, mimeType: recorder.mimeType || mimeType || 'audio/webm' };
      } catch {
        cleanupStream();
        return { active: false };
      }
    },

    /**
     * Returns real-time microphone amplitude (0.02..1.0) while actively recording.
     */
    sampleLiveAmplitude() {
      if (!liveAnalyser || !liveDataBuf) return 0.02;
      liveAnalyser.getByteTimeDomainData(liveDataBuf);
      let maxDev = 0;
      for (let i = 0; i < liveDataBuf.length; i += 1) {
        const dev = Math.abs(liveDataBuf[i] - 128) / 128;
        if (dev > maxDev) maxDev = dev;
      }
      if (maxDev < 0.01) return 0.02;
      return Math.min(1, Math.max(0.06, Math.pow(maxDev * 1.8, 0.58)));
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
