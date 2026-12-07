import { useEffect, useState } from 'react';

const pad2 = (value) => String(Math.max(0, Math.min(99, value))).padStart(2, '0');

function computeRemainingParts(countdownEndsAt, rollingHours, mountedAtMs) {
  let targetMs = 0;
  if (countdownEndsAt) {
    const parsed = new Date(countdownEndsAt).getTime();
    if (Number.isFinite(parsed) && parsed > 0) targetMs = parsed;
  }
  if (!targetMs && rollingHours > 0) {
    targetMs = mountedAtMs + rollingHours * 3600 * 1000;
  }
  const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  return {
    d: Math.floor(diffSec / 86400),
    h: Math.floor((diffSec % 86400) / 3600),
    m: Math.floor((diffSec % 3600) / 60),
    s: diffSec % 60,
  };
}

function DigitPair({ value, label, compact = false }) {
  const digits = pad2(value).split('');
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-1">
        {digits.map((digit, index) => (
          <span
            key={index}
            className={`relative inline-flex items-center justify-center rounded-md border border-white/15 bg-white/15 font-black text-white shadow-inner backdrop-blur-xs tabular-nums ${
              compact ? 'h-8 w-6 text-base' : 'h-9 w-7 sm:h-11 sm:w-8 text-lg sm:text-xl'
            }`}
          >
            <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/15" />
            {digit}
          </span>
        ))}
      </div>
      <span className="mt-1 text-[10px] font-semibold tracking-wide text-white/80">{label}</span>
    </div>
  );
}

/**
 * Split-digit flip-clock style countdown timer matching the "OFFER ENDS IN" section.
 */
export default function PromoCountdownClock({
  label = 'OFFER ENDS IN',
  countdownEndsAt = '',
  rollingHours = 6,
  compact = false,
}) {
  const [mountedAt] = useState(() => Date.now());
  const [parts, setParts] = useState(() =>
    computeRemainingParts(countdownEndsAt, rollingHours, mountedAt)
  );

  useEffect(() => {
    const update = () => {
      setParts(computeRemainingParts(countdownEndsAt, rollingHours, mountedAt));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [countdownEndsAt, rollingHours, mountedAt]);

  return (
    <div className="flex flex-col items-center shrink-0">
      <div className="flex items-center gap-2 w-full mb-2">
        <span className="h-px flex-1 bg-white/35 min-w-6" />
        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white/95 whitespace-nowrap">
          {label || 'OFFER ENDS IN'}
        </span>
        <span className="h-px flex-1 bg-white/35 min-w-6" />
      </div>

      <div className="flex items-start gap-1.5 sm:gap-2">
        <DigitPair value={parts.d} label="Day" compact={compact} />
        <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
        <DigitPair value={parts.h} label="Hours" compact={compact} />
        <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
        <DigitPair value={parts.m} label="Min" compact={compact} />
        <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
        <DigitPair value={parts.s} label="Sec" compact={compact} />
      </div>
    </div>
  );
}
