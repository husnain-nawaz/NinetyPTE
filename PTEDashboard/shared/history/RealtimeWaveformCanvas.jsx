import { useEffect, useImperativeHandle, useRef } from 'react';
import { useTheme } from '../../../frontend/src/theme/themeContext';

const CLOCK_DRIFT_TOLERANCE_MS = 120;
const MAX_RATE_CORRECTION = 0.12;

export default function RealtimeWaveformCanvas({
  samples,
  progressRef,
  height = 138,
  onSeekRatio,
  onScrubStart,
  onScrubEnd,
}) {
  const playedColor = useTheme().effectiveTheme.tokens.primary;
  const waveformRef = useRef(null);
  const canvasRef = useRef(null);
  const playedRef = useRef(null);
  const dragPointer = useRef(null);
  const frameRef = useRef(null);

  useEffect(() => () => {
    if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  useImperativeHandle(progressRef, () => {
    let position = 0;
    let lastTarget = 0;
    let lastFrame = 0;
    let baseRate = 0;
    let progressRate = 0;
    let resuming = false;

    function drawPosition(next) {
      if (next === position) return;
      position = next;
      // The line and both waveform layers use the same position in every paint.
      waveformRef.current?.style.setProperty('--waveform-progress', `${position * 100}%`);
    }

    function advance(now) {
      const elapsed = Math.max(0, now - lastFrame);
      lastFrame = Math.max(lastFrame, now);
      drawPosition(Math.min(1, position + elapsed * progressRate));
      frameRef.current = position < 1 ? requestAnimationFrame(advance) : null;
    }

    return (ratio, duration = 1, rate = 0, holdPosition = false) => {
      const target = Math.min(1, Math.max(0, ratio));
      const freshSample = target > lastTarget;
      lastTarget = target;
      if (holdPosition || !rate) {
        // Pause leaves the last painted position alone, even if the media clock lags behind it.
        resuming = holdPosition && (resuming || frameRef.current != null);
        if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
        if (!holdPosition) drawPosition(target);
        return;
      }

      const nextRate = rate / (duration * 1000);
      if (frameRef.current == null) {
        // Initial playback waits for the media clock. Resume already has a displayed position.
        if ((!freshSample && !resuming) || position >= 1) return;
        if (!resuming) drawPosition(Math.max(position, target));
        resuming = false;
        lastFrame = performance.now();
        baseRate = nextRate;
        progressRate = baseRate;
        frameRef.current = requestAnimationFrame(advance);
        return;
      }

      if (baseRate === nextRate && !freshSample) return;
      const predicted = position + Math.max(0, performance.now() - lastFrame) * progressRate;
      const driftMs = (target - predicted) * duration * 1000;
      const correction = baseRate === nextRate && Math.abs(driftMs) > CLOCK_DRIFT_TOLERANCE_MS
        ? Math.max(-MAX_RATE_CORRECTION, Math.min(MAX_RATE_CORRECTION, driftMs / 1600))
        : 0;
      baseRate = nextRate;
      progressRate = baseRate * (1 + correction);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bars = samples;
    const count = bars?.length || 0;
    let width = 0;
    const mid = height / 2;

    function draw() {
      ctx.clearRect(0, 0, width, height);
      if (!count || !width) return;
      ctx.fillStyle = '#c4c4c4';
      const centerLineHeight = 1 / (window.devicePixelRatio || 1);
      ctx.fillRect(0, mid - centerLineHeight / 2, width, centerLineHeight);

      const pointCount = Math.max(2, Math.min(count, Math.ceil(width / 3)));
      const step = width / (pointCount - 1);
      const maxHeight = mid - 10;
      const envelope = new Float32Array(pointCount);
      for (let i = 0; i < pointCount; i++) {
        const start = Math.floor(i * count / pointCount);
        const end = Math.max(start + 1, Math.floor((i + 1) * count / pointCount));
        let peak = 0;
        let energy = 0;
        for (let j = start; j < end; j++) {
          const value = bars[j] || 0;
          const amplitude = Math.min(1, value > 1 ? value / 56 : value);
          energy += amplitude * amplitude;
          if (amplitude > peak) peak = amplitude;
        }
        const rms = Math.sqrt(energy / Math.max(1, end - start));
        const rawLevel = peak * 0.85 + rms * 0.15;
        const displayLevel = Math.min(1, Math.pow(Math.max(0, rawLevel), 1.15));
        envelope[i] = displayLevel * maxHeight;
      }

      ctx.beginPath();
      ctx.moveTo(0, mid - envelope[0]);
      for (let i = 1; i < pointCount; i++) {
        ctx.lineTo(i * step, mid - envelope[i]);
      }
      for (let i = pointCount - 1; i >= 0; i--) {
        ctx.lineTo(i * step, mid + envelope[i]);
      }
      ctx.closePath();
      ctx.fill();
    }

    function resize() {
      width = canvas.getBoundingClientRect().width;
      if (!width) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      draw();
      // Paint the played layer once. During playback only its clipping edge moves.
      const played = playedRef.current;
      played.width = canvas.width;
      played.height = canvas.height;
      const color = played.getContext('2d');
      if (!color) return;
      color.drawImage(canvas, 0, 0);
      color.globalCompositeOperation = 'source-in';
      color.fillStyle = playedColor;
      color.fillRect(0, 0, played.width, played.height);
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [samples, height, playedColor]);

  function seek(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width) onSeekRatio(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)));
  }

  return (
    <div ref={waveformRef} className="relative overflow-hidden" style={{ height }}>
      <canvas
        ref={canvasRef}
        className={`block size-full select-none ${onSeekRatio ? 'cursor-pointer touch-pan-y' : ''}`}
        aria-label="Audio waveform"
        onPointerDown={event => {
          if (!onSeekRatio || !event.isPrimary || event.button !== 0) return;
          dragPointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          onScrubStart();
          seek(event);
        }}
        onPointerMove={event => {
          if (onSeekRatio && dragPointer.current === event.pointerId) seek(event);
        }}
        onPointerUp={event => {
          if (dragPointer.current === event.pointerId) seek(event);
        }}
        onLostPointerCapture={() => {
          if (dragPointer.current === null) return;
          dragPointer.current = null;
          onScrubEnd();
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ transform: 'translate3d(calc(var(--waveform-progress, 0%) - 100%), 0, 0)' }}
      >
        <canvas
          ref={playedRef}
          className="block size-full"
          style={{ transform: 'translate3d(calc(100% - var(--waveform-progress, 0%)), 0, 0)' }}
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 inset-y-1.5"
        style={{ transform: 'translate3d(var(--waveform-progress, 0%), 0, 0)' }}
      >
        <span className="absolute right-full h-full w-px bg-[#b4b4b4]" />
      </div>
    </div>
  );
}
