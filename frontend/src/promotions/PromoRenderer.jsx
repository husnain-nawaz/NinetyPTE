import { useNavigate } from 'react-router-dom';
import { ArrowRight, Crown, FileText, Hourglass, Sparkles, X } from 'lucide-react';
import PromoCountdownClock from './PromoCountdownClock';
import PromoGiftArtwork from './PromoGiftArtwork';

const FEATURE_ICONS = [Crown, Sparkles, Hourglass, FileText];

function usePromoNavigation(onAfterNavigate) {
  const navigate = useNavigate();
  return (ctaUrl) => {
    const url = String(ctaUrl || '').trim();
    if (!url) return;
    onAfterNavigate?.();
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(url);
  };
}

function PromoEyebrowHeadline({ promo, compact = false }) {
  const parts = String(promo.eyebrow || '').trim().split(/\s+/);
  const firstWord = parts[0] || '';
  const restWords = parts.slice(1).join(' ');

  return (
    <div className="space-y-1.5 min-w-0">
      {promo.eyebrow && (
        <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider leading-tight">
          <span style={{ color: promo.eyebrowColor || '#22d3ee' }}>{firstWord}</span>
          {restWords ? <span className="text-white"> {restWords}</span> : null}
        </p>
      )}
      <h3 className={`font-black text-white leading-tight ${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-[26px]'}`}>
        {promo.headlinePrefix ? <span>{promo.headlinePrefix} </span> : null}
        {promo.headlineHighlight ? (
          <span
            className={compact ? 'text-2xl sm:text-3xl font-black' : 'text-2xl sm:text-[32px] font-black'}
            style={{ color: promo.highlightColor || '#d946ef' }}
          >
            {promo.headlineHighlight}{' '}
          </span>
        ) : null}
        {promo.headlineSuffix ? <span className="text-sm sm:text-base font-bold text-white/95">{promo.headlineSuffix}</span> : null}
      </h3>
      {promo.description && (
        <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed max-w-xl">
          {promo.description}
        </p>
      )}
    </div>
  );
}

function PromoFeaturePills({ features = [] }) {
  if (!features.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 sm:gap-2">
      {features.map((label, index) => {
        const Icon = FEATURE_ICONS[index % FEATURE_ICONS.length];
        return (
          <span
            key={`${label}-${index}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-xs"
          >
            <Icon className="w-3 h-3 text-white/80 shrink-0" />
            <span>{label}</span>
          </span>
        );
      })}
    </div>
  );
}

function renderBannerArtwork(promo) {
  if (promo.imageMode === 'none') return null;
  if (promo.imageMode === 'gift-art' || !promo.imageUrl) {
    if (promo.imageMode !== 'gift-art') return null;
    return <PromoGiftArtwork accentColor={promo.highlightColor} className="w-24 h-24 sm:w-28 sm:h-28 shrink-0" />;
  }
  return (
    <img
      src={promo.imageUrl}
      alt={promo.imageAlt || promo.name || 'Promotional visual'}
      className="h-20 w-24 sm:h-24 sm:w-28 rounded-xl object-contain bg-white/10 border border-white/15 p-1 shrink-0"
    />
  );
}

/**
 * Wide hero dashboard offer card matching the Limited Time 20% Off banner screenshot.
 */
export function DashboardPromoBanner({ promo, onDismiss, isPreview = false }) {
  const openTarget = usePromoNavigation();
  const gradientStyle = {
    background: `linear-gradient(100deg, ${promo.bgFrom || '#04234d'} 0%, ${promo.bgVia || '#063d6e'} 55%, ${promo.bgTo || '#0b6880'} 100%)`,
  };

  if (promo.imageMode === 'full-banner-image' && promo.imageUrl) {
    return (
      <div
        className="relative overflow-hidden rounded-2xl shadow-sm border border-white/15 cursor-pointer group"
        style={gradientStyle}
        onClick={() => !isPreview && openTarget(promo.ctaUrl)}
      >
        <img
          src={promo.imageUrl}
          alt={promo.imageAlt || promo.name || 'Promotional banner'}
          className="w-full max-h-56 object-cover block"
        />
        {(promo.showCountdown || promo.ctaLabel) && (
          <div className="bg-black/55 backdrop-blur-xs px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-white">
            <div>
              {promo.eyebrow && (
                <p className="text-[11px] font-extrabold uppercase" style={{ color: promo.eyebrowColor }}>
                  {promo.eyebrow}
                </p>
              )}
              {(promo.headlinePrefix || promo.headlineHighlight || promo.headlineSuffix) && (
                <p className="text-sm font-black">
                  {promo.headlinePrefix} <span style={{ color: promo.highlightColor }}>{promo.headlineHighlight}</span> {promo.headlineSuffix}
                </p>
              )}
            </div>
            <div className="flex items-center gap-4">
              {promo.showCountdown && (
                <PromoCountdownClock
                  compact
                  label={promo.countdownLabel}
                  countdownEndsAt={promo.countdownEndsAt}
                  rollingHours={promo.rollingHours}
                />
              )}
              {promo.ctaLabel && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isPreview) openTarget(promo.ctaUrl);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white shadow cursor-pointer"
                  style={{ backgroundColor: promo.ctaBgColor || promo.highlightColor || '#d946ef' }}
                >
                  {promo.ctaLabel}
                </button>
              )}
            </div>
          </div>
        )}
        {promo.dismissible && onDismiss && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            aria-label="Close promotion banner"
            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      style={gradientStyle}
      onClick={() => !isPreview && promo.ctaUrl && openTarget(promo.ctaUrl)}
      className={`relative overflow-hidden rounded-2xl px-4 py-4 sm:px-6 sm:py-5 text-white shadow-sm border border-white/10 ${
        promo.ctaUrl && !isPreview ? 'cursor-pointer' : ''
      }`}
    >
      {/* Concentric translucent arches matching screenshot top-left decoration */}
      <div className="pointer-events-none absolute -top-16 -left-10 w-52 h-52 rounded-full border-[18px] border-white/[0.06]" />
      <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full border-[18px] border-white/[0.04]" />

      {promo.dismissible && onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Close promotion banner"
          className="absolute top-2.5 right-2.5 z-10 w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 text-white/85 flex items-center justify-center transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="relative z-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          {renderBannerArtwork(promo)}
          <div className="space-y-3 min-w-0">
            <PromoEyebrowHeadline promo={promo} />
            <PromoFeaturePills features={promo.features} />
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 lg:pr-4">
          {promo.showCountdown && (
            <PromoCountdownClock
              label={promo.countdownLabel}
              countdownEndsAt={promo.countdownEndsAt}
              rollingHours={promo.rollingHours}
            />
          )}
          {promo.ctaLabel && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isPreview) openTarget(promo.ctaUrl);
              }}
              style={promo.ctaBgColor ? { backgroundColor: promo.ctaBgColor, borderColor: 'transparent' } : undefined}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-xs transition cursor-pointer shrink-0"
            >
              <span>{promo.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Compact dark promotional card inside the Student Dashboard right sidebar rail.
 */
export function RightRailPromoCard({ promo, onDismiss, isPreview = false }) {
  const openTarget = usePromoNavigation();
  const gradientStyle = {
    background: `linear-gradient(135deg, ${promo.bgFrom || '#090d16'} 0%, ${promo.bgVia || '#111827'} 55%, ${promo.bgTo || '#1f2937'} 100%)`,
  };

  return (
    <div
      style={gradientStyle}
      onClick={() => !isPreview && promo.ctaUrl && openTarget(promo.ctaUrl)}
      className={`relative overflow-hidden rounded-2xl p-5 text-white shadow-sm border border-white/10 ${
        promo.ctaUrl && !isPreview ? 'cursor-pointer' : ''
      }`}
    >
      {promo.dismissible && onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Dismiss card"
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {promo.imageUrl && promo.imageMode !== 'none' && (
        <img
          src={promo.imageUrl}
          alt={promo.imageAlt || promo.name || 'Promo graphic'}
          className="w-full max-h-32 object-cover rounded-xl mb-3 border border-white/10"
        />
      )}

      <div className="text-center space-y-2">
        {promo.eyebrow && (
          <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: promo.eyebrowColor || '#38bdf8' }}>
            {promo.eyebrow}
          </p>
        )}
        <h3 className="text-lg font-black leading-snug">
          {promo.headlinePrefix} <span style={{ color: promo.highlightColor || '#ffffff' }}>{promo.headlineHighlight}</span> {promo.headlineSuffix}
        </h3>
        {promo.description && <p className="text-xs text-white/80">{promo.description}</p>}
        {promo.ctaLabel && (
          <div className="pt-1">
            <span
              className="inline-flex items-center gap-1 rounded-full bg-rose-600 hover:bg-rose-500 px-4 py-1.5 text-xs font-extrabold text-white shadow"
              style={promo.ctaBgColor ? { backgroundColor: promo.ctaBgColor } : undefined}
            >
              {promo.ctaLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Centered Promotional Popup Modal usable anywhere on the website AND in Super Admin live preview.
 */
export function PopupPromoModal({ promo, onClose, isPreview = false }) {
  const openTarget = usePromoNavigation(onClose);
  const gradientStyle = {
    background: `linear-gradient(135deg, ${promo.bgFrom || '#04234d'} 0%, ${promo.bgVia || '#063d6e'} 55%, ${promo.bgTo || '#0b6880'} 100%)`,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onClick={() => (promo.dismissible || isPreview) && onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={promo.name || 'Special Promotion'}
        style={gradientStyle}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-white/20 text-white shadow-2xl"
      >
        {(promo.dismissible || isPreview) && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close promotional popup"
            className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {promo.imageMode === 'full-banner-image' && promo.imageUrl ? (
          <div>
            <img
              src={promo.imageUrl}
              alt={promo.imageAlt || promo.name || 'Promotional poster'}
              onClick={() => !isPreview && promo.ctaUrl && openTarget(promo.ctaUrl)}
              className={`w-full max-h-[65vh] object-contain bg-black/20 ${promo.ctaUrl && !isPreview ? 'cursor-pointer' : ''}`}
            />
            {(promo.ctaLabel || promo.showCountdown) && (
              <div className="p-5 flex flex-col sm:flex-row items-center justify-between gap-4 bg-black/30">
                {promo.showCountdown && (
                  <PromoCountdownClock
                    compact
                    label={promo.countdownLabel}
                    countdownEndsAt={promo.countdownEndsAt}
                    rollingHours={promo.rollingHours}
                  />
                )}
                {promo.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => (isPreview ? onClose?.() : openTarget(promo.ctaUrl))}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-black text-white shadow-lg cursor-pointer"
                    style={{ backgroundColor: promo.ctaBgColor || promo.highlightColor || '#d946ef' }}
                  >
                    <span>{promo.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            {promo.imageMode === 'top-cover' && promo.imageUrl && (
              <div className="w-full max-h-56 overflow-hidden border-b border-white/15 bg-black/20">
                <img
                  src={promo.imageUrl}
                  alt={promo.imageAlt || promo.name || 'Promotion cover'}
                  className="w-full h-52 object-cover"
                />
              </div>
            )}

            <div className="p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                {promo.imageMode !== 'top-cover' && renderBannerArtwork(promo)}
                <PromoEyebrowHeadline promo={promo} compact />
              </div>

              <PromoFeaturePills features={promo.features} />

              {promo.showCountdown && (
                <div className="rounded-2xl border border-white/15 bg-black/20 p-4 flex justify-center">
                  <PromoCountdownClock
                    label={promo.countdownLabel}
                    countdownEndsAt={promo.countdownEndsAt}
                    rollingHours={promo.rollingHours}
                  />
                </div>
              )}

              {promo.ctaLabel && (
                <button
                  type="button"
                  onClick={() => (isPreview ? onClose?.() : openTarget(promo.ctaUrl))}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-black text-white shadow-lg transition hover:brightness-110 cursor-pointer"
                  style={{ backgroundColor: promo.ctaBgColor || promo.highlightColor || '#d946ef' }}
                >
                  <span>{promo.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Corner Floating Promo Toast Card.
 */
export function FloatingPromoCard({ promo, onDismiss, isPreview = false }) {
  const openTarget = usePromoNavigation(onDismiss);
  const gradientStyle = {
    background: `linear-gradient(135deg, ${promo.bgFrom || '#04234d'} 0%, ${promo.bgVia || '#063d6e'} 55%, ${promo.bgTo || '#0b6880'} 100%)`,
  };

  return (
    <div
      style={gradientStyle}
      className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-40 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/20 p-4 text-white shadow-2xl space-y-3"
    >
      {promo.dismissible && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close floating promotion"
          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="flex items-center gap-3 pr-6">
        {promo.imageMode === 'gift-art' ? (
          <PromoGiftArtwork accentColor={promo.highlightColor} className="w-16 h-16 shrink-0" />
        ) : promo.imageUrl && promo.imageMode !== 'none' ? (
          <img
            src={promo.imageUrl}
            alt={promo.imageAlt || promo.name || 'Promo image'}
            className="w-16 h-16 rounded-xl object-cover border border-white/20 shrink-0"
          />
        ) : null}
        <PromoEyebrowHeadline promo={promo} compact />
      </div>

      {promo.showCountdown && (
        <div className="rounded-xl bg-black/20 p-2.5 flex justify-center">
          <PromoCountdownClock
            compact
            label={promo.countdownLabel}
            countdownEndsAt={promo.countdownEndsAt}
            rollingHours={promo.rollingHours}
          />
        </div>
      )}

      {promo.ctaLabel && (
        <button
          type="button"
          onClick={() => !isPreview && openTarget(promo.ctaUrl)}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          style={{ backgroundColor: promo.ctaBgColor || promo.highlightColor || '#d946ef' }}
        >
          <span>{promo.ctaLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
