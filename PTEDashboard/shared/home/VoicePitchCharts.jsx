import { useEffect, useEffectEvent, useRef } from 'react';
import { MAX_VOICE_PITCH_HZ, MIN_VOICE_PITCH_HZ, VOICE_PITCH_SESSION_MS } from '../../../backend/shared/voicePitch.js';

export const PITCH_BANDS = [
  { label: 'Low', min: MIN_VOICE_PITCH_HZ, max: 150, color: '#6752cc', fill: '#f1edfb' },
  { label: 'Mid', min: 150, max: 250, color: '#255e9e', fill: '#edf4fb' },
  { label: 'High', min: 250, max: MAX_VOICE_PITCH_HZ, color: '#9c4089', fill: '#f8eff9' },
];

const AXES = {
  pitch: {
    min: MIN_VOICE_PITCH_HZ, max: MAX_VOICE_PITCH_HZ, ticks: [100, 150, 200, 250, 300, 350, 400],
    color: '#225b9c', label: 'Pitch over time in hertz', unit: 'Hz',
  },
  volume: {
    min: -120, max: 0, ticks: [-120, -90, -60, -30, 0],
    color: '#087f76', label: 'Microphone level over time in dBFS', unit: 'dBFS',
  },
};

export function VoicePitchChart({ samples, metric }) {
  const chart = useRef(null);
  const redraw = useEffectEvent(() => drawChart(chart.current, samples, metric));

  useEffect(() => {
    const observer = new ResizeObserver(() => redraw());
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { redraw(); }, [samples, metric]);

  return <canvas ref={chart} className="vp-chart" role="img" aria-label={AXES[metric].label} />;
}

function drawChart(canvas, samples, metric) {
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
  const left = 38;
  const right = width - 16;
  const top = 24;
  const bottom = height - 24;
  const x = timeMs => left + (right - left) * timeMs / VOICE_PITCH_SESSION_MS;
  const y = value => bottom - (bottom - top) * (value - axis.min) / (axis.max - axis.min);

  if (metric === 'pitch') {
    for (const { min, max, fill } of PITCH_BANDS) {
      ctx.fillStyle = fill;
      ctx.fillRect(left, y(max), right - left, y(min) - y(max));
    }
  }

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#506783';
  ctx.strokeStyle = '#ced9ea';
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
  const timeTicks = width < 295 ? [0, 10, 20, 30] : [0, 5, 10, 15, 20, 25, 30];
  for (const seconds of timeTicks) {
    const position = x(seconds * 1000);
    ctx.beginPath();
    ctx.moveTo(position, top);
    ctx.lineTo(position, bottom);
    ctx.stroke();
    ctx.fillText(seconds + 's', position, height - 6);
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  const isPitch = metric === 'pitch';
  const area = ctx.createLinearGradient(0, top, 0, bottom);
  area.addColorStop(0, 'rgba(0, 154, 139, .32)');
  area.addColorStop(1, 'rgba(0, 154, 139, .015)');
  ctx.strokeStyle = axis.color;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;

  let points = [];
  let previousTime = -Infinity;
  const drawSegment = () => {
    if (!points.length) return;
    const first = points[0];
    if (points.length === 1) {
      ctx.fillStyle = axis.color;
      ctx.fillRect(first.x - 1, first.y - 1, 2, 2);
    } else {
      const outline = new Path2D();
      outline.moveTo(first.x, first.y);
      for (const point of points.slice(1)) outline.lineTo(point.x, point.y);
      if (!isPitch) {
        const fill = new Path2D(outline);
        fill.lineTo(points.at(-1).x, bottom);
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
    if (sample.timeMs - previousTime > 300 || (isPitch && !sample.hz)) drawSegment();
    if (isPitch && !sample.hz) continue;
    points.push({ x: x(sample.timeMs), y: y(isPitch ? sample.hz : sample.dbfs) });
    previousTime = sample.timeMs;
  }
  drawSegment();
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
