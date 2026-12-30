import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { checkoutAmounts, CHECKOUT_PRICES_PKR } from '../../../backend/shared/subscriptionCheckout';
import { Shimmer } from '../../../frontend/src/components/common/LoadingSkeleton.jsx';
import PricingPromotionNotice from '../../../frontend/src/promotions/PricingPromotionNotice.jsx';
import usePricingPromotion from '../../../frontend/src/promotions/usePricingPromotion.js';
import useSubscriptionOffer from './useSubscriptionOffer.js';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  HelpCircle,
  MessageSquarePlus,
  Minus,
  Phone,
  Plus,
  PlusCircle,
  Sparkles,
  Star,
  Target,
  Ticket,
  X,
} from 'lucide-react';
import PTEDashboardHeader from '../PTEDashboardHeader';
import PTEDashboardTealFooter from '../PTEDashboardTealFooter';
import { usePortal } from '../portalContext';
import TawkSupportLink from '../contact/TawkSupportLink';
import { ProfilePaymentHistorySection } from '../profile/ProfileSections';
import QuerySupportModal from './QuerySupportModal';
import InstituteSalesModal from './InstituteSalesModal';
import { subscriptionRequest } from './subscriptionApi';
import {
  BUY_SUBSCRIPTION_FAQS,
  MOCK_TEST_PACKS,
  PREMIUM_FEATURES_LEFT,
  PREMIUM_FEATURES_RIGHT,
  SUBSCRIPTION_PLANS,
} from './buySubscriptionData';

const PLAN_THEME_STYLES = {
  teal: {
    card: 'border-[#96e3dc] bg-gradient-to-b from-white via-[#f7fdfd] to-[#ebf9f8]',
    pill: 'bg-[#38c6bd] text-white',
    check: 'text-[#38c6bd]',
    button: 'bg-[#38c6bd] hover:bg-[#2bb4ab] text-white',
  },
  indigo: {
    card: 'border-[#c5bff6] bg-gradient-to-b from-white via-[#f9f8fe] to-[#efecfd]',
    pill: 'bg-[#6e63e8] text-white',
    check: 'text-[#6e63e8]',
    button: 'bg-[#6e63e8] hover:bg-[#5b50d6] text-white',
  },
  navy: {
    card: 'border-2 border-[#0b4a7b] bg-white shadow-xl',
    pill: 'bg-[#edf5fb] text-[#0b4a7b]',
    check: 'text-[#4f86b8]',
    button: 'bg-[#0b4a7b] hover:bg-[#08385f] text-white',
  },
  magenta: {
    card: 'border-[#f1b6ea] bg-gradient-to-b from-white via-[#fef7fd] to-[#fbeafd]',
    pill: 'bg-[#e458d6] text-white',
    check: 'text-[#e458d6]',
    button: 'bg-[#e458d6] hover:bg-[#ce42c0] text-white',
  },
};

const FEATURE_ICON_MAP = {
  sparkles: { Icon: Sparkles, cls: 'bg-[#e9f8fb] text-[#00a8bd]' },
  score: { Icon: FileCheck2, cls: 'bg-[#fdeef2] text-[#e14d67]' },
  award: { Icon: Award, cls: 'bg-[#f1edfe] text-[#7c5dfa]' },
  checklist: { Icon: ClipboardCheck, cls: 'bg-[#ebf9ef] text-[#2da44e]' },
  plus: { Icon: PlusCircle, cls: 'bg-[#fdeef8] text-[#d946a8]' },
  file: { Icon: FileText, cls: 'bg-[#e9f8f6] text-[#17a89a]' },
  doc: { Icon: FileText, cls: 'bg-[#edf4fb] text-[#0b4a7b]' },
  target: { Icon: Target, cls: 'bg-[#fef3ea] text-[#e07a2f]' },
};

function PlanOptionCard({ plan, discount, pricePending, onSelect }) {
  const theme = PLAN_THEME_STYLES[plan.theme] || PLAN_THEME_STYLES.teal;
  const { amount, subtotal, amountSaved } = checkoutAmounts(CHECKOUT_PRICES_PKR[plan.id], discount?.discountType, discount?.discountValue);
  const [whole, cents] = amount.split('.');

  return (
    <div className="relative pt-4 flex flex-col">
      {plan.popular && (
        <div className="mx-auto -mb-2.5 z-10 w-4/5 rounded-t-xl bg-[#f25c54] py-1.5 px-4 text-center text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 shadow-xs">
          <Star className="w-3.5 h-3.5 fill-white" />
          <span>{plan.popularLabel}</span>
        </div>
      )}

      <div
        className={`flex-1 rounded-2xl border px-5 flex flex-col justify-between transition-all ${theme.card} ${
          plan.popular ? 'pt-7 pb-6' : 'py-5 shadow-xs'
        }`}
      >
        <div>
          <div className="flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-bold ${theme.pill}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" />
              <span>{plan.badge}</span>
            </span>
          </div>

          <div className="mt-4">
            {pricePending ? (
              <div aria-hidden="true" className="grid justify-items-center gap-0.5">
                <div className="flex h-4 items-center"><Shimmer className="h-3 w-20" /></div>
                <div className="flex h-9 items-center"><Shimmer className="h-6 w-28" /></div>
                <div className="flex h-4 items-center"><Shimmer className="h-3 w-32" /></div>
              </div>
            ) : <>
              {amount !== subtotal && <del className="block text-center text-xs font-medium text-slate-500"><span className="sr-only">Original price </span>PKR {subtotal}</del>}
              <div className={`${amount === subtotal ? '' : 'mt-0.5'} flex items-baseline justify-center gap-1 text-slate-700`}>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  PKR
                </span>
                <span className="text-3xl font-extrabold tracking-tight text-slate-800">
                  {whole}
                </span>
                <span className="text-xs font-bold text-slate-500">.{cents}</span>
              </div>
              {amount !== subtotal && (
                <p className="mt-0.5 text-center text-xs font-semibold text-emerald-800">Save PKR {amountSaved}{discount.discountType === 'percent' && ` (${Number(discount.discountValue)}% off)`}</p>
              )}
            </>}
          </div>

          <div
            className={`mt-5 space-y-2.5 text-xs text-slate-600 ${
              plan.popular ? 'rounded-xl bg-[#f4f8fc] p-4 border border-slate-100' : ''
            }`}
          >
            {plan.features.map((feat) => (
              <div key={feat} className="flex items-center gap-2.5">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${theme.check}`} />
                <span className="font-medium">{feat}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={() => onSelect(plan)}
            className={`w-full rounded-full py-2.5 px-4 text-xs sm:text-[13px] font-bold shadow-xs transition inline-flex items-center justify-center gap-2 cursor-pointer ${theme.button}`}
          >
            <span>{plan.ctaLabel}</span>
            {plan.popular && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function FeatureCallout({ item, align = 'left' }) {
  const { Icon, cls } = FEATURE_ICON_MAP[item.icon] || FEATURE_ICON_MAP.sparkles;
  const isLeft = align === 'left';

  return (
    <div
      className={`flex items-start gap-3 ${
        isLeft ? 'lg:flex-row-reverse lg:text-right' : 'text-left'
      }`}
    >
      <div className="hidden lg:flex items-center pt-3 shrink-0 text-slate-300">
        {isLeft ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
      </div>

      <div className={`space-y-1 flex-1 ${isLeft ? 'lg:items-end lg:flex lg:flex-col' : ''}`}>
        <span className={`w-9 h-9 rounded-full flex items-center justify-center shadow-2xs ${cls}`}>
          <Icon className="w-4 h-4" />
        </span>
        <h3 className="text-xs sm:text-[13px] font-bold text-slate-700 pt-1">{item.title}</h3>
        <p className="text-[11px] leading-relaxed text-slate-400 max-w-[240px]">{item.desc}</p>
      </div>
    </div>
  );
}

function ActionDialog({ title, subtitle, children, onClose }) {
  return (
    <div
      data-page-scroll-lock="always"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[#0c4a7e]">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * In-portal Buy Subscription workspace (/v1/buy-subscription & /v1/core/buy-subscription),
 * showing student subscription plans, mock packs, discount eligibility,
 * premium feature showcase, payment history, and FAQ layout.
 */
export default function PortalBuySubscriptionPage({ syncCoreMode = false }) {
  const { portalMode, setPortalMode } = usePortal();
  const [searchParams] = useSearchParams();
  const requestedPromotion = searchParams.get('promotion');
  const requestedOffer = searchParams.get('offer');
  const { promotion, pending: checkingPromotion, error: promotionError } = usePricingPromotion(requestedOffer ? null : requestedPromotion);
  const [usePromotion, setUsePromotion] = useState(true);
  const { offer, pending: checkingOffer, error: offerError, retry: retryOffer } = useSubscriptionOffer(requestedOffer, requestedOffer ? requestedPromotion : null);
  const [appliedOfferId, setAppliedOfferId] = useState();
  const [hiddenOfferId, setHiddenOfferId] = useState(null);
  const useOffer = appliedOfferId === undefined ? Boolean(requestedOffer || !requestedPromotion) : appliedOfferId !== null;
  const offerApplied = offer && useOffer && (appliedOfferId === undefined || appliedOfferId === offer.offerId);
  const contactPath = portalMode === 'core' ? '/v1/core/contact' : '/v1/contact';
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') === 'mock-tests' ? 'mock-tests' : 'subscription');
  const [selectedPlan, setSelectedPlan] = useState(() =>
    (searchParams.get('tab') === 'mock-tests' ? MOCK_TEST_PACKS : SUBSCRIPTION_PLANS)
      .find(({ id }) => id === searchParams.get('plan')) ?? null);
  const [discountModalOpen, setDiscountModalOpen] = useState(() => searchParams.get('discount') === '1');
  const [discountCode, setDiscountCode] = useState('');
  const [discount, setDiscount] = useState(null);
  const [discountError, setDiscountError] = useState('');
  const [checkingDiscount, setCheckingDiscount] = useState(false);
  const [salesModalOpen, setSalesModalOpen] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(null);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [checkoutError, setCheckoutError] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState(null);
  const [queryModalOpen, setQueryModalOpen] = useState(false);

  const hasShownQueryModalRef = useRef(false);
  const scrollBurstCountRef = useRef(0);
  const lastScrollTimeRef = useRef(0);

  useEffect(() => {
    if (syncCoreMode) {
      setPortalMode('core');
    }
  }, [setPortalMode, syncCoreMode]);

  useEffect(() => {
    if (requestedOffer) return;
    const handleScroll = () => {
      if (
        hasShownQueryModalRef.current ||
        selectedPlan ||
        discountModalOpen ||
        salesModalOpen ||
        document.querySelector('dialog[data-page-scroll-lock][open]')
      ) {
        return;
      }

      if (window.scrollY < 140) return;

      const now = Date.now();
      if (now - lastScrollTimeRef.current >= 250) {
        lastScrollTimeRef.current = now;
        scrollBurstCountRef.current += 1;
      }

      if (scrollBurstCountRef.current >= 3 || (scrollBurstCountRef.current >= 2 && window.scrollY >= 360)) {
        hasShownQueryModalRef.current = true;
        setQueryModalOpen(true);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [salesModalOpen, selectedPlan, discountModalOpen, requestedOffer]);

  const plans = activeTab === 'mock-tests' ? MOCK_TEST_PACKS : SUBSCRIPTION_PLANS;

  function planDiscount(planId) {
    if (offerApplied && offer.planCodes.includes(planId)) return offer;
    return discount ?? (usePromotion && promotion ? { ...promotion.discount, promotionId: promotion.id } : null);
  }

  const selectedOffer = selectedPlan && offerApplied && offer.planCodes.includes(selectedPlan.id) ? offer : null;
  const orderDiscount = selectedPlan ? planDiscount(selectedPlan.id) : null;
  const amounts = selectedPlan && checkoutAmounts(CHECKOUT_PRICES_PKR[selectedPlan.id], orderDiscount?.discountType, orderDiscount?.discountValue);
  const shouldCheckOffer = useOffer && selectedPlan?.id.startsWith('plan_') && !discount;
  const awaitingPromotion = (shouldCheckOffer && checkingOffer) || (usePromotion && !selectedOffer && !discount && checkingPromotion);
  const unavailablePromotion = (shouldCheckOffer && offerError) || (usePromotion && !selectedOffer && !discount && promotionError);
  const displayedDiscount = checkoutOrder ? checkoutOrder.discount : orderDiscount;
  const recommendedPlan = SUBSCRIPTION_PLANS.find(({ id }) => id === offer?.recommendedPlanCode);
  const showingOfferBanner = activeTab === 'subscription' && (checkingOffer || (offer && hiddenOfferId !== offer.offerId));
  const pricePending = activeTab === 'subscription' && useOffer && checkingOffer && !discount;

  function clearCheckoutDiscounts() {
    setDiscount(null);
    setAppliedOfferId(null);
    setCheckoutKey(null);
    setCheckoutError('');
  }

  function toggleOffer() {
    setAppliedOfferId(offerApplied ? null : offer.offerId);
    setDiscount(null);
    setCheckoutKey(null);
    setCheckoutError('');
  }

  function hideOffer() {
    setHiddenOfferId(offer.offerId);
    subscriptionRequest(`/api/promo/coupons/offers/${offer.offerId}/dismiss`, {}).catch(() => {});
  }

  function openDiscount() {
    setDiscountCode(discount?.code ?? '');
    setDiscountError('');
    setDiscountModalOpen(true);
  }

  async function applyDiscount(event) {
    event.preventDefault();
    if (checkingDiscount) return;
    setCheckingDiscount(true);
    setDiscountError('');
    try {
      const checked = await subscriptionRequest('/api/promo/coupons/validate', { code: discountCode.trim() });
      setDiscount(checked);
      setAppliedOfferId(null);
      setCheckoutKey(null);
      setCheckoutError('');
      setDiscountModalOpen(false);
    } catch (error) {
      setDiscountError(error.message);
    } finally {
      setCheckingDiscount(false);
    }
  }

  async function submitOrder() {
    if (creatingOrder || checkoutOrder || awaitingPromotion || unavailablePromotion) return;
    const selection = JSON.stringify([selectedPlan.id, orderDiscount?.code, selectedOffer?.offerId, orderDiscount?.promotionId, amounts.amount]);
    const key = checkoutKey?.selection === selection ? checkoutKey.key : crypto.randomUUID();
    setCheckoutKey({ selection, key });
    setCreatingOrder(true);
    setCheckoutError('');
    try {
      const order = await subscriptionRequest('/api/billing/orders', {
        planCode: selectedPlan.id, checkoutKey: key, discountCode: orderDiscount?.code, offerId: selectedOffer?.offerId,
        promotionId: orderDiscount?.promotionId, quotedAmount: amounts.amount,
      });
      setCheckoutOrder({ ...order, subtotal: amounts.subtotal, discount: orderDiscount });
    } catch (error) {
      setCheckoutError(error.message);
      if (selectedOffer && [403, 404, 409].includes(error.status)) retryOffer();
    } finally {
      setCreatingOrder(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fbfd] text-slate-800 flex flex-col font-sans">
      <PTEDashboardHeader />

      <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-12">
        {/* Top Support Pill Actions */}
        <div className="flex items-center justify-end gap-2.5">
          <TawkSupportLink
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0b4a7b] hover:bg-[#08385f] text-white px-4 py-1.5 text-xs font-semibold shadow-2xs transition"
          >
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Tawk support chat</span>
          </TawkSupportLink>
          <Link
            to={contactPath}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0b4a7b] hover:bg-[#08385f] text-white px-4 py-1.5 text-xs font-semibold shadow-2xs transition"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Contact Us</span>
          </Link>
        </div>

        {/* Hero Heading + Segmented Tabs + Pricing Cards */}
        <section className="space-y-6">
          <div className="relative text-center max-w-2xl mx-auto space-y-2.5">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-700">
              Your <span className="text-[#22b5b0]">PTE Success</span> Starts Here
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              Choose a plan tailored to your target score and timeline, featuring flexible durations,
              unlimited practice, and AI-powered feedback.
            </p>

            {/* Decorative Curved Guide Arrow */}
            <svg
              aria-hidden="true"
              className="hidden md:block w-16 h-16 text-[#7c5dfa] absolute -right-10 top-8 pointer-events-none"
              viewBox="0 0 80 80"
              fill="none"
            >
              <path
                d="M10 12 C 52 10, 62 38, 60 66"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <path
                d="M54 58 L60 68 L67 59"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="flex justify-center">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-2xs text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('subscription')}
                className={`rounded-full px-5 py-2 transition cursor-pointer ${
                  activeTab === 'subscription'
                    ? 'bg-[#0b4a7b] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0b4a7b]'
                }`}
              >
                Subscription
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mock-tests')}
                className={`rounded-full px-5 py-2 transition cursor-pointer ${
                  activeTab === 'mock-tests'
                    ? 'bg-[#0b4a7b] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0b4a7b]'
                }`}
              >
                Mock Tests
              </button>
              <Link
                to="/book-exam"
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-slate-600 hover:text-[#0b4a7b] transition"
              >
                <Ticket className="w-3.5 h-3.5 text-[#0b4a7b]" />
                <span>Book Exam</span>
                <span className="rounded-full bg-[#38c6bd] px-2 py-0.5 text-[10px] font-extrabold text-white">
                  Save Rs 7,100
                </span>
              </Link>
            </div>
          </div>

          {promotion && (
            <PricingPromotionNotice promotion={promotion}>
              {(!usePromotion || discount || offerApplied) && (
                <button type="button" className="min-h-9 text-xs font-semibold underline" onClick={() => {
                  clearCheckoutDiscounts();
                  setUsePromotion(true);
                }}>Use this promotion</button>
              )}
            </PricingPromotionNotice>
          )}
          {showingOfferBanner && (
            <section aria-label={checkingOffer ? 'Loading subscription offer' : offer.name} role={checkingOffer ? 'status' : undefined}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              {checkingOffer ? <>
                <div className="min-w-0">
                  <div className="flex min-h-5 items-center max-[360px]:min-h-10"><Shimmer className="h-3.5 w-64 max-w-full" /></div>
                  <div className="mt-0.5 flex h-4 items-center"><Shimmer className="h-3 w-32" /></div>
                </div>
                <div className="flex items-center gap-1 self-end sm:self-auto">
                  <Shimmer className="mx-3 h-3 w-16" />
                  <span className="grid size-11 place-items-center"><Shimmer className="size-4" /></span>
                </div>
              </> : <>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold max-[360px]:min-h-10">{offer.name} · {Number(offer.discountValue)}% off eligible plans</h2>
                  {recommendedPlan && <p className="mt-0.5 text-xs text-slate-600">Suggested plan {recommendedPlan.badge}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                  <button type="button" aria-pressed={Boolean(offerApplied)} onClick={toggleOffer} className="min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#0b4a7b] underline">
                    {offerApplied ? 'Remove offer' : 'Apply offer'}
                  </button>
                  <button type="button" aria-label="Hide this offer" title="Hide this offer" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100" onClick={hideOffer}>
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </>}
            </section>
          )}
          {requestedOffer && useOffer && offerError && <p className="text-xs text-slate-600">{offerError}</p>}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              activeTab === 'subscription' ? 'lg:grid-cols-4' : 'lg:grid-cols-3 max-w-4xl mx-auto'
            } gap-5 items-stretch pt-2`}
          >
            {plans.map((plan) => (
              <PlanOptionCard
                key={plan.id}
                plan={plan}
                discount={planDiscount(plan.id)}
                pricePending={pricePending}
                onSelect={(chosen) => {
                  setCheckoutKey(null);
                  setCheckoutOrder(null);
                  setCheckoutError('');
                  setSelectedPlan(chosen);
                }}
              />
            ))}
          </div>

          <div className="max-w-3xl mx-auto rounded-xl border border-dashed border-[#6ee7de] bg-[#effbfa] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#0c4a7e]">
              <Ticket className="w-4 h-4 text-[#0c4a7e]" />
              <span>{discount ? `${discount.code} is ready for checkout` : 'Have a discount code?'}</span>
            </div>

            <button
              type="button"
              onClick={openDiscount}
              className="rounded-full bg-[#0b4a7b] hover:bg-[#08385f] text-white px-5 py-1.5 text-xs font-bold transition cursor-pointer"
            >
              {discount ? 'Change code' : 'Enter code'}
            </button>
          </div>
        </section>

        {/* Bulk Purchase Business Banner */}
        <section className="max-w-4xl mx-auto rounded-2xl bg-gradient-to-r from-[#cfeff0] via-[#ddeefc] to-[#d9ebfd] px-6 sm:px-10 py-7 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-2xs relative overflow-hidden">
          <div className="space-y-4 relative z-10 text-center sm:text-left">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-700 leading-snug">
              Are You a Business Looking
              <br />
              to <span className="text-[#20b5b0]">Purchase in Bulk?</span>
            </h2>
            <button
              type="button"
              onClick={() => setSalesModalOpen(true)}
              className="rounded-full bg-[#0b4a7b] hover:bg-[#08385f] text-white px-6 py-2 text-xs font-bold transition cursor-pointer"
            >
              Contact Us
            </button>
          </div>

          <div className="relative z-10 flex items-center gap-4 bg-white/75 backdrop-blur-xs border border-white rounded-2xl px-5 py-4 shadow-sm">
            <span className="w-12 h-12 rounded-full bg-[#0b4a7b] text-white flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </span>
            <div className="text-left">
              <p className="text-xs font-extrabold text-[#0c4a7e]">Institute &amp; Trainer Packs</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Custom seat volumes &amp; voucher billing
              </p>
            </div>
          </div>
        </section>

        {/* Unlock Premium Features Hub */}
        <section className="py-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 space-y-6">
              {PREMIUM_FEATURES_LEFT.map((item) => (
                <FeatureCallout key={item.id} item={item} align="left" />
              ))}
            </div>

            <div className="lg:col-span-4 flex justify-center py-4">
              <div className="w-52 h-52 rounded-full bg-gradient-to-b from-[#d8f3f9] via-[#eaf8fc] to-white p-5 shadow-[0_0_50px_rgba(56,198,189,0.22)] flex items-center justify-center">
                <div className="w-full h-full rounded-full bg-white border border-cyan-100 flex flex-col items-center justify-center text-center shadow-inner px-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    UNLOCK
                  </span>
                  <span className="text-lg font-extrabold text-[#22b5b0] leading-tight mt-0.5">
                    PREMIUM
                  </span>
                  <span className="text-lg font-extrabold text-[#0b4a7b] leading-tight">
                    FEATURES
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-6">
              {PREMIUM_FEATURES_RIGHT.map((item) => (
                <FeatureCallout key={item.id} item={item} align="right" />
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-3xl"><ProfilePaymentHistorySection newOrderId={checkoutOrder?.transactionId} /></div>

        {/* Frequently Asked Questions */}
        <section className="max-w-3xl mx-auto space-y-5 pb-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-700">
              Frequently Asked Questions
            </h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Get clear answers about pricing, access, features, upgrades, and how each plan works.
            </p>
            <div className="w-16 h-0.5 bg-[#38c6bd] mx-auto rounded-full pt-0.5" />
          </div>

          <div className="space-y-3">
            {BUY_SUBSCRIPTION_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-3 text-xs sm:text-[13px] font-semibold text-slate-700 hover:bg-slate-50/70 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{faq.q}</span>
                    </span>
                    {isOpen ? (
                      <Minus className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 text-xs text-slate-500 leading-relaxed border-t border-slate-100 bg-slate-50/50">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PTEDashboardTealFooter />

      {selectedPlan && !discountModalOpen && (
        <ActionDialog
          title={`Confirm ${selectedPlan.badge}`}
          subtitle="Review your order before submitting."
          onClose={() => { if (!creatingOrder) setSelectedPlan(null); }}
        >
          <dl className="space-y-2 rounded-xl border border-slate-200/80 bg-[#f4f8fc] p-4 text-sm">
            <div className="flex justify-between gap-3"><dt>Original price</dt><dd>PKR {checkoutOrder?.subtotal ?? amounts.subtotal}</dd></div>
            {displayedDiscount && <div className="flex justify-between gap-3 text-emerald-800"><dt>{displayedDiscount.name || displayedDiscount.code}</dt><dd>− PKR {checkoutOrder?.amountSaved ?? amounts.amountSaved}</dd></div>}
            <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-extrabold text-[#0b4a7b]"><dt>Amount to pay</dt><dd>PKR {checkoutOrder?.amount ?? amounts.amount}</dd></div>
          </dl>
          {checkoutOrder ? (
            <p role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-700">
              Order #{checkoutOrder.transactionId} is saved. <Link className="underline" to={contactPath}>Contact support</Link> to complete payment.
              {selectedPlan.id.startsWith('mock-') && <> Your vouchers will appear in <Link to="/v1/profile/vouchers?type=mock" className="underline">My Vouchers</Link> after confirmation.</>}
            </p>
          ) : (
            <>
              <div className="flex gap-3 text-xs font-semibold text-[#0b4a7b]">
                <button type="button" disabled={creatingOrder} onClick={openDiscount}>{discount ? 'Change discount code' : 'Add a discount code'}</button>
                {orderDiscount && <button type="button" disabled={creatingOrder} onClick={() => { clearCheckoutDiscounts(); setUsePromotion(false); }}>Remove discount</button>}
              </div>
              {offerApplied && !selectedOffer && <p className="text-xs text-slate-600">This offer applies to eligible subscription plans.</p>}
              {awaitingPromotion && <p role="status" className="text-xs text-slate-600">Checking promotion eligibility…</p>}
              {unavailablePromotion && (
                <div className="space-y-1 text-xs">
                  <p role="alert" className="text-red-700">{unavailablePromotion}</p>
                  {shouldCheckOffer && offerError && <button type="button" className="mr-3 font-semibold text-[#0b4a7b] underline" onClick={retryOffer}>Check again</button>}
                  <button type="button" className="font-semibold text-[#0b4a7b] underline" onClick={() => { clearCheckoutDiscounts(); setUsePromotion(false); }}>
                    Continue at the regular price
                  </button>
                </div>
              )}
              {checkoutError && <p role="alert" className="text-sm text-red-700">{checkoutError}</p>}
              <button type="button" onClick={submitOrder} disabled={creatingOrder || awaitingPromotion || Boolean(unavailablePromotion)}
                className="w-full rounded-full bg-[#0b4a7b] py-2.5 text-xs font-bold text-white transition hover:bg-[#08385f] disabled:opacity-60">
                {creatingOrder ? 'Creating order…' : 'Create order'}
              </button>
            </>
          )}
        </ActionDialog>
      )}

      {discountModalOpen && (
        <ActionDialog
          title="Apply a discount code"
          subtitle="Check whether the code is available to your account."
          onClose={() => { if (!checkingDiscount) setDiscountModalOpen(false); }}
        >
          <form onSubmit={applyDiscount} className="space-y-3">
            <input
              type="text"
              aria-label="Discount code"
              required maxLength={48} autoComplete="off" disabled={checkingDiscount}
              value={discountCode}
              onChange={(event) => setDiscountCode(event.target.value)}
              placeholder="Enter discount code"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00b4c6]"
            />
            {discountError && <p role="alert" className="text-sm text-red-700">{discountError}</p>}
            <button
              type="submit"
              disabled={checkingDiscount}
              className="w-full rounded-full bg-[#0b4a7b] py-2.5 text-xs font-bold text-white transition hover:bg-[#08385f] disabled:opacity-60"
            >
              {checkingDiscount ? 'Checking code…' : 'Apply code'}
            </button>
          </form>
        </ActionDialog>
      )}

      <InstituteSalesModal isOpen={salesModalOpen} onClose={() => setSalesModalOpen(false)} />

      <QuerySupportModal isOpen={queryModalOpen} onClose={() => setQueryModalOpen(false)} />
    </div>
  );
}
