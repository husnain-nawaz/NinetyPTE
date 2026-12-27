import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { useTheme } from '../../../frontend/src/theme/themeContext';

const CLOCK_DRIFT_TOLERANCE_MS = 120;
const CLOCK_RESET_THRESHOLD_MS = 750;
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
  const canvasRef = useRef(null);
  const playedRef = useRef(null);
  const dragPointer = useRef(null);
  const revealRef = useRef(null);
  const cursorRef = useRef(null);
  const animationsRef = useRef([]);
  const lastTargetRef = useRef(0);
  const lastBaseRateRef = useRef(0);
  const frozenPositionRef = useRef(null);

  useLayoutEffect(() => {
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
  }, []);

  useImperativeHandle(progressRef, () => (ratio, duration = 1, rate = 0, holdPosition = false) => {
    const target = Math.min(1, Math.max(0, ratio)) * 1000;
    const animations = animationsRef.current;
    const cursor = animations[2];
    if (!cursor) return;
    const previousTarget = lastTargetRef.current;
    lastTargetRef.current = target;
    const frozenPosition = frozenPositionRef.current;
    const rendered = frozenPosition ?? Math.min(1000, Math.max(0, Number(cursor.currentTime) || 0));
    const running = cursor.playState === 'running';
    if (holdPosition) {
      if (frozenPosition != null || cursor.playState === 'paused') return;

      // Read all three rendered layers before removing their running animations.
      const layers = animations.map(animation => animation.effect.target);
      const width = cursorRef.current.getBoundingClientRect().width;
      const positions = width ? layers.map(layer => {
        const transform = getComputedStyle(layer).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41 / width * 100;
      }) : [rendered / 10 - 100, 100 - rendered / 10, rendered / 10];
      frozenPositionRef.current = Math.max(0, Math.min(1000, positions[2] * 10));
      animations.forEach((animation, index) => {
        layers[index].style.transform = `translateX(${positions[index]}%)`;
        animation.cancel();
      });
      return;
    }

    if (!rate || target === 1000) {
      frozenPositionRef.current = null;
      if (cursor.playState === 'paused' && target === rendered) return;
      for (const animation of animations) {
        animation.pause();
        animation.currentTime = target;
      }
      return;
    }

    const playbackRate = rate / duration;
    const driftMs = (target - rendered) * duration;
    // Some browsers report the same media time for many consecutive frames.
    // Keep the compositor moving between samples and adjust only on new ones.
    const freshSample = target > previousTarget;
    const needsResync = freshSample && Math.abs(driftMs) > CLOCK_RESET_THRESHOLD_MS;
    const baseRateChanged = lastBaseRateRef.current !== playbackRate;
    lastBaseRateRef.current = playbackRate;
    if (cursor.playState === 'finished' && !needsResync) return;
    if (!running || needsResync) {
      // The media playing event can precede the first audible sample.
      if (!freshSample) return;
      const position = frozenPosition ?? target;
      frozenPositionRef.current = null;
      const timelineTime = cursor.timeline?.currentTime;
      for (const animation of animations) {
        animation.playbackRate = playbackRate;
        if (typeof timelineTime === 'number') {
          animation.startTime = timelineTime - position / playbackRate;
        } else {
          animation.currentTime = position;
          animation.play();
        }
      }
      return;
    }

    if (!baseRateChanged && !freshSample) return;
    const correction = !baseRateChanged && Math.abs(driftMs) > CLOCK_DRIFT_TOLERANCE_MS
      ? Math.max(-MAX_RATE_CORRECTION, Math.min(MAX_RATE_CORRECTION, driftMs / 1600))
      : 0;
    const correctedRate = playbackRate * (1 + correction);
    if (Math.abs(cursor.playbackRate - correctedRate) > 0.000001) {
      animations.forEach(animation => animation.updatePlaybackRate(correctedRate));
    }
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
