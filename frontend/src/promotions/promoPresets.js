export const PROMO_COUNTRIES = [
  { code: 'IN', name: 'India' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'AE', name: 'UAE' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'NP', name: 'Nepal' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'AU', name: 'Australia' },
  { code: 'GB', name: 'UK' },
  { code: 'CA', name: 'Canada' },
  { code: 'US', name: 'USA' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'SG', name: 'Singapore' },
  { code: 'IE', name: 'Ireland' },
  { code: 'DE', name: 'Germany' },
  { code: 'PH', name: 'Philippines' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'CN', name: 'China' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'TH', name: 'Thailand' },
  { code: 'QA', name: 'Qatar' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'OM', name: 'Oman' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' },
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
  { id: 'festival', label: 'Festival / Holiday' },
  { id: 'friday-sale', label: 'Friday / Weekend Sale' },
  { id: 'new-joining', label: 'New Joining Offer' },
  { id: 'announcement', label: 'Product / Course Highlight' },
  { id: 'custom', label: 'Custom Campaign' },
];

export const PROMO_GRADIENT_PRESETS = [
  {
    id: 'ocean-offer',
    name: 'Deep Navy & Teal',
    bgFrom: '#04234d',
    bgVia: '#063d6e',
    bgTo: '#0b6880',
    eyebrowColor: '#22d3ee',
    highlightColor: '#d946ef',
    ctaBgColor: '',
  },
  {
    id: 'christmas-pine',
    name: 'Christmas Crimson & Pine',
    bgFrom: '#7f1d1d',
    bgVia: '#991b1b',
    bgTo: '#14532d',
    eyebrowColor: '#fde047',
    highlightColor: '#fef08a',
    ctaBgColor: '#16a34a',
  },
  {
    id: 'new-year-gold',
    name: 'New Year Midnight Gold',
    bgFrom: '#090d16',
    bgVia: '#1e1b4b',
    bgTo: '#312e81',
    eyebrowColor: '#fde047',
    highlightColor: '#facc15',
    ctaBgColor: '#ca8a04',
  },
  {
    id: 'diwali-festive',
    name: 'Diwali Plum & Gold',
    bgFrom: '#3b0764',
    bgVia: '#701a75',
    bgTo: '#b45309',
    eyebrowColor: '#fde047',
    highlightColor: '#fbbf24',
    ctaBgColor: '#d97706',
  },
  {
    id: 'eid-emerald',
    name: 'Eid Emerald & Gold',
    bgFrom: '#052e26',
    bgVia: '#065f46',
    bgTo: '#0d9488',
    eyebrowColor: '#fde68a',
    highlightColor: '#34d399',
    ctaBgColor: '#059669',
  },
  {
    id: 'holi-vibrant',
    name: 'Holi Color Burst',
    bgFrom: '#86198f',
    bgVia: '#0284c7',
    bgTo: '#db2777',
    eyebrowColor: '#fef08a',
    highlightColor: '#67e8f9',
    ctaBgColor: '#db2777',
  },
  {
    id: 'lunar-scarlet',
    name: 'Lunar Imperial Red & Gold',
    bgFrom: '#7f1d1d',
    bgVia: '#b91c1c',
    bgTo: '#b45309',
    eyebrowColor: '#fef08a',
    highlightColor: '#fde047',
    ctaBgColor: '#d97706',
  },
  {
    id: 'ramadan-night',
    name: 'Ramadan Sapphire & Moon',
    bgFrom: '#0f172a',
    bgVia: '#1e3a8a',
    bgTo: '#0f766e',
    eyebrowColor: '#fde68a',
    highlightColor: '#38bdf8',
    ctaBgColor: '#0284c7',
  },
  {
    id: 'sunset-berry',
    name: 'Friday Coral & Berry',
    bgFrom: '#4a044e',
    bgVia: '#9d174d',
    bgTo: '#ea580c',
    eyebrowColor: '#fdba74',
    highlightColor: '#fef08a',
    ctaBgColor: '#ea580c',
  },
  {
    id: 'midnight-noir',
    name: 'Black Friday Obsidian',
    bgFrom: '#090d16',
    bgVia: '#111827',
    bgTo: '#1f2937',
    eyebrowColor: '#38bdf8',
    highlightColor: '#facc15',
    ctaBgColor: '#e11d48',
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
    festivalName: '',
    enabled: true,
    discountId: null,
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
    ctaBgColor: '',
    delaySeconds: 0,
    frequency: 'always-per-load',
    dismissible: true,
    priority: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Core non-festival promotional offer starters inside "+ New Promotion".
 */
export const PROMO_STARTER_TEMPLATES = [
  {
    templateId: 'limited-offer-banner',
    templateTitle: 'Limited Time 20% Off',
    templateSubtitle: 'Classic offer banner with countdown clock, feature pills & gift artwork.',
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
    templateId: 'friday-flash-sale',
    templateTitle: 'Friday Flash Sale',
    templateSubtitle: 'Automatically runs on Fridays across dashboard or website.',
    badge: 'Fridays',
    promo: createPromoObject({
      name: 'Friday Flash Sale',
      campaignCategory: 'friday-sale',
      festivalName: 'Friday Sale',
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
      ctaBgColor: '#ea580c',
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
    templateSubtitle: 'Compact dark promotional card in the Dashboard right sidebar.',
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
  {
    templateId: 'blank-custom-offer',
    templateTitle: 'Blank Custom / Local Event',
    templateSubtitle: 'Start completely fresh for any local festival, region, or campaign.',
    badge: 'Custom',
    promo: createPromoObject({
      name: 'Custom Local Promotion',
      campaignCategory: 'custom',
      festivalName: 'Local Special',
      placement: 'popup-modal',
      countryScope: 'all',
      targetScope: 'all',
      eyebrow: 'SPECIAL REGIONAL OFFER',
      headlinePrefix: 'Get',
      headlineHighlight: '20% Off',
      headlineSuffix: 'Limited Time',
      description: 'Customize colors, country targeting, schedule, and image below.',
      features: ['Premium Access', 'AI Feedback', 'Unlimited MockTest'],
      ctaLabel: 'Claim Offer',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
    }),
  },
];

/**
 * 1-click ready templates for major world festivals & seasonal global shopping events.
 */
export const WORLD_FESTIVAL_TEMPLATES = [
  {
    templateId: 'christmas-sale',
    templateTitle: 'Christmas Holiday Sale',
    templateSubtitle: 'Festive red & pine offer for Australia, UK, US, Canada, NZ & more.',
    badge: 'AU/GB/US/CA',
    promo: createPromoObject({
      name: 'Christmas Holiday PTE Sale',
      campaignCategory: 'festival',
      festivalName: 'Christmas',
      placement: 'dashboard-banner',
      countryScope: 'specific',
      targetCountries: ['AU', 'GB', 'US', 'CA', 'NZ', 'IE', 'DE', 'PH'],
      targetScope: 'dashboard',
      eyebrow: 'MERRY CHRISTMAS! HOLIDAY SPECIAL',
      headlinePrefix: 'Unwrap',
      headlineHighlight: '25% Off',
      headlineSuffix: 'Premium Plans',
      description: 'Celebrate the holiday season with unlimited AI-scored practice and mock exams.',
      features: ['Holiday 25% Off', 'AI Feedback', 'Unlimited Practice', 'Mock Tests'],
      ctaLabel: 'Claim Christmas Gift',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      gradientPreset: 'christmas-pine',
      bgFrom: '#7f1d1d',
      bgVia: '#991b1b',
      bgTo: '#14532d',
      eyebrowColor: '#fde047',
      highlightColor: '#fef08a',
      ctaBgColor: '#16a34a',
      showCountdown: true,
      rollingHours: 72,
    }),
  },
  {
    templateId: 'new-year-sale',
    templateTitle: 'New Year Goal Sale',
    templateSubtitle: 'Global midnight gold offer welcoming the New Year everywhere.',
    badge: 'Global',
    promo: createPromoObject({
      name: 'New Year PTE Success Sale',
      campaignCategory: 'festival',
      festivalName: 'New Year',
      placement: 'popup-modal',
      countryScope: 'all',
      targetScope: 'all',
      eyebrow: 'HAPPY NEW YEAR! 2027 KICKOFF',
      headlinePrefix: 'Start Strong:',
      headlineHighlight: '30% Off',
      headlineSuffix: 'All Plans',
      description: 'Achieve your target 79+ score this year with full mock exams & VIP predictions.',
      features: ['New Year 30% Off', 'VIP Predictions', 'AI Feedback'],
      ctaLabel: 'Unlock New Year Deal',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      gradientPreset: 'new-year-gold',
      bgFrom: '#090d16',
      bgVia: '#1e1b4b',
      bgTo: '#312e81',
      eyebrowColor: '#fde047',
      highlightColor: '#facc15',
      ctaBgColor: '#ca8a04',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'diwali-india-offer',
    templateTitle: 'Diwali Festival',
    templateSubtitle: 'Royal plum & marigold gold offer for India, Nepal, Singapore & Malaysia.',
    badge: 'IN/NP/SG/MY',
    promo: createPromoObject({
      name: 'Diwali Mega PTE Sale',
      campaignCategory: 'festival',
      festivalName: 'Diwali',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['IN', 'NP', 'SG', 'MY'],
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
      ctaBgColor: '#d97706',
      showCountdown: true,
      rollingHours: 48,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'eid-offer',
    templateTitle: 'Eid Mubarak',
    templateSubtitle: 'Emerald & gold offer for Pakistan, UAE, Saudi Arabia, Bangladesh & more.',
    badge: 'PK/AE/SA/BD',
    promo: createPromoObject({
      name: 'Eid Mubarak Exclusive Pass',
      campaignCategory: 'festival',
      festivalName: 'Eid Mubarak',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['PK', 'AE', 'SA', 'BD', 'MY', 'NG'],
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
      ctaBgColor: '#059669',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'ramadan-special',
    templateTitle: 'Ramadan Kareem',
    templateSubtitle: 'Night sapphire & gold offer for Ramadan markets.',
    badge: 'PK/AE/SA/BD',
    promo: createPromoObject({
      name: 'Ramadan Kareem Study Pass',
      campaignCategory: 'festival',
      festivalName: 'Ramadan',
      placement: 'dashboard-banner',
      countryScope: 'specific',
      targetCountries: ['PK', 'AE', 'SA', 'BD', 'MY', 'QA'],
      targetScope: 'dashboard',
      eyebrow: 'RAMADAN KAREEM BLESSINGS',
      headlinePrefix: 'Get',
      headlineHighlight: '20% Off',
      headlineSuffix: 'All Mock Packs',
      features: ['Flexible Study', 'AI Feedback', 'Unlimited MockTest'],
      ctaLabel: 'Claim Ramadan Offer',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      gradientPreset: 'ramadan-night',
      bgFrom: '#0f172a',
      bgVia: '#1e3a8a',
      bgTo: '#0f766e',
      eyebrowColor: '#fde68a',
      highlightColor: '#38bdf8',
      ctaBgColor: '#0284c7',
      showCountdown: true,
      rollingHours: 96,
    }),
  },
  {
    templateId: 'holi-offer',
    templateTitle: 'Holi Festival',
    templateSubtitle: 'Vibrant magenta & sky splash offer for India & Nepal.',
    badge: 'IN/NP',
    promo: createPromoObject({
      name: 'Holi Color Fest Sale',
      campaignCategory: 'festival',
      festivalName: 'Holi',
      placement: 'dashboard-banner',
      countryScope: 'specific',
      targetCountries: ['IN', 'NP'],
      targetScope: 'dashboard',
      eyebrow: 'HAPPY HOLI! COLORFUL SAVINGS',
      headlinePrefix: 'Splash Into',
      headlineHighlight: '25% Off',
      headlineSuffix: 'Premium Plans',
      features: ['Holi Exclusive', 'AI Scoring', 'Unlimited MockTest'],
      ctaLabel: 'Celebrate With 25% Off',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      gradientPreset: 'holi-vibrant',
      bgFrom: '#86198f',
      bgVia: '#0284c7',
      bgTo: '#db2777',
      eyebrowColor: '#fef08a',
      highlightColor: '#67e8f9',
      ctaBgColor: '#db2777',
      showCountdown: true,
      rollingHours: 48,
    }),
  },
  {
    templateId: 'lunar-new-year',
    templateTitle: 'Lunar / Chinese New Year',
    templateSubtitle: 'Imperial scarlet & gold offer for Singapore, Malaysia, China & Asia.',
    badge: 'SG/MY/CN',
    promo: createPromoObject({
      name: 'Lunar New Year Prosperity Sale',
      campaignCategory: 'festival',
      festivalName: 'Lunar New Year',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['SG', 'MY', 'CN', 'VN'],
      targetScope: 'all',
      eyebrow: 'HAPPY LUNAR NEW YEAR!',
      headlinePrefix: 'Prosperity Deal:',
      headlineHighlight: '28% Off',
      headlineSuffix: 'All Plans',
      description: 'Unlock lucky savings on your complete PTE Academic & Core preparation.',
      features: ['Lucky 28% Off', 'AI Feedback', 'VIP Predictions'],
      ctaLabel: 'Claim Lucky Offer',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      gradientPreset: 'lunar-scarlet',
      bgFrom: '#7f1d1d',
      bgVia: '#b91c1c',
      bgTo: '#b45309',
      eyebrowColor: '#fef08a',
      highlightColor: '#fde047',
      ctaBgColor: '#d97706',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'black-friday-sale',
    templateTitle: 'Black Friday / Cyber Week',
    templateSubtitle: 'High-contrast obsidian & neon gold global flash sale.',
    badge: 'Global',
    promo: createPromoObject({
      name: 'Black Friday Mega Deal',
      campaignCategory: 'festival',
      festivalName: 'Black Friday',
      placement: 'dashboard-banner',
      countryScope: 'all',
      targetScope: 'dashboard',
      eyebrow: 'BLACK FRIDAY MEGA SALE',
      headlinePrefix: 'Record Low',
      headlineHighlight: '40% Off',
      headlineSuffix: 'Annual & 90-Day',
      features: ['Biggest Sale', 'AI Scoring', 'Unlimited MockTest'],
      ctaLabel: 'Grab 40% Off',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      gradientPreset: 'midnight-noir',
      bgFrom: '#090d16',
      bgVia: '#111827',
      bgTo: '#1f2937',
      eyebrowColor: '#38bdf8',
      highlightColor: '#facc15',
      ctaBgColor: '#e11d48',
      showCountdown: true,
      rollingHours: 24,
    }),
  },
  {
    templateId: 'boxing-day-sale',
    templateTitle: 'Boxing Day Sale',
    templateSubtitle: 'Post-Christmas offer tailored for Australia, UK, Canada & NZ.',
    badge: 'AU/GB/CA/NZ',
    promo: createPromoObject({
      name: 'Boxing Day Clearance',
      campaignCategory: 'festival',
      festivalName: 'Boxing Day',
      placement: 'dashboard-banner',
      countryScope: 'specific',
      targetCountries: ['AU', 'GB', 'CA', 'NZ'],
      targetScope: 'dashboard',
      eyebrow: 'BOXING DAY CLEARANCE',
      headlinePrefix: 'Save',
      headlineHighlight: '25% Off',
      headlineSuffix: 'All Mock Packages',
      features: ['Boxing Day Only', 'AI Feedback', 'Unlimited Practice'],
      ctaLabel: 'Shop Boxing Day',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      bgFrom: '#0f172a',
      bgVia: '#1e3a8a',
      bgTo: '#0284c7',
      eyebrowColor: '#7dd3fc',
      highlightColor: '#38bdf8',
      ctaBgColor: '#0284c7',
      showCountdown: true,
      rollingHours: 48,
    }),
  },
  {
    templateId: 'easter-spring',
    templateTitle: 'Easter Holiday Special',
    templateSubtitle: 'Fresh violet & aqua spring holiday offer across AU, UK, US, CA & EU.',
    badge: 'AU/GB/US/EU',
    promo: createPromoObject({
      name: 'Easter Weekend Sale',
      campaignCategory: 'festival',
      festivalName: 'Easter',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['AU', 'GB', 'US', 'CA', 'NZ', 'IE', 'DE'],
      targetScope: 'all',
      eyebrow: 'HAPPY EASTER! WEEKEND OFFER',
      headlinePrefix: 'Enjoy',
      headlineHighlight: '20% Off',
      headlineSuffix: 'Exam Practice',
      description: 'Hop into your PTE exam prep with discounted full mock tests.',
      features: ['Easter Bonus', 'AI Scoring', 'Unlimited Practice'],
      ctaLabel: 'Get Easter Deal',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      bgFrom: '#4c1d95',
      bgVia: '#7c3aed',
      bgTo: '#0891b2',
      eyebrowColor: '#fde047',
      highlightColor: '#67e8f9',
      ctaBgColor: '#7c3aed',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
  {
    templateId: 'thanksgiving-offer',
    templateTitle: 'Thanksgiving / Autumn Offer',
    templateSubtitle: 'Warm harvest amber & burgundy offer for USA & Canada.',
    badge: 'US/CA',
    promo: createPromoObject({
      name: 'Thanksgiving Appreciation Sale',
      campaignCategory: 'festival',
      festivalName: 'Thanksgiving',
      placement: 'dashboard-banner',
      countryScope: 'specific',
      targetCountries: ['US', 'CA'],
      targetScope: 'dashboard',
      eyebrow: 'THANKFUL FOR YOU · SPECIAL DEAL',
      headlinePrefix: 'Save',
      headlineHighlight: '25% Off',
      headlineSuffix: 'Premium Plans',
      features: ['Holiday Savings', 'AI Feedback', 'Mock Tests'],
      ctaLabel: 'Claim Thanksgiving Deal',
      ctaUrl: '/v1/buy-subscription',
      imageMode: 'gift-art',
      bgFrom: '#451a03',
      bgVia: '#9a3412',
      bgTo: '#b45309',
      eyebrowColor: '#fef08a',
      highlightColor: '#fdba74',
      ctaBgColor: '#d97706',
      showCountdown: true,
      rollingHours: 48,
    }),
  },
  {
    templateId: 'dashain-tihar-nepal',
    templateTitle: 'Dashain & Tihar (Local)',
    templateSubtitle: 'Regional festival starter for Nepal (or edit for any local festival).',
    badge: 'NP / Local',
    promo: createPromoObject({
      name: 'Dashain & Tihar Festival Sale',
      campaignCategory: 'festival',
      festivalName: 'Dashain / Tihar',
      placement: 'popup-modal',
      countryScope: 'specific',
      targetCountries: ['NP'],
      targetScope: 'all',
      eyebrow: 'HAPPY DASHAIN & TIHAR!',
      headlinePrefix: 'Celebrate With',
      headlineHighlight: '30% Off',
      headlineSuffix: 'PTE Plans',
      description: 'Special local festival offer for Nepali students preparing for study abroad.',
      features: ['Local Special 30% Off', 'AI Scoring', 'Mock Tests'],
      ctaLabel: 'Claim Festival Offer',
      ctaUrl: '/pricing',
      imageMode: 'gift-art',
      bgFrom: '#7f1d1d',
      bgVia: '#991b1b',
      bgTo: '#ca8a04',
      eyebrowColor: '#fef08a',
      highlightColor: '#fde047',
      ctaBgColor: '#b91c1c',
      showCountdown: true,
      rollingHours: 72,
      delaySeconds: 1,
    }),
  },
];

export function createDefaultSitePromotionsConfig() {
  return {
    promotions: [],
    revision: 0,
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
    revision: Number.isInteger(raw?.revision) ? raw.revision : 0,
  };
}

export function toDatetimeLocalValue(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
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
  if (!targets.length) return promo.placement !== 'top-bar';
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

export function matchesPromoDiscount(promo, now = new Date()) {
  if (!promo.discountId) return true;
  const discount = promo.discount;
  return Boolean(discount?.code && (!discount.expiresAt || Date.parse(discount.expiresAt) > now.getTime()));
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
  'asia/shanghai': 'CN',
  'asia/ho_chi_minh': 'VN',
  'asia/saigon': 'VN',
  'asia/jakarta': 'ID',
  'asia/bangkok': 'TH',
  'asia/qatar': 'QA',
  'asia/kuwait': 'KW',
  'asia/muscat': 'OM',
  'europe/london': 'GB',
  'europe/dublin': 'IE',
  'europe/berlin': 'DE',
  'pacific/auckland': 'NZ',
  'africa/lagos': 'NG',
  'africa/nairobi': 'KE',
  'africa/johannesburg': 'ZA',
};

export function inferClientCountryCode({ allowLanguageFallback = true } = {}) {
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
    if (!allowLanguageFallback) return null;
    const lang = String(navigator.language || '');
    const regionMatch = lang.match(/[-_]([A-Za-z]{2})$/);
    if (regionMatch) return regionMatch[1].toUpperCase();
  } catch {
    // Ignore Intl errors
  }
  return null;
}

export function computeRemainingParts(countdownEndsAt, rollingHours, mountedAtMs) {
  let targetMs = 0;
  let hasFixedEnd = false;
  if (countdownEndsAt) {
    const parsed = new Date(countdownEndsAt).getTime();
    if (Number.isFinite(parsed) && parsed > 0) {
      targetMs = parsed;
      hasFixedEnd = true;
    }
  }
  if (!hasFixedEnd && rollingHours > 0) {
    targetMs = (mountedAtMs || 0) + rollingHours * 3600 * 1000;
  }
  const rawDiffMs = targetMs - Date.now();
  const diffSec = Math.max(0, Math.floor(rawDiffMs / 1000));
  return {
    d: Math.floor(diffSec / 86400),
    h: Math.floor((diffSec % 86400) / 3600),
    m: Math.floor((diffSec % 3600) / 60),
    s: diffSec % 60,
    hasFixedEnd,
    expired: hasFixedEnd && rawDiffMs <= 0,
    hasTimer: hasFixedEnd || rollingHours > 0,
  };
}
