import { useEffect } from 'react';

export const DEFAULT_EXAM_NOISE = { enabled: false, scope: 'question', volume: 65 };

export default function useExamCentreNoise(noise, question) {
  const playing = Boolean(noise.enabled && question && (
    noise.scope === 'module' ? question.skill === 'speaking'
      : noise.scope === 'type' ? !noise.targetTaskSlug || noise.targetTaskSlug === question.taskSlug
        : noise.targetQuestionIndex === question.index
  ));

  useEffect(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!playing || !AudioCtx) return;
    let context;
    let source;
    try {
      context = new AudioCtx();
      const bufferSize = context.sampleRate * 2;
      const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let index = 0; index < bufferSize; index += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.03 * white) / 1.03;
        data[index] = lastOut * 1.6;
      }
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = ((noise.volume ?? 65) / 100) * 0.06;
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
    } catch {
      // The browser may block playback until the user interacts with the page.
    }
    return () => {
      source?.disconnect();
      if (context?.state !== 'closed') void context?.close().catch(() => {});
    };
  }, [playing, noise.volume]);
}
