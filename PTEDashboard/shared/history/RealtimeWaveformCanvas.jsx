import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';

export default function RealtimeWaveformCanvas({
  samples,
  progressRef,
  height = 138,
  onSeekRatio,
  onScrubStart,
  onScrubEnd,
}) {
  const canvasRef = useRef(null);
  const playedRef = useRef(null);
  const dragPointer = useRef(null);
  const revealRef = useRef(null);
  const cursorRef = useRef(null);
  const animationsRef = useRef([]);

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
    return () => animations.forEach(animation => animation.cancel());
  }, []);

  useImperativeHandle(progressRef, () => (ratio, duration = 1, rate = 0) => {
    const target = Math.min(1, Math.max(0, ratio)) * 1000;
    const animations = animationsRef.current;
    const cursor = animations[2];
    if (!cursor) return;
    const running = cursor.playState === 'running';
    // Let the compositor run between media clock readings, including busy UI frames.
    if (rate && running && Math.abs(cursor.playbackRate - rate / duration) < 0.000001 &&
        Math.abs(cursor.currentTime - target) * duration < 120) return;
    for (const animation of animations) {
      animation.currentTime = target;
      if (rate && target < 1000) {
        animation.playbackRate = rate / duration;
        animation.play();
      } else {
        animation.pause();
      }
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
      ctx.fillRect(0, mid, width, 1 / (window.devicePixelRatio || 1));
      // Keep each transient at its sample position, including short, quiet attacks.
      const spikes = Math.min(count, canvas.width);
      const peaks = [];
      for (let i = 0; i < spikes; i++) {
        const start = Math.floor(i * count / spikes);
        const end = Math.floor((i + 1) * count / spikes);
        let peak = 0;
        let peakIndex = start;
        let energy = 0;
        for (let j = start; j < end; j++) {
          const value = bars[j] || 0;
          const amplitude = Math.min(1, value > 1 ? value / 56 : value);
          energy += amplitude * amplitude;
          if (amplitude > peak) {
            peak = amplitude;
            peakIndex = j;
          }
        }
        const rms = Math.sqrt(energy / (end - start));
        const level = peak * 0.35 + rms * 0.65;
        // Use a soft knee above quiet speech so loud syllables occupy less height.
        const displayLevel = level <= 0.12 ? level : 0.12 + (level - 0.12) * 0.48;
        peaks.push({ x: (peakIndex + 0.5) * width / count, height: displayLevel * (mid - 4) });
      }
      ctx.beginPath();
      ctx.moveTo(0, mid);
      for (let i = 0; i < spikes; i++) {
        const p = peaks[i];
        ctx.lineTo(p.x, mid - p.height);
      }
      for (let i = spikes - 1; i >= 0; i--) {
        const p = peaks[i];
        ctx.lineTo(p.x, mid + p.height);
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
      color.fillStyle = '#ff9259';
      color.fillRect(0, 0, played.width, played.height);
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [samples, height]);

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
