import { useEffect, useImperativeHandle, useRef } from 'react';

export default function RealtimeWaveformCanvas({
  samples,
  progressRef,
  height = 138,
  onSeekRatio,
}) {
  const canvasRef = useRef(null);
  const playedRef = useRef(null);
  const dragPointer = useRef(null);
  const containerRef = useRef(null);

  useImperativeHandle(progressRef, () => ratio => {
    containerRef.current.style.setProperty('--progress', Math.min(1, Math.max(0, ratio)));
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
      const step = width / Math.max(1, bars.length - 1);
      const halfHeight = i => {
        const sample = bars[i] || 0;
        const amplitude = sample > 1 ? sample / 56 : sample; // Legacy pixel heights.
        return Math.min(1, Math.max(0, amplitude)) * (mid - 8);
      };
      ctx.fillStyle = '#c4c4c4';
      ctx.beginPath();
      ctx.moveTo(0, mid);
      for (let i = 0; i < count; i++) ctx.lineTo(i * step, mid - halfHeight(i));
      for (let i = count - 1; i >= 0; i--) ctx.lineTo(i * step, mid + halfHeight(i));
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
    <div ref={containerRef} className="relative overflow-hidden" style={{ height, '--progress': 0 }}>
      <canvas
        ref={canvasRef}
        className={`block size-full select-none ${onSeekRatio ? 'cursor-pointer touch-pan-y' : ''}`}
        aria-label="Audio waveform"
        onPointerDown={event => {
          if (!onSeekRatio || !event.isPrimary || event.button !== 0) return;
          dragPointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          seek(event);
        }}
        onPointerMove={event => {
          if (onSeekRatio && dragPointer.current === event.pointerId) seek(event);
        }}
        onLostPointerCapture={() => { dragPointer.current = null; }}
      />
      <canvas ref={playedRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full"
        style={{ clipPath: 'inset(0 calc(100% - var(--progress) * 100%) 0 0)' }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#c4c4c4]">
        <div className="h-full origin-left bg-[#ff986b]" style={{ transform: 'scaleX(var(--progress))' }} />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 inset-y-1.5"
        style={{ transform: 'translateX(calc(var(--progress) * 100%))' }}>
        <span className="absolute right-full h-full w-px bg-[#b4b4b4]" />
      </div>
    </div>
  );
}
