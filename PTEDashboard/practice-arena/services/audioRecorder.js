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

/**
 * Lightweight browser MediaRecorder controller capturing compressed voice (~32 kbps)
 * so Speaking audio uploads stay small for Gemini free-tier scoring and instant playback.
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
          const audioBase64 = await blobToBase64(blob).catch(() => '');
          resolve({ blob, objectUrl, audioBase64, mimeType, durationSeconds });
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
