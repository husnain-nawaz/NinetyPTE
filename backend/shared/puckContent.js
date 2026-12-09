import { normalizePageSeo } from './pageSeo.js';
import { BLOG_AUTHOR_LIMIT, BLOG_EXCERPT_LIMIT, BLOG_POST_CATEGORIES, DEFAULT_BLOG_CATEGORY } from './blogPages.js';

const MAX_TOTAL_BLOCKS = 120;
const MAX_SLOT_DEPTH = 5;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const ID_RE = /^[\w-]{1,128}$/;

export function normalizePuckUrl(value) {
  if (typeof value !== 'string') return '';
  const url = value.trim();
  if (/\s|\\/.test(url)) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  if (!/^https:\/\//i.test(url)) return '';

  try {
    const parsed = new URL(url);
    return !parsed.username && !parsed.password ? url : '';
  } catch {
    return '';
  }
}

const ALLOWED_RICHTEXT_TAGS = new Set([
  'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'del',
  'code', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'a', 'span',
]);

/**
 * Strips scripts, iframes, event handlers, and unsafe URLs from rich-text HTML
 * while keeping standard formatting produced by Puck's built-in Tiptap editor.
 */
export function sanitizeRichHtml(raw = '') {
  const input = String(raw || '').slice(0, 30000);
  const withoutDangerousBlocks = input
    .replace(/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select)\b[^>]*\/?>/gi, '');

  return withoutDangerousBlocks.replace(/<(\/?)([a-z0-9-]+)([^>]*)>/gi, (full, slash, rawTag, attrs) => {
    const tag = String(rawTag || '').toLowerCase();
    if (!ALLOWED_RICHTEXT_TAGS.has(tag)) return '';
    if (slash) return `</${tag}>`;

    const cleanAttrs = [];
    const alignMatch = /\bstyle\s*=\s*(['"])([^'"]*)\1/i.exec(attrs || '');
    if (alignMatch) {
      const textAlign = /text-align\s*:\s*(left|center|right|justify)\b/i.exec(alignMatch[2]);
      if (textAlign) {
        cleanAttrs.push(`style="text-align: ${textAlign[1].toLowerCase()};"`);
      }
    }

    if (tag === 'a') {
      const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs || '');
      const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
      const safeHref = normalizePuckUrl(rawHref);
      if (safeHref) {
        const escapedHref = safeHref.replace(/"/g, '&quot;');
        cleanAttrs.push(`href="${escapedHref}"`);
        if (/^https:\/\//i.test(safeHref)) {
          cleanAttrs.push('target="_blank"', 'rel="noopener noreferrer"');
        }
      }
    }

    return cleanAttrs.length ? `<${tag} ${cleanAttrs.join(' ')}>` : `<${tag}>`;
  });
}

const ROOT_FIELDS = {
  pageTitle: { kind: 'string', max: 160, default: '' },
  maxWidth: { kind: 'enum', values: ['max-w-5xl', 'max-w-6xl', 'max-w-7xl', 'full'], default: 'max-w-6xl' },
  surface: { kind: 'enum', values: ['default', 'soft', 'brand', 'dark'], default: 'default' },
  paddingY: { kind: 'enum', values: ['compact', 'normal', 'spacious'], default: 'normal' },
};

const BLOG_ROOT_FIELDS = {
  blogExcerpt: { kind: 'string', max: BLOG_EXCERPT_LIMIT, default: '' },
  blogAuthor: { kind: 'string', max: BLOG_AUTHOR_LIMIT, default: '' },
  blogCategory: { kind: 'enum', values: BLOG_POST_CATEGORIES, default: DEFAULT_BLOG_CATEGORY },
  blogCover: { kind: 'url', max: 2048, default: '' },
};

const PUCK_BLOCK_SCHEMAS = {
  Heading: {
    text: { kind: 'string', max: 240, default: 'Section heading' },
    eyebrow: { kind: 'string', max: 80, default: '' },
    level: { kind: 'enum', values: ['h1', 'h2', 'h3', 'h4'], default: 'h2' },
    align: { kind: 'enum', values: ['left', 'center', 'right'], default: 'left' },
    color: { kind: 'color', default: '' },
  },
  Paragraph: {
    text: { kind: 'string', max: 8000, default: 'Add your text here.' },
    size: { kind: 'enum', values: ['sm', 'base', 'lg'], default: 'base' },
    align: { kind: 'enum', values: ['left', 'center', 'right'], default: 'left' },
    muted: { kind: 'boolean', default: false },
  },
  RichText: {
    html: { kind: 'html', max: 25000, default: '<p>Write formatted headings, lists, links, and study notes here.</p>' },
    align: { kind: 'enum', values: ['left', 'center', 'right'], default: 'left' },
  },
  Callout: {
    tone: { kind: 'enum', values: ['info', 'tip', 'success', 'warning'], default: 'info' },
    title: { kind: 'string', max: 160, default: 'Study Note' },
    text: { kind: 'string', max: 2000, default: '' },
  },
  Section: {
    anchorId: { kind: 'string', max: 80, default: '' },
    background: { kind: 'enum', values: ['transparent', 'subtle', 'brand', 'dark', 'custom'], default: 'subtle' },
    customBg: { kind: 'color', default: '' },
    maxWidth: { kind: 'enum', values: ['inherit', 'max-w-4xl', 'max-w-5xl', 'max-w-6xl', 'full'], default: 'inherit' },
    padding: { kind: 'enum', values: ['sm', 'md', 'lg'], default: 'md' },
    rounded: { kind: 'boolean', default: true },
    content: { kind: 'slot', maxItems: 30 },
  },
  Columns: {
    columns: { kind: 'enum', values: ['2', '3', '4'], default: '2' },
    layout: { kind: 'enum', values: ['equal', 'wide-left', 'wide-right'], default: 'equal' },
    gap: { kind: 'enum', values: ['sm', 'md', 'lg'], default: 'md' },
    verticalAlign: { kind: 'enum', values: ['top', 'center', 'stretch'], default: 'stretch' },
    col1: { kind: 'slot', maxItems: 25 },
    col2: { kind: 'slot', maxItems: 25 },
    col3: { kind: 'slot', maxItems: 25 },
    col4: { kind: 'slot', maxItems: 25 },
  },
  Card: {
    badge: { kind: 'string', max: 60, default: '' },
    title: { kind: 'string', max: 160, default: 'Feature Card' },
    description: { kind: 'string', max: 1200, default: '' },
    accent: { kind: 'color', default: '#0e7490' },
    variant: { kind: 'enum', values: ['elevated', 'outlined', 'tinted'], default: 'elevated' },
    footer: { kind: 'slot', maxItems: 10 },
  },
  Spacer: {
    height: { kind: 'number', min: 8, max: 160, default: 32 },
    showDivider: { kind: 'boolean', default: false },
    dividerStyle: { kind: 'enum', values: ['solid', 'dashed'], default: 'solid' },
  },
  Image: {
    url: { kind: 'url', max: 2048, default: '' },
    alt: { kind: 'string', max: 300, default: '' },
    caption: { kind: 'string', max: 300, default: '' },
    rounded: { kind: 'enum', values: ['none', 'lg', 'xl', '2xl', 'full'], default: 'xl' },
    aspect: { kind: 'enum', values: ['auto', '16/9', '4/3', '1/1'], default: 'auto' },
    linkUrl: { kind: 'url', max: 2048, default: '' },
  },
  Video: {
    url: { kind: 'url', max: 2048, default: '' },
    title: { kind: 'string', max: 200, default: 'PTE Strategy Video' },
    caption: { kind: 'string', max: 300, default: '' },
    aspect: { kind: 'enum', values: ['16/9', '4/3'], default: '16/9' },
  },
  Button: {
    label: { kind: 'string', max: 100, default: 'Learn more' },
    url: { kind: 'url', max: 2048, default: '/about-us' },
    variant: { kind: 'enum', values: ['primary', 'secondary', 'outline'], default: 'primary' },
    size: { kind: 'enum', values: ['sm', 'md', 'lg'], default: 'md' },
    align: { kind: 'enum', values: ['left', 'center', 'right'], default: 'left' },
    openInNewTab: { kind: 'boolean', default: false },
  },
  ButtonGroup: {
    align: { kind: 'enum', values: ['left', 'center', 'right'], default: 'left' },
    buttons: {
      kind: 'array',
      maxItems: 6,
      fields: {
        label: { kind: 'string', max: 80, default: 'Action' },
        url: { kind: 'url', max: 2048, default: '/' },
        variant: { kind: 'enum', values: ['primary', 'secondary', 'outline'], default: 'primary' },
      },
    },
  },
  Hero: {
    eyebrow: { kind: 'string', max: 80, default: 'AI-Powered PTE Preparation' },
    title: { kind: 'string', max: 220, default: 'Score 79+ Faster with Smart Practice' },
    subtitle: { kind: 'string', max: 1200, default: '' },
    primaryLabel: { kind: 'string', max: 80, default: 'Start Free Practice' },
    primaryUrl: { kind: 'url', max: 2048, default: '/signup' },
    secondaryLabel: { kind: 'string', max: 80, default: '' },
    secondaryUrl: { kind: 'url', max: 2048, default: '' },
    imageUrl: { kind: 'url', max: 2048, default: '' },
    imageAlt: { kind: 'string', max: 240, default: '' },
    layout: { kind: 'enum', values: ['split', 'centered'], default: 'split' },
    theme: { kind: 'enum', values: ['ocean', 'indigo', 'emerald', 'slate', 'custom'], default: 'ocean' },
    accentColor: { kind: 'color', default: '#0e7490' },
  },
  FeatureGrid: {
    heading: { kind: 'string', max: 180, default: '' },
    columns: { kind: 'enum', values: ['2', '3', '4'], default: '3' },
    items: {
      kind: 'array',
      maxItems: 12,
      fields: {
        badge: { kind: 'string', max: 32, default: '' },
        title: { kind: 'string', max: 120, default: 'Feature' },
        description: { kind: 'string', max: 500, default: '' },
        linkLabel: { kind: 'string', max: 60, default: '' },
        linkUrl: { kind: 'url', max: 2048, default: '' },
      },
    },
  },
  StatsBar: {
    surface: { kind: 'enum', values: ['light', 'brand', 'dark'], default: 'brand' },
    items: {
      kind: 'array',
      maxItems: 6,
      fields: {
        value: { kind: 'string', max: 40, default: '90+' },
        label: { kind: 'string', max: 80, default: 'Practice Modules' },
        sublabel: { kind: 'string', max: 120, default: '' },
      },
    },
  },
  FAQAccordion: {
    heading: { kind: 'string', max: 180, default: 'Frequently Asked Questions' },
    allowMultiple: { kind: 'boolean', default: false },
    items: {
      kind: 'array',
      maxItems: 20,
      fields: {
        question: { kind: 'string', max: 260, default: 'Question?' },
        answer: { kind: 'string', max: 2500, default: '' },
      },
    },
  },
  Testimonials: {
    heading: { kind: 'string', max: 180, default: 'Student Success Stories' },
    items: {
      kind: 'array',
      maxItems: 12,
      fields: {
        quote: { kind: 'string', max: 800, default: '' },
        author: { kind: 'string', max: 100, default: 'Student' },
        role: { kind: 'string', max: 120, default: 'PTE 84 Scorer' },
        scoreBadge: { kind: 'string', max: 32, default: '84/90' },
      },
    },
  },
  PricingCards: {
    heading: { kind: 'string', max: 180, default: 'Simple Study Plans' },
    items: {
      kind: 'array',
      maxItems: 4,
      fields: {
        name: { kind: 'string', max: 80, default: 'Pro Plan' },
        price: { kind: 'string', max: 40, default: '$29' },
        period: { kind: 'string', max: 40, default: '/month' },
        badge: { kind: 'string', max: 40, default: '' },
        highlighted: { kind: 'boolean', default: false },
        featuresText: { kind: 'string', max: 1200, default: '' },
        ctaLabel: { kind: 'string', max: 60, default: 'Choose Plan' },
        ctaUrl: { kind: 'url', max: 2048, default: '/pricing' },
      },
    },
  },
  CTABanner: {
    title: { kind: 'string', max: 200, default: 'Ready to Achieve Your Target PTE Score?' },
    description: { kind: 'string', max: 600, default: '' },
    buttonLabel: { kind: 'string', max: 80, default: 'Get Started Free' },
    buttonUrl: { kind: 'url', max: 2048, default: '/signup' },
    secondaryLabel: { kind: 'string', max: 80, default: '' },
    secondaryUrl: { kind: 'url', max: 2048, default: '' },
    theme: { kind: 'enum', values: ['ocean', 'indigo', 'dark'], default: 'ocean' },
  },
};

function normalizeScalarValue(rawValue, spec) {
  if (rawValue === undefined || rawValue === null) {
    return spec.default;
  }

  switch (spec.kind) {
    case 'string': {
      if (typeof rawValue !== 'string' || rawValue.length > spec.max) return null;
      return rawValue;
    }
    case 'html': {
      if (typeof rawValue !== 'string' || rawValue.length > spec.max * 2) return null;
      const sanitized = sanitizeRichHtml(rawValue);
      return sanitized.length <= spec.max ? sanitized : sanitized.slice(0, spec.max);
    }
    case 'url': {
      if (typeof rawValue !== 'string' || rawValue.length > spec.max) return null;
      const cleaned = normalizePuckUrl(rawValue);
      if (rawValue.trim() && !cleaned) return null;
      return cleaned;
    }
    case 'enum': {
      const str = typeof rawValue === 'string' ? rawValue : String(rawValue);
      return spec.values.includes(str) ? str : null;
    }
    case 'boolean': {
      if (typeof rawValue !== 'boolean') return null;
      return rawValue;
    }
    case 'number': {
      const num = Number(rawValue);
      if (!Number.isFinite(num)) return null;
      return Math.round(Math.min(spec.max, Math.max(spec.min, num)));
    }
    case 'color': {
      if (typeof rawValue !== 'string') return null;
      const trimmed = rawValue.trim();
      if (!trimmed) return '';
      return HEX_COLOR_RE.test(trimmed) ? trimmed : null;
    }
    default:
      return null;
  }
}

function normalizeArrayField(rawList, spec) {
  if (rawList === undefined || rawList === null) return [];
  if (!Array.isArray(rawList) || rawList.length > spec.maxItems) return null;

  const normalizedItems = [];
  for (const rawItem of rawList) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
    const itemOut = {};
    for (const [subKey, subSpec] of Object.entries(spec.fields)) {
      const value = normalizeScalarValue(rawItem[subKey], subSpec);
      if (value === null) return null;
      itemOut[subKey] = value;
    }
    normalizedItems.push(itemOut);
  }
  return normalizedItems;
}

function normalizeBlockList(list, ctx, depth) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || depth > MAX_SLOT_DEPTH) return null;

  const out = [];
  for (const block of list) {
    if (ctx.blockCount >= MAX_TOTAL_BLOCKS) return null;
    const type = block?.type;
    const id = block?.props?.id;
    if (typeof type !== 'string' || !Object.hasOwn(PUCK_BLOCK_SCHEMAS, type)) return null;
    if (typeof id !== 'string' || !ID_RE.test(id) || ctx.ids.has(id)) return null;

    ctx.ids.add(id);
    ctx.blockCount += 1;

    const schema = PUCK_BLOCK_SCHEMAS[type];
    const rawProps = block.props || {};
    const props = { id };

    for (const [fieldKey, spec] of Object.entries(schema)) {
      if (spec.kind === 'slot') {
        const slotList = normalizeBlockList(rawProps[fieldKey], ctx, depth + 1);
        if (!slotList || slotList.length > spec.maxItems) return null;
        props[fieldKey] = slotList;
      } else if (spec.kind === 'array') {
        const arrVal = normalizeArrayField(rawProps[fieldKey], spec);
        if (!arrVal) return null;
        props[fieldKey] = arrVal;
      } else {
        const val = normalizeScalarValue(rawProps[fieldKey], spec);
        if (val === null) return null;
        props[fieldKey] = val;
      }
    }

    const normalizedBlock = { type, props };
    if (block.readOnly && typeof block.readOnly === 'object' && !Array.isArray(block.readOnly)) {
      const cleanReadOnly = {};
      for (const [k, v] of Object.entries(block.readOnly)) {
        if (Object.hasOwn(schema, k) && typeof v === 'boolean') {
          cleanReadOnly[k] = v;
        }
      }
      if (Object.keys(cleanReadOnly).length) normalizedBlock.readOnly = cleanReadOnly;
    }
    out.push(normalizedBlock);
  }
  return out;
}

export function normalizePuckContent(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.content)) return null;

  const rootProps = {};
  const rawRootProps = data.root?.props && typeof data.root.props === 'object' ? data.root.props : {};
  for (const [key, spec] of Object.entries(ROOT_FIELDS)) {
    const val = normalizeScalarValue(rawRootProps[key], spec);
    if (val === null) return null;
    rootProps[key] = val;
  }
  for (const [key, spec] of Object.entries(BLOG_ROOT_FIELDS)) {
    if (!Object.hasOwn(rawRootProps, key)) continue;
    const val = normalizeScalarValue(rawRootProps[key], spec);
    if (val === null) return null;
    rootProps[key] = val.trim();
  }
  const seo = normalizePageSeo(rawRootProps.seo);
  if (!seo) return null;
  if (Object.keys(seo).length) rootProps.seo = seo;

  const ctx = { ids: new Set(), blockCount: 0 };
  const content = normalizeBlockList(data.content, ctx, 0);
  if (!content) return null;

  let zones;
  if (data.zones && typeof data.zones === 'object' && !Array.isArray(data.zones)) {
    zones = {};
    for (const [zoneKey, zoneList] of Object.entries(data.zones)) {
      if (typeof zoneKey !== 'string' || !/^[\w-]{1,128}:[\w-]{1,64}$/.test(zoneKey)) continue;
      const normalizedZone = normalizeBlockList(zoneList, ctx, 1);
      if (!normalizedZone) return null;
      if (normalizedZone.length) zones[zoneKey] = normalizedZone;
    }
  }

  return {
    root: { props: rootProps },
    content,
    ...(zones && Object.keys(zones).length ? { zones } : {}),
  };
}

export function countPuckBlocks(data) {
  let count = 0;
  const walk = (items) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      count += 1;
      const props = item?.props;
      if (props && typeof props === 'object') {
        for (const val of Object.values(props)) {
          if (Array.isArray(val) && val.some((v) => v && typeof v === 'object' && typeof v.type === 'string')) {
            walk(val);
          }
        }
      }
    }
  };
  walk(data?.content);
  if (data?.zones && typeof data.zones === 'object') {
    for (const zoneList of Object.values(data.zones)) walk(zoneList);
  }
  return count;
}
