export const PROMO_COUNTRIES = [
  { code: 'IN', name: 'India' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'NP', name: 'Nepal' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'AU', name: 'Australia' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'US', name: 'United States' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'SG', name: 'Singapore' },
  { code: 'IE', name: 'Ireland' },
  { code: 'DE', name: 'Germany' },
  { code: 'PH', name: 'Philippines' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'NG', name: 'Nigeria' },
];

export const PROMO_WEEKDAYS = [
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
  { day: 0, short: 'Sun', label: 'Sunday' },
];

export const PROMO_CATEGORIES = [
  { id: 'limited-offer', label: 'Limited Time Off' },
  { id: 'festival', label: 'Festival (Diwali / Eid)' },
  { id: 'friday-sale', label: 'Friday / Weekend Sale' },
  { id: 'new-joining', label: 'New Joining Offer' },
  { id: 'announcement', label: 'Product / Course Highlight' },
  { id: 'custom', label: 'Custom Campaign' },
];

export const PROMO_GRADIENT_PRESETS = [
  {
    id: 'ocean-offer',
    name: 'Deep Navy & Teal (Screenshot)',
    bgFrom: '#04234d',
    bgVia: '#063d6e',
    bgTo: '#0b6880',
    eyebrowColor: '#22d3ee',
    highlightColor: '#d946ef',
  },
  {
    id: 'diwali-festive',
    name: 'Festive Diwali Gold & Royal Plum',
    bgFrom: '#3b0764',
    bgVia: '#701a75',
    bgTo: '#b45309',
    eyebrowColor: '#fde047',
    highlightColor: '#fbbf24',
  },
  {
    id: 'eid-emerald',
    name: 'Eid Emerald & Gold',
    bgFrom: '#052e26',
    bgVia: '#065f46',
    bgTo: '#0d9488',
    eyebrowColor: '#fde68a',
    highlightColor: '#34d399',
  },
  {
    id: 'midnight-noir',
    name: 'Midnight Obsidian',
    bgFrom: '#090d16',
    bgVia: '#111827',
    bgTo: '#1f2937',
    eyebrowColor: '#38bdf8',
    highlightColor: '#facc15',
  },
  {
    id: 'sunset-berry',
    name: 'Friday Rush Coral & Berry',
    bgFrom: '#4a044e',
    bgVia: '#9d174d',
    bgTo: '#ea580c',
    eyebrowColor: '#fdba74',
    highlightColor: '#fef08a',
  },
];

export const COMMON_PROMO_ROUTES = [
  { path: '/', label: 'Home Landing Page (/)' },
  { path: '/dashboard', label: 'Student Dashboard Home' },
  { path: '/v1/core/dashboard', label: 'PTE Core Dashboard' },
  { path: '/pricing', label: 'Public Pricing Page (/pricing)' },
  { path: '/v1/buy-subscription', label: 'Portal Buy Subscription' },
  { path: '/v1/mock-test/*', label: 'Mock Tests (Portal)' },
  { path: '/v1/practice/*', label: 'Practice Arena (All Tasks)' },
  { path: '/mock-tests', label: 'Public Mock Tests Info' },
  { path: '/book-exam', label: 'Book Exam / Vouchers' },
];

export function createPromoObject(overrides = {}) {
  return {
    id: overrides.id || `promo-${Date.now().toString(36)}`,
    name: 'Limited Time 20% Off Offer',
    campaignCategory: 'limited-offer',
    enabled: true,
    placement: 'dashboard-banner',
    countryScope: 'all',
    targetCountries: [],
    scheduleDays: [],
    startsAt: '',
    endsAt: '',
    targetScope: 'dashboard',
    targetPaths: ['/dashboard', '/v1/dashboard', '/v1/core/dashboard'],
    audience: 'all',
    eyebrow: 'HURRY! LIMITED TIME OFFER',
    headlinePrefix: 'Get',
    headlineHighlight: '20% Off',
    headlineSuffix: 'Premium Plans',
    description: '',
    features: ['Premium Access', 'AI Feedback', 'Unlimited Practice', 'Unlimited MockTest'],
    ctaLabel: 'Claim Offer',
    ctaUrl: '/v1/buy-subscription',
    showCountdown: true,
    countdownLabel: 'OFFER ENDS IN',
    countdownEndsAt: '',
    rollingHours: 6,
    imageMode: 'gift-art',
    imageUrl: '',
    imageAlt: 'Promotional offer illustration',
    gradientPreset: 'ocean-offer',
    bgFrom: '#04234d',
    bgVia: '#063d6e',
    bgTo: '#0b6880',
    highlightColor: '#d946ef',
    eyebrowColor: '#22d3ee',
    delaySeconds: 0,
    frequency: 'always-per-load',
    dismissible: true,
    priority: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Curated campaign presets used inside the "+ New Promotion" wizard.
 */
export const PROMO_STARTER_TEMPLATES = [
  {
    templateId: 'limited-offer-banner',
    templateTitle: 'Limited Time 20% Off',
    templateSubtitle: 'Classic offer with countdown clock, feature pills & gift artwork.',
    badge: 'Popular',
    promo: createPromoObject({
      name: 'Limited Time 20% Off Offer',
      campaignCategory: 'limited-offer',
      placement: 'dashboard-banner',
      countryScope: 'all',
      imageMode: 'gift-art',
      showCountdown: true,
      rollingHours: 6,
    }),
  },
  {
    templateId: 'diwali-india-offer',
    templateTitle: 'Diwali Festival Offer (IN)',
    templateSubtitle: 'Festive offer automatically shown only to India & Nepal visitors.',
    badge: 'India / Nepal',
    promo: createPromoObject({
      name: 'Diwali Mega PTE Sale',
      campaignCategory: 'festival',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['IN', 'NP'],
      targetScope: 'all',
      eyebrow: 'HAPPY DIWALI! FESTIVAL SPECIAL',
      headlinePrefix: 'Celebrate with',
      headlineHighlight: '30% Off',
      headlineSuffix: 'All Plans',
      description: 'Light up your PTE preparation with full AI scoring, predictions & mock tests.',
      features: ['30% Festival Discount', 'AI Feedback', 'VIP Predictions'],
      ctaLabel: 'Claim Diwali Offer',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      gradientPreset: 'diwali-festive',
      bgFrom: '#3b0764',
      bgVia: '#701a75',
      bgTo: '#b45309',
      eyebrowColor: '#fde047',
      highlightColor: '#fbbf24',
      showCountdown: true,
      rollingHours: 48,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'eid-offer',
    templateTitle: 'Eid Special Offer (PK/AE/SA)',
    templateSubtitle: 'Tailored Eid campaign targeted to Pakistan, UAE, Saudi Arabia & BD.',
    badge: 'Eid Regional',
    promo: createPromoObject({
      name: 'Eid Mubarak Exclusive Pass',
      campaignCategory: 'festival',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['PK', 'AE', 'SA', 'BD'],
      targetScope: 'all',
      eyebrow: 'EID MUBARAK SPECIAL OFFER',
      headlinePrefix: 'Enjoy',
      headlineHighlight: '25% Off',
      headlineSuffix: 'Premium Practice',
      description: 'Special Eid gift on full mock tests, speaking AI feedback, and exam vouchers.',
      features: ['Eid 25% Discount', 'Unlimited AI Practice', 'Mock Tests'],
      ctaLabel: 'Unlock Eid Deal',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      gradientPreset: 'eid-emerald',
      bgFrom: '#052e26',
      bgVia: '#065f46',
      bgTo: '#0d9488',
      eyebrowColor: '#fde68a',
      highlightColor: '#34d399',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'friday-flash-sale',
    templateTitle: 'Friday Flash Sale',
    templateSubtitle: 'Automatically activates on Fridays across dashboard or website.',
    badge: 'Fridays',
    promo: createPromoObject({
      name: 'Friday Flash Sale',
      campaignCategory: 'friday-sale',
      placement: 'dashboard-banner',
      countryScope: 'all',
      scheduleDays: [5],
      targetScope: 'dashboard',
      eyebrow: 'FRIDAY FLASH SALE',
      headlinePrefix: 'Get',
      headlineHighlight: '25% Off',
      headlineSuffix: 'Today Only',
      features: ['Valid Every Friday', 'AI Feedback', 'Unlimited MockTest'],
      ctaLabel: 'Grab Friday Deal',
      ctaUrl: '/v1/buy-subscription',
      gradientPreset: 'sunset-berry',
      bgFrom: '#4a044e',
      bgVia: '#9d174d',
      bgTo: '#ea580c',
      eyebrowColor: '#fdba74',
      highlightColor: '#fef08a',
      showCountdown: true,
      rollingHours: 12,
    }),
  },
  {
    templateId: 'new-joining-welcome',
    templateTitle: 'New Joining Welcome Gift',
    templateSubtitle: 'Shown to new/guest visitors across public pages & pricing.',
    badge: 'New Users',
    promo: createPromoObject({
      name: 'New Joining Welcome Discount',
      campaignCategory: 'new-joining',
      placement: 'popup-modal',
      countryScope: 'all',
      audience: 'guests',
      targetScope: 'landing',
      eyebrow: 'WELCOME TO NINETYPTE',
      headlinePrefix: 'New User Gift:',
      headlineHighlight: '15% Off',
      headlineSuffix: 'First Plan',
      description: 'Start your PTE preparation today with instant AI scoring and full mock exams.',
      features: ['First-Time Bonus', 'Instant AI Score', 'Free Sample Test'],
      ctaLabel: 'Start With 15% Off',
      ctaUrl: '/signup',
      imageMode: 'gift-art',
      showCountdown: true,
      rollingHours: 24,
      delaySeconds: 2,
    }),
  },
  {
    templateId: 'right-rail-card',
    templateTitle: 'Right Sidebar Spotlight',
    templateSubtitle: 'Compact promotional card shown in the Dashboard right sidebar.',
    badge: 'Sidebar',
    promo: createPromoObject({
      name: 'Sidebar Spotlight Card',
      campaignCategory: 'announcement',
      placement: 'right-rail-card',
      countryScope: 'all',
      targetScope: 'dashboard',
      eyebrow: 'FEATURED COURSE',
      headlinePrefix: 'Prepare for',
      headlineHighlight: 'PTE 90+',
      headlineSuffix: 'with Confidence',
      description: 'Full AI-scored mock tests & unlimited speaking feedback.',
      features: [],
      ctaLabel: 'Now On NinetyPTE',
      ctaUrl: '/v1/buy-subscription',
      showCountdown: false,
      imageMode: 'none',
      gradientPreset: 'midnight-noir',
      bgFrom: '#090d16',
      bgVia: '#111827',
      bgTo: '#1f2937',
      eyebrowColor: '#38bdf8',
      highlightColor: '#ffffff',
    }),
  },
];

export function createDefaultSitePromotionsConfig() {
  return {
    promotions: [],
    updatedAt: null,
  };
}

export function normalizePromotionsConfig(raw = {}) {
  const list = Array.isArray(raw?.promotions) ? raw.promotions : [];
  return {
    promotions: list
      .filter((item) => item && typeof item === 'object')
      .map((item, idx) => createPromoObject({ ...item, priority: Number(item.priority) || idx + 1 })),
    updatedAt: raw?.updatedAt || null,
  };
}

function normalizePath(p) {
  const clean = String(p || '/').trim().toLowerCase();
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean || '/';
}

const PORTAL_DASHBOARD_PATHS = ['/dashboard', '/v1/dashboard', '/pte-dashboard', '/v1/core/dashboard', '/core-dashboard'];

const PORTAL_APP_PREFIXES = [
  '/dashboard', '/v1/', '/core-', '/analytics', '/question-weightage',
  '/exam-pattern', '/practice-history', '/section-practice-history',
  '/youtube-videos', '/vocab-bank', '/grammar', '/prediction',
  '/templates', '/profile', '/pte-dashboard', '/super-dashboard', '/superadmin',
];

export function matchesPromoRoute(promo, pathname) {
  if (!promo) return false;
  const path = normalizePath(pathname);
  if (path.startsWith('/super-dashboard') || path.startsWith('/superadmin')) {
    return false;
  }

  const scope = promo.targetScope || 'dashboard';
  if (scope === 'all') return true;
  if (scope === 'dashboard') {
    return PORTAL_DASHBOARD_PATHS.some((d) => path === d || path.startsWith(`${d}/`));
  }
  if (scope === 'practice') {
    return path.includes('/practice') || path.includes('/mock-test');
  }
  if (scope === 'landing') {
    const isAuth = /^\/(login|signin|signup|register|forgot-password)$/.test(path);
    const isPortal = PORTAL_APP_PREFIXES.some((prefix) => path.startsWith(prefix));
    return !isPortal && !isAuth;
  }

  const patterns = Array.isArray(promo.targetPaths) ? promo.targetPaths : [];
  if (!patterns.length) return false;
  return patterns.some((rawPattern) => {
    const pattern = normalizePath(rawPattern);
    if (pattern === '*') return true;
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -2);
      return path === prefix || path.startsWith(`${prefix}/`);
    }
    return path === pattern;
  });
}

export function matchesPromoAudience(promo, user) {
  const audience = promo?.audience || 'all';
  if (audience === 'logged-in') return Boolean(user);
  if (audience === 'guests') return !user;
  return true;
}

export function matchesPromoCountry(promo, visitorCountry) {
  if (!promo || promo.countryScope !== 'specific') return true;
  const targets = Array.isArray(promo.targetCountries)
    ? promo.targetCountries.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
    : [];
  if (!targets.length) return true;
  if (!visitorCountry) return false;
  return targets.includes(String(visitorCountry).trim().toUpperCase());
}

export function matchesPromoSchedule(promo, now = new Date()) {
  if (!promo) return false;
  const days = Array.isArray(promo.scheduleDays) ? promo.scheduleDays : [];
  if (days.length > 0 && !days.includes(now.getDay())) {
    return false;
  }
  if (promo.startsAt) {
    const startMs = new Date(promo.startsAt).getTime();
    if (Number.isFinite(startMs) && now.getTime() < startMs) return false;
  }
  if (promo.endsAt) {
    const endMs = new Date(promo.endsAt).getTime();
    if (Number.isFinite(endMs) && now.getTime() > endMs) return false;
  }
  return true;
}

const TIMEZONE_TO_COUNTRY = {
  'asia/kolkata': 'IN',
  'asia/calcutta': 'IN',
  'asia/karachi': 'PK',
  'asia/dubai': 'AE',
  'asia/riyadh': 'SA',
  'asia/kathmandu': 'NP',
  'asia/katmandu': 'NP',
  'asia/dhaka': 'BD',
  'asia/colombo': 'LK',
  'asia/singapore': 'SG',
  'asia/manila': 'PH',
  'asia/kuala_lumpur': 'MY',
  'asia/kuching': 'MY',
  'europe/london': 'GB',
  'europe/dublin': 'IE',
  'europe/berlin': 'DE',
  'pacific/auckland': 'NZ',
  'africa/lagos': 'NG',
};

export function inferClientCountryCode() {
  if (typeof window === 'undefined') return null;
  try {
    const tz = String(Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    if (TIMEZONE_TO_COUNTRY[tz]) return TIMEZONE_TO_COUNTRY[tz];
    if (tz.startsWith('australia/')) return 'AU';
    if (tz.startsWith('america/toronto') || tz.startsWith('america/vancouver') || tz.startsWith('america/edmonton') || tz.startsWith('america/winnipeg') || tz.startsWith('america/halifax')) {
      return 'CA';
    }
    if (tz.startsWith('america/new_york') || tz.startsWith('america/chicago') || tz.startsWith('america/denver') || tz.startsWith('america/los_angeles') || tz.startsWith('america/phoenix')) {
      return 'US';
    }
    const lang = String(navigator.language || '');
    const regionMatch = lang.match(/[-_]([A-Za-z]{2})$/);
    if (regionMatch) return regionMatch[1].toUpperCase();
  } catch {
    // Ignore Intl errors
  }
  return null;
}
