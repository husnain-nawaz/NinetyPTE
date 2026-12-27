import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { useTheme } from '../../../frontend/src/theme/themeContext';

const CLOCK_DRIFT_LIMIT_MS = 120;

function positionWaveform(mask, played, cursor, progress) {
  const percent = progress * 100;
  mask.style.transform = `translate3d(${percent - 100}%, 0, 0)`;
  played.style.transform = `translate3d(${100 - percent}%, 0, 0)`;
  cursor.style.transform = `translate3d(${percent}%, 0, 0)`;
}

export default function RealtimeWaveformCanvas({
  samples,
  progressRef,
  frameDriven = false,
  height = 138,
  onSeekRatio,
  onScrubStart,
  onScrubEnd,
}) {
  const playedColor = useTheme().effectiveTheme.tokens.primary;
  const canvasRef = useRef(null);
  const playedRef = useRef(null);
  const dragPointer = useRef(null);
  const revealRef = useRef(null);
  const cursorRef = useRef(null);
  const animationsRef = useRef([]);
  const lastTargetRef = useRef(0);

  useLayoutEffect(() => {
    if (frameDriven) {
      const mask = revealRef.current;
      const played = playedRef.current;
      const cursor = cursorRef.current;
      positionWaveform(mask, played, cursor, 0);
      return () => {
        for (const element of [mask, played, cursor]) element.style.removeProperty('transform');
      };
    }
    // Slide the mask and counter-slide its contents so the waveform stays fixed.
    const layers = [[revealRef.current, -100, 0], [playedRef.current, 100, 0], [cursorRef.current, 0, 100]];
    const animations = layers.map(([element, from, to]) => {
      const animation = element.animate([
        { transform: `translateX(${from}%)` },
        { transform: `translateX(${to}%)` },
      ], { duration: 1000, fill: 'both' });
      animation.pause();
      animation.currentTime = 0;
      return animation;
    });
    animationsRef.current = animations;
    return () => {
      animations.forEach(animation => animation.cancel());
      animationsRef.current = [];
    };
  }, [frameDriven]);

  useImperativeHandle(progressRef, () => (ratio, duration = 1, rate = 0, buffering = false) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    if (frameDriven) {
      positionWaveform(revealRef.current, playedRef.current, cursorRef.current, clamped);
      return;
    }
    const target = clamped * 1000;
    const animations = animationsRef.current;
    const cursor = animations[2];
    if (!cursor) return;
    const previousTarget = lastTargetRef.current;
    lastTargetRef.current = target;
    const rendered = Math.min(1000, Math.max(0, Number(cursor.currentTime) || 0));
    const running = cursor.playState === 'running';
    const playbackRate = rate / duration;
    const aligned = Math.abs(rendered - target) * duration < CLOCK_DRIFT_LIMIT_MS;
    if (rate && running && aligned && Math.abs(cursor.playbackRate - playbackRate) < 0.000001) return;

    // Wait for the playback clock to advance. If the cursor gets ahead, hold it
    // until the audio catches up so startup and buffering cannot rewind the line.
    const position = rate || buffering ? Math.max(rendered, target) : target;
    const advance = rate && position < 1000 && ((running && aligned) || (target > previousTarget && target >= rendered));
    for (const animation of animations) {
      if (advance) {
        animation.currentTime = position;
        animation.playbackRate = playbackRate;
        animation.play();
      } else {
        animation.pause();
        animation.currentTime = position;
      }
    }
  }, [frameDriven]);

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
    <div className="relative overflow-hidden" style={{ height }}>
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
      <div ref={revealRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <canvas ref={playedRef} className="block size-full" />
      </div>
      <div ref={cursorRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 inset-y-1.5">
        <span className="absolute right-full h-full w-px bg-[#b4b4b4]" />
      </div>
    </div>
  );
}
