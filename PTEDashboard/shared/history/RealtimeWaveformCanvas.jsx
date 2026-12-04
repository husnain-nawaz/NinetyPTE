import { useEffect, useRef } from 'react';

const EMPTY_SAMPLES = Array.from({ length: 160 }, () => 0.02);

/**
 * Retina-sharp mirrored audio waveform canvas matching continuous DAW/AlphaPTE style:
 * supports live recording envelopes, silent flat baselines, orange/teal progress sweep,
 * and click-to-seek scrubbing.
 */
export default function RealtimeWaveformCanvas({
  samples = null,
  progressRatio = 0,
  isSilent = false,
  height = 76,
  activeColor = '#eb8c44',
  idleColor = '#b8bcc4',
  baselineColor = '#cbd5e1',
  onSeekRatio = null,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const width = Math.max(1, Math.floor(rect.width));
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const midY = height / 2;

    // Horizontal center zero-line
    ctx.strokeStyle = baselineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    const list =
      isSilent
        ? EMPTY_SAMPLES
        : Array.isArray(samples) && samples.length > 0
          ? samples
          : EMPTY_SAMPLES;

    const total = list.length;
    const step = width / total;
    const barW = Math.max(1.2, Math.min(2.6, step * 0.65));
    const maxHalfH = Math.max(4, midY - 6);
    const playX = Math.max(0, Math.min(1, Number(progressRatio) || 0)) * width;

    for (let i = 0; i < total; i += 1) {
      const raw = Number(list[i]) || 0;
      const norm = raw > 1 ? Math.min(1, raw / 56) : Math.max(0.01, Math.min(1, raw));
      const x = i * step + step * 0.5;
      const halfH = isSilent || norm <= 0.025 ? 0.6 : Math.max(1.5, norm * maxHalfH);

      ctx.fillStyle = x <= playX && progressRatio > 0 ? activeColor : idleColor;
      ctx.fillRect(x - barW / 2, midY - halfH, barW, halfH * 2);
    }

    if (progressRatio > 0 && progressRatio < 1) {
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(playX, 4);
      ctx.lineTo(playX, height - 4);
      ctx.stroke();
    }
  }, [samples, progressRatio, isSilent, height, activeColor, idleColor, baselineColor]);

  const handleClick = (e) => {
    if (!onSeekRatio || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekRatio(ratio);
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{ height: `${height}px` }}
      className={`w-full block ${onSeekRatio ? 'cursor-pointer' : ''}`}
      aria-label="Audio waveform"
    />
  );
}
