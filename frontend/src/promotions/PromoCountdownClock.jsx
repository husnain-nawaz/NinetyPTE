import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { computeRemainingParts } from './promoPresets';

const pad2 = (value) => String(Math.max(0, Math.min(99, value))).padStart(2, '0');

function DigitPair({ value, label, compact = false }) {
  const digits = pad2(value).split('');
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-1">
        {digits.map((digit, index) => (
          <span
            key={index}
            className={`relative inline-flex items-center justify-center rounded-md border border-white/15 bg-white/15 font-black text-white shadow-inner backdrop-blur-xs tabular-nums ${
              compact ? 'h-8 w-6 text-base' : 'h-9 w-6 text-lg min-[380px]:w-7 sm:h-11 sm:w-8 sm:text-xl'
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
  showLabelDividers = true,
  inlineOnMobile = false,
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
    <>
      {inlineOnMobile && (
        <div className="dashboard-promo-inline-clock hidden items-baseline gap-1.5 text-[10px] leading-tight text-white/95">
          <span className="min-w-0 truncate font-semibold">{label || 'OFFER ENDS IN'}</span>
          <span className="shrink-0 font-counter text-xs font-bold whitespace-nowrap tabular-nums">
            {pad2(parts.d)}d {pad2(parts.h)}h {pad2(parts.m)}m {pad2(parts.s)}s
          </span>
        </div>
      )}
      <div className={`flex flex-col items-center shrink-0 ${inlineOnMobile ? 'dashboard-promo-flip-clock' : ''}`}>
        <div className="mb-2 flex w-full items-center justify-center gap-2">
          {showLabelDividers && <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-white/35" />}
          <span className="text-center text-[10px] font-bold tracking-wider text-white/95 uppercase sm:text-[11px]">
            {label || 'OFFER ENDS IN'}
          </span>
          {showLabelDividers && <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-white/35" />}
        </div>

        <div className="flex items-start gap-1 font-counter min-[380px]:gap-1.5 sm:gap-2">
          <DigitPair value={parts.d} label="Day" compact={compact} />
          <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
          <DigitPair value={parts.h} label="Hours" compact={compact} />
          <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
          <DigitPair value={parts.m} label="Min" compact={compact} />
          <span className={`font-black text-white/75 ${compact ? 'pt-1 text-base' : 'pt-1.5 text-xl'}`}>:</span>
          <DigitPair value={parts.s} label="Sec" compact={compact} />
        </div>
      </div>
    </>
  );
}

/**
 * ApexPanel countdown badge showing the time remaining before a promotion ends.
 */
export function PromoRemainingClockBadge({ promo, darkMode = false }) {
  const [mountedAt] = useState(() => Date.now());
  const endRef = promo?.countdownEndsAt || promo?.endsAt || '';
  const rollingHours = Number(promo?.rollingHours) || 0;
  const [parts, setParts] = useState(() =>
    computeRemainingParts(endRef, rollingHours, mountedAt)
  );

  useEffect(() => {
    const update = () => {
      setParts(computeRemainingParts(endRef, rollingHours, mountedAt));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [endRef, rollingHours, mountedAt]);

  if (!promo?.showCountdown && !endRef) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
          darkMode ? 'border-zinc-700 text-zinc-400' : 'border-slate-200 text-slate-500'
        }`}
      >
        <Clock className="w-3 h-3" />
        <span>No expiry timer</span>
      </span>
    );
  }

  if (parts.expired) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-500 tabular-nums">
        <Clock className="w-3 h-3" />
        <span>Timer Ended (00d : 00h : 00m : 00s)</span>
      </span>
    );
  }

  if (!parts.hasFixedEnd && rollingHours > 0) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold tabular-nums ${
          darkMode
            ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
            : 'border-cyan-200 bg-cyan-50 text-cyan-700'
        }`}
      >
        <Clock className="w-3 h-3" />
        <span>Rolling {rollingHours}h ({pad2(parts.h)}:{pad2(parts.m)}:{pad2(parts.s)})</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
        darkMode
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
      }`}
    >
      <Clock className="w-3 h-3" />
      <span>
        Ends in: {pad2(parts.d)}d : {pad2(parts.h)}h : {pad2(parts.m)}m : {pad2(parts.s)}s
      </span>
    </span>
  );
}
