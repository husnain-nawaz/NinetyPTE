import { useEffect, useRef } from 'react';

const EMPTY_SAMPLES = Array.from({ length: 360 }, () => 0.015);

function drawFilledMirrorSilhouette(ctx, list, width, midY, maxHalfH, isSilent) {
  const total = list.length;
  if (total < 2) return;

  ctx.beginPath();
  ctx.moveTo(0, midY);

  // Upper envelope left -> right
  for (let i = 0; i < total; i += 1) {
    const raw = Number(list[i]) || 0;
    const norm = raw > 1 ? Math.min(1, raw / 56) : Math.max(0.01, Math.min(1, raw));
    const halfH = isSilent || norm <= 0.02 ? 0.6 : norm * maxHalfH;
    const x = (i / (total - 1)) * width;
    ctx.lineTo(x, midY - halfH);
  }

  // Lower mirrored envelope right -> left
  for (let i = total - 1; i >= 0; i -= 1) {
    const raw = Number(list[i]) || 0;
    const norm = raw > 1 ? Math.min(1, raw / 56) : Math.max(0.01, Math.min(1, raw));
    const halfH = isSilent || norm <= 0.02 ? 0.6 : norm * maxHalfH;
    const x = (i / (total - 1)) * width;
    ctx.lineTo(x, midY + halfH);
  }

  ctx.closePath();
  ctx.fill();
}

/**
 * Retina-sharp continuous filled mirrored audio waveform canvas matching desktop/WaveSurfer
 * visual physics: seamless organic envelope, smooth 60fps cursor line sweep, and pointer drag-to-seek.
 */
export default function RealtimeWaveformCanvas({
  samples = null,
  progressRatio = 0,
  isSilent = false,
  height = 84,
  activeColor = '#28c2b9',
  idleColor = '#bfc3cb',
  cursorColor = '#0ea5a0',
  baselineColor = '#b8bec8',
  onSeekRatio = null,
}) {
  const canvasRef = useRef(null);
  const draggingRef = useRef(false);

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
    const maxHalfH = Math.max(6, midY - 6);
    const list =
      isSilent
        ? EMPTY_SAMPLES
        : Array.isArray(samples) && samples.length >= 2
          ? samples
          : EMPTY_SAMPLES;

    const clampedRatio = Math.max(0, Math.min(1, Number(progressRatio) || 0));
    const playX = clampedRatio * width;

    // 1. Unplayed silhouette across full width
    ctx.save();
    ctx.fillStyle = idleColor;
    drawFilledMirrorSilhouette(ctx, list, width, midY, maxHalfH, isSilent);
    ctx.restore();

    // 2. Played region silhouette clipped cleanly up to playX
    if (clampedRatio > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, playX, height);
      ctx.clip();
      ctx.fillStyle = activeColor;
      drawFilledMirrorSilhouette(ctx, list, width, midY, maxHalfH, isSilent);
      ctx.restore();
    }

    // 3. Crisp center axis line
    ctx.strokeStyle = baselineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // 4. Vertical playhead / recording cursor line
    if (clampedRatio > 0 && clampedRatio < 1) {
      ctx.strokeStyle = cursorColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(playX, 2);
      ctx.lineTo(playX, height - 2);
      ctx.stroke();
    }
  }, [samples, progressRatio, isSilent, height, activeColor, idleColor, cursorColor, baselineColor]);

  const emitSeekAtClientX = (clientX) => {
    if (!onSeekRatio || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeekRatio(ratio);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        if (!onSeekRatio) return;
        draggingRef.current = true;
        emitSeekAtClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || !onSeekRatio) return;
        emitSeekAtClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
      }}
      style={{ height: `${height}px` }}
      className={`w-full block select-none ${onSeekRatio ? 'cursor-pointer' : ''}`}
      aria-label="Audio waveform"
    />
  );
}
