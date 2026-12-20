import { useEffect, useEffectEvent, useRef } from 'react';
import { MAX_VOICE_PITCH_HZ, MIN_VOICE_PITCH_HZ, VOICE_PITCH_SESSION_MS } from '../../../backend/shared/voicePitch.js';

export const PITCH_BANDS = [
  { id: 'low', label: 'Low', min: MIN_VOICE_PITCH_HZ, max: 150 },
  { id: 'mid', label: 'Mid', min: 150, max: 250 },
  { id: 'high', label: 'High', min: 250, max: MAX_VOICE_PITCH_HZ },
];

const AXES = {
  pitch: {
    min: MIN_VOICE_PITCH_HZ, max: MAX_VOICE_PITCH_HZ, ticks: [100, 150, 200, 250, 300, 350, 400],
    label: 'Pitch over time in hertz', unit: 'Hz',
  },
  volume: {
    min: -120, max: 0, ticks: [-120, -90, -60, -30, 0],
    label: 'Microphone level over time in dBFS', unit: 'dBFS',
  },
};

const TIME_STEPS_MS = [100, 200, 500, 1000, 2000, 5000, 10000];
const MAX_PITCH_GAP_MS = 240;

export function VoicePitchChart({ samples, metric, durationMs = VOICE_PITCH_SESSION_MS, cursorMs = null, cursorSample }) {
  const chart = useRef(null);
  const redraw = useEffectEvent(() => drawChart(chart.current, samples, metric, durationMs, cursorMs, cursorSample));

  useEffect(() => {
    const observer = new ResizeObserver(() => redraw());
    observer.observe(chart.current);
    const themeObserver = new MutationObserver(() => redraw());
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
    };
  }, []);

  useEffect(() => { redraw(); }, [samples, metric, durationMs, cursorMs, cursorSample]);

  return <canvas ref={chart} className="vp-chart" role="img" aria-label={AXES[metric].label} />;
}

function drawChart(canvas, samples, metric, durationMs, cursorMs, cursorSample) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx || width < 80 || height < 60) return;

  const scale = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * scale);
  const pixelHeight = Math.round(height * scale);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const axis = AXES[metric];
  const isPitch = metric === 'pitch';
  const style = getComputedStyle(canvas);
  const color = style.getPropertyValue(isPitch ? '--vp-accent' : '--vp-teal').trim();
  const gridColor = style.getPropertyValue('--vp-line').trim();
  const muted = style.getPropertyValue('--vp-muted').trim();
  const left = 38;
  const right = width - 24;
  const top = 21;
  const bottom = height - 25;
  const end = Math.max(500, durationMs);
  const x = timeMs => left + (right - left) * timeMs / end;
  const y = value => bottom - (bottom - top) * (value - axis.min) / (axis.max - axis.min);

  if (isPitch) {
    for (const { id, min, max } of PITCH_BANDS) {
      ctx.fillStyle = style.getPropertyValue(`--vp-band-${id}-fill`).trim();
      ctx.fillRect(left, y(max), right - left, y(min) - y(max));
    }
  }

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = muted;
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.textAlign = 'right';
  ctx.fillText(axis.unit, left - 4, 12);
  for (const value of axis.ticks) {
    const position = y(value);
    ctx.beginPath();
    ctx.moveTo(left, position);
    ctx.lineTo(right, position);
    ctx.stroke();
    ctx.fillText(String(value), left - 6, position + 4);
  }
  ctx.textAlign = 'center';
  const tickStep = TIME_STEPS_MS.find(step => step >= end / (width < 360 ? 4 : 6)) ?? 10000;
  const timeTicks = [0];
  for (let time = tickStep; time <= end - tickStep * 0.75; time += tickStep) timeTicks.push(time);
  timeTicks.push(end);
  for (const time of timeTicks) {
    const position = x(time);
    ctx.beginPath();
    ctx.moveTo(position, top);
    ctx.lineTo(position, bottom);
    ctx.stroke();
    ctx.fillText(`${Math.round(time / 100) / 10}s`, position, height - 6);
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  const area = isPitch ? null : ctx.createLinearGradient(0, top, 0, bottom);
  area?.addColorStop(0, style.getPropertyValue('--vp-volume-fill').trim());
  area?.addColorStop(1, style.getPropertyValue('--vp-volume-baseline').trim());
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = isPitch ? 2.6 : 2.1;

  const pitchBridges = isPitch ? new Path2D() : null;
  let previousPitchEnd;
  let points = [];
  let previousTime = -Infinity;
  const drawSegment = () => {
    if (!points.length) return;
    const first = points[0];
    const last = points.at(-1);
    if (pitchBridges) {
      if (previousPitchEnd) {
        pitchBridges.moveTo(previousPitchEnd.x, previousPitchEnd.y);
        pitchBridges.lineTo(first.x, first.y);
      }
      previousPitchEnd = last;
    }
    if (points.length === 1) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(first.x, first.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const outline = new Path2D();
      outline.moveTo(first.x, first.y);
      for (const point of points.slice(1)) outline.lineTo(point.x, point.y);
      if (area) {
        const fill = new Path2D(outline);
        fill.lineTo(last.x, bottom);
        fill.lineTo(first.x, bottom);
        fill.closePath();
        ctx.fillStyle = area;
        ctx.fill(fill);
      }
      ctx.stroke(outline);
    }
    points = [];
  };

  for (const sample of samples) {
    const value = isPitch ? sample.hz : sample.dbfs;
    if (isPitch && !(value > 0)) {
      drawSegment();
      continue;
    }
    if (!Number.isFinite(value)) continue;
    if (sample.timeMs - previousTime > (isPitch ? MAX_PITCH_GAP_MS : 300)) drawSegment();
    points.push({ x: x(sample.timeMs), y: y(value) });
    previousTime = sample.timeMs;
  }
  drawSegment();

  if (pitchBridges) {
    // Connect measured segments visually without adding synthetic samples to the recording.
    ctx.strokeStyle = style.getPropertyValue('--vp-pitch-bridge').trim();
    ctx.stroke(pitchBridges);
  }

  if (cursorMs !== null) {
    const position = x(cursorMs);
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(position, top);
    ctx.lineTo(position, bottom);
    ctx.stroke();

    const value = isPitch ? cursorSample?.hz : cursorSample?.dbfs;
    if (Number.isFinite(value) && (!isPitch || value > 0)) {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x(cursorSample.timeMs), y(value), 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = style.getPropertyValue('--vp-sheet').trim();
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function VoiceWaveform({ samples }) {
  const heights = Array(60).fill(0);
  for (const { timeMs, dbfs } of samples) {
    const index = Math.min(heights.length - 1, Math.floor(timeMs / VOICE_PITCH_SESSION_MS * heights.length));
    const amplitude = Math.max(0, Math.min(1, (dbfs + 62) / 45));
    heights[index] = Math.max(heights[index], amplitude);
  }

  return (
    <div className="vp-waveform" aria-hidden="true">
      {heights.map((height, index) => (
        <span
          key={index}
          className={height ? 'vp-waveform-active' : undefined}
          style={{ '--vp-amplitude': height }}
        />
      ))}
    </div>
  );
}
