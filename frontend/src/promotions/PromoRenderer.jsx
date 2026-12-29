import { useNavigate } from 'react-router-dom';
import { ArrowRight, Crown, FileText, Hourglass, Sparkles, X } from 'lucide-react';
import PromoCountdownClock from './PromoCountdownClock';
import PromoGiftArtwork from './PromoGiftArtwork';
import PromotionDiscountCode from './PromotionDiscountCode';
import { promotionDiscountLabel } from './promoPresets';
import './dashboardPromoBanner.css';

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
    <div className="promo-headline min-w-0 space-y-1.5">
      {promo.eyebrow && (
        <p className="promo-eyebrow text-[11px] sm:text-xs font-extrabold uppercase tracking-wider leading-tight">
          <span style={{ color: promo.eyebrowColor || '#22d3ee' }}>{firstWord}</span>
          {restWords ? <span className="text-white"> {restWords}</span> : null}
        </p>
      )}
      <h3 className={`promo-title font-black text-white leading-tight ${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-[26px]'}`}>
        {promo.headlinePrefix ? <span>{promo.headlinePrefix} </span> : null}
        {promo.headlineHighlight ? (
          <span
            className={`promo-highlight font-black ${compact ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-[32px]'}`}
            style={{ color: promo.highlightColor || '#d946ef' }}
          >
            {promo.headlineHighlight}{' '}
          </span>
        ) : null}
        {promo.headlineSuffix ? <span className="promo-suffix text-sm sm:text-base font-bold text-white/95">{promo.headlineSuffix}</span> : null}
      </h3>
      {promo.description && (
        <p className="promo-description text-xs sm:text-[13px] text-white/85 leading-relaxed max-w-xl">
          {promo.description}
        </p>
      )}
      <PromotionDiscountCode discount={promo.discount} />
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
export function DashboardPromoBanner({ promo, isPreview = false }) {
  const openTarget = usePromoNavigation();
  const gradientStyle = {
    background: `linear-gradient(100deg, ${promo.bgFrom || '#04234d'} 0%, ${promo.bgVia || '#063d6e'} 55%, ${promo.bgTo || '#0b6880'} 100%)`,
  };

  if (promo.imageMode === 'full-banner-image' && promo.imageUrl) {
    return (
      <div
        className="dashboard-promo-banner dashboard-promo-poster relative isolate overflow-hidden rounded-2xl shadow-sm cursor-pointer group"
        style={gradientStyle}
        onClick={() => !isPreview && openTarget(promo.ctaUrl)}
      >
        <img
          src={promo.imageUrl}
          alt={promo.imageAlt || promo.name || 'Promotional banner'}
          className="w-full max-h-56 object-cover block"
        />
        {(promo.showCountdown || promo.ctaLabel || promo.discount?.code) && (
          <div className="dashboard-promo-poster-footer bg-black/55 backdrop-blur-xs px-3.5 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="dashboard-promo-poster-copy">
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
            <div className="dashboard-promo-poster-actions flex flex-wrap items-center gap-4">
              <PromotionDiscountCode discount={promo.discount} />
              {promo.showCountdown && (
                <PromoCountdownClock
                  compact
                  inlineOnMobile
                  showLabelDividers={false}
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
      </div>
    );
  }

  const artwork = renderBannerArtwork(promo);

  return (
    <div
      style={gradientStyle}
      onClick={() => !isPreview && promo.ctaUrl && openTarget(promo.ctaUrl)}
      className={`dashboard-promo-banner dashboard-promo-offer @container relative isolate overflow-hidden rounded-2xl px-4 py-4 sm:px-6 sm:py-5 text-white shadow-sm ${
        promo.ctaUrl && !isPreview ? 'cursor-pointer' : ''
      }`}
    >
      {/* Concentric translucent arches matching screenshot top-left decoration */}
      <div className="pointer-events-none absolute -top-16 -left-10 w-52 h-52 rounded-full border-[18px] border-white/[0.06]" />
      <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full border-[18px] border-white/[0.04]" />

      <div className="dashboard-promo-layout relative z-1 flex flex-col gap-4 sm:gap-6 @min-[44rem]:flex-row @min-[44rem]:items-center @min-[44rem]:justify-between">
        <div className="dashboard-promo-copy flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          {artwork && <div className="dashboard-promo-artwork shrink-0">{artwork}</div>}
          <div className="dashboard-promo-info space-y-3 min-w-0">
            <PromoEyebrowHeadline promo={promo} />
            {Boolean(promo.features?.length) && <div className="dashboard-promo-features"><PromoFeaturePills features={promo.features} /></div>}
          </div>
        </div>

        {promo.showCountdown && (
          <div className="dashboard-promo-timer self-center @min-[44rem]:shrink-0">
            <PromoCountdownClock
              inlineOnMobile
              showLabelDividers={false}
              label={promo.countdownLabel}
              countdownEndsAt={promo.countdownEndsAt}
              rollingHours={promo.rollingHours}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Compact dark promotional card inside the Student Dashboard right sidebar rail.
 */
export function RightRailPromoCard({ promo, onDismiss, isPreview = false }) {
  const openTarget = usePromoNavigation();
  const savings = promotionDiscountLabel(promo.discount);
  const headline = [promo.headlinePrefix, promo.headlineHighlight, promo.headlineSuffix].filter(Boolean).join(' ');
  const gradientStyle = {
    background: `linear-gradient(135deg, ${promo.bgFrom || '#090d16'} 0%, ${promo.bgVia || '#111827'} 55%, ${promo.bgTo || '#1f2937'} 100%)`,
  };

  return (
    <div
      style={gradientStyle}
      onClick={() => !isPreview && promo.ctaUrl && openTarget(promo.ctaUrl)}
      className={`dashboard-promo-rail relative overflow-hidden rounded-2xl p-5 text-white shadow-sm border border-white/10 ${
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
        {savings && !headline.toLowerCase().includes(savings.toLowerCase()) && <p className="text-xs font-semibold text-white/90">{savings}</p>}
        <PromotionDiscountCode discount={promo.discount} />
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
 * Centered promotional popup modal for the website and ApexPanel live preview.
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
            {(promo.ctaLabel || promo.showCountdown || promo.discount?.code) && (
              <div className="p-5 flex flex-col sm:flex-row items-center justify-between gap-4 bg-black/30">
                <PromotionDiscountCode discount={promo.discount} />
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
