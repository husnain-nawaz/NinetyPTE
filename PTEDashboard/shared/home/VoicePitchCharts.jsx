import { useEffect, useRef } from 'react';
import { MAX_VOICE_PITCH_HZ, MIN_VOICE_PITCH_HZ, VOICE_PITCH_SESSION_MS } from '../../../backend/shared/voicePitch.js';

const AXES = {
  pitch: { min: MIN_VOICE_PITCH_HZ, max: MAX_VOICE_PITCH_HZ, ticks: [100, 175, 250, 325, 400], color: '#0d5488', label: 'Pitch over time in hertz' },
  volume: { min: -120, max: 0, ticks: [-120, -90, -60, -30, 0], color: '#0f766e', label: 'Microphone level over time in dBFS' },
};

export function VoicePitchChart({ samples, metric }) {
  const chart = useRef(null);

  useEffect(() => {
    const { width, height } = chart.current;
    const ctx = chart.current.getContext('2d');
    if (!ctx) return;
    const axis = AXES[metric];
    const box = { left: 48, right: 16, top: 16, bottom: 34 };
    const x = timeMs => box.left + timeMs * (width - box.left - box.right) / VOICE_PITCH_SESSION_MS;
    const y = value => height - box.bottom - (value - axis.min) * (height - box.top - box.bottom) / (axis.max - axis.min);

    ctx.clearRect(0, 0, width, height);
    ctx.font = '14px system-ui';
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;

    for (const value of axis.ticks) {
      const pointY = y(value);
      ctx.beginPath();
      ctx.moveTo(x(0), pointY);
      ctx.lineTo(x(VOICE_PITCH_SESSION_MS), pointY);
      ctx.stroke();
      ctx.fillText(String(value), 6, pointY + 5);
    }
    for (const seconds of [0, 5, 10, 15, 20, 25, 30]) {
      const pointX = x(seconds * 1000);
      ctx.beginPath();
      ctx.moveTo(pointX, box.top);
      ctx.lineTo(pointX, height - box.bottom);
      ctx.stroke();
      ctx.fillText(seconds + 's', pointX - 10, height - 10);
    }

    ctx.strokeStyle = axis.color;
    ctx.fillStyle = axis.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();

    let previousTime = null;
    for (const sample of samples) {
      const value = metric === 'pitch' ? sample.hz : sample.dbfs;
      if (metric === 'pitch' && !value) {
        previousTime = null;
        continue;
      }
      const pointX = x(sample.timeMs);
      const pointY = y(value);
      if (previousTime !== null && sample.timeMs - previousTime <= 300) ctx.lineTo(pointX, pointY);
      else {
        ctx.fillRect(pointX - 1, pointY - 1, 2, 2);
        ctx.moveTo(pointX, pointY);
      }
      previousTime = sample.timeMs;
    }
    ctx.stroke();
  }, [samples, metric]);

  return <canvas ref={chart} className="w-full" width="600" height="250" role="img" aria-label={AXES[metric].label} />;
}

export function VoiceWaveform({ samples }) {
  const heights = Array(60).fill(0);
  for (const point of samples) {
    const index = Math.min(heights.length - 1, Math.floor(point.timeMs / VOICE_PITCH_SESSION_MS * heights.length));
    const amplitude = Math.min(1, 10 ** (point.dbfs / 20) * 7);
    heights[index] = Math.max(heights[index], amplitude);
  }

  return (
    <div className="flex h-14 items-center gap-1" aria-hidden="true">
      {heights.map((height, index) => (
        <span
          key={index}
          className={'min-w-0 flex-1 rounded-full ' + (height > 0.035 ? 'bg-[#1d6598]' : 'bg-slate-200')}
          style={{ height: Math.max(6, height * 100) + '%' }}
        />
      ))}
    </div>
  );
}
