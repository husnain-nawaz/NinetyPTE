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
    id: 'midnight-noir',
    name: 'Midnight Obsidian',
    bgFrom: '#090d16',
    bgVia: '#111827',
    bgTo: '#1f2937',
    eyebrowColor: '#38bdf8',
    highlightColor: '#facc15',
  },
  {
    id: 'royal-indigo',
    name: 'Royal Indigo & Sky',
    bgFrom: '#1e1b4b',
    bgVia: '#3730a3',
    bgTo: '#0284c7',
    eyebrowColor: '#67e8f9',
    highlightColor: '#f472b6',
  },
  {
    id: 'emerald-jade',
    name: 'Emerald Pro',
    bgFrom: '#052e26',
    bgVia: '#065f46',
    bgTo: '#0d9488',
    eyebrowColor: '#6ee7b7',
    highlightColor: '#fde047',
  },
  {
    id: 'sunset-berry',
    name: 'Sunset Berry Coral',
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
    enabled: true,
    placement: 'dashboard-banner',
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

export const PROMO_STARTER_TEMPLATES = [
  {
    templateId: 'limited-offer-banner',
    templateTitle: 'Limited Time 20% Off Banner',
    templateSubtitle: 'Matches the top dashboard offer banner with gift art, pills & countdown.',
    promo: createPromoObject({
      name: 'Limited Time 20% Off Banner',
      placement: 'dashboard-banner',
      targetScope: 'dashboard',
      imageMode: 'gift-art',
      showCountdown: true,
      rollingHours: 6,
    }),
  },
  {
    templateId: 'website-offer-popup',
    templateTitle: 'Site-Wide Offer Popup Modal',
    templateSubtitle: 'Centered modal popup on any or selected website pages with CTA & timer.',
    promo: createPromoObject({
      name: 'Special Flash Sale Popup',
      placement: 'popup-modal',
      targetScope: 'all',
      targetPaths: ['/'],
      description: 'Unlock unlimited AI scoring, full mock tests, and prediction files at our lowest price.',
      imageMode: 'gift-art',
      ctaLabel: 'Upgrade Now & Save 20%',
      ctaUrl: '/pricing',
      showCountdown: true,
      rollingHours: 12,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'right-rail-card',
    templateTitle: 'Right Sidebar Promo Card',
    templateSubtitle: 'Compact right-column promo card inside Student Dashboard home.',
    promo: createPromoObject({
      name: 'Boost Your Exam Confidence',
      placement: 'right-rail-card',
      targetScope: 'dashboard',
      eyebrow: 'FEATURED OFFER',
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
  {
    templateId: 'floating-corner-offer',
    templateTitle: 'Floating Corner Offer Toast',
    templateSubtitle: 'Non-intrusive corner popup banner for Pricing, Landing, or Portal pages.',
    promo: createPromoObject({
      name: 'Floating Promo Reminder',
      placement: 'floating-card',
      targetScope: 'landing',
      targetPaths: ['/', '/pricing', '/mock-tests'],
      eyebrow: 'LIMITED TIME',
      headlinePrefix: 'Flat',
      headlineHighlight: '20% Off',
      headlineSuffix: 'Exam Packs',
      features: ['AI Scoring', 'Unlimited MockTest'],
      ctaLabel: 'Get Deal',
      ctaUrl: '/pricing',
      showCountdown: true,
      rollingHours: 6,
      imageMode: 'gift-art',
      delaySeconds: 1,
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

  // scope === 'custom'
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
