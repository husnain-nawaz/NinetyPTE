import { isValidElement } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  Lightbulb,
} from 'lucide-react';
import { normalizePuckUrl, sanitizeRichHtml } from '../../../backend/shared/puckContent.js';
import FaqAccordionBlock from './FaqAccordionBlock';
import { createColorPickerField, createMediaPickerField } from './puckFields';

const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const JUSTIFY_CLASSES = {
  left: 'justify-start',
  center: 'justify-center',
  right: 'justify-end',
};

const BUTTON_VARIANTS = {
  primary: 'bg-cyan-700 text-white hover:bg-cyan-800 shadow-xs',
  secondary: 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-zinc-100 dark:text-slate-900 dark:hover:bg-white',
  outline: 'border border-cyan-700 text-cyan-800 hover:bg-cyan-50 dark:border-cyan-400 dark:text-cyan-300 dark:hover:bg-cyan-950/50',
};

const BUTTON_SIZES = {
  sm: 'px-4 py-2 text-xs rounded-lg',
  md: 'px-5 py-2.5 text-sm rounded-xl',
  lg: 'px-6 py-3.5 text-base rounded-xl',
};

function renderSafeLink({ label, url, className, isEditing, openInNewTab }) {
  const href = normalizePuckUrl(url);
  if (isEditing) {
    return <span className={`inline-flex items-center justify-center font-bold transition ${className}`}>{label || 'Button'}</span>;
  }
  if (!href || !label) return null;
  const external = openInNewTab || /^https:\/\//i.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={`inline-flex items-center justify-center font-bold transition ${className}`}
    >
      {label}
    </a>
  );
}

function resolveSafeVideoEmbed(rawUrl) {
  const safeUrl = normalizePuckUrl(rawUrl);
  if (!safeUrl) return null;

  try {
    if (safeUrl.startsWith('https://')) {
      const parsed = new URL(safeUrl);
      const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtube.com' || host === 'm.youtube.com') {
        const videoId = parsed.searchParams.get('v') || /^\/(?:embed|shorts)\/([a-zA-Z0-9_-]{6,20})/.exec(parsed.pathname)?.[1];
        if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
          return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${videoId}` };
        }
      }
      if (host === 'youtu.be') {
        const videoId = /^\/([a-zA-Z0-9_-]{6,20})/.exec(parsed.pathname)?.[1];
        if (videoId) {
          return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${videoId}` };
        }
      }
      if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const videoId = /(?:\/video)?\/(\d{5,14})/.exec(parsed.pathname)?.[1];
        if (videoId) {
          return { kind: 'iframe', src: `https://player.vimeo.com/video/${videoId}` };
        }
      }
    }
  } catch {
    return null;
  }

  return { kind: 'video', src: safeUrl };
}

const CALLOUT_STYLES = {
  info: {
    box: 'border-cyan-200 bg-cyan-50/80 text-cyan-950 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-100',
    Icon: Info,
    iconColor: 'text-cyan-700 dark:text-cyan-300',
  },
  tip: {
    box: 'border-indigo-200 bg-indigo-50/80 text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-100',
    Icon: Lightbulb,
    iconColor: 'text-indigo-600 dark:text-indigo-300',
  },
  success: {
    box: 'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100',
    Icon: CheckCircle2,
    iconColor: 'text-emerald-600 dark:text-emerald-300',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
    Icon: AlertTriangle,
    iconColor: 'text-amber-600 dark:text-amber-300',
  },
};

export const puckComponents = {
  Section: {
    label: 'Section Container',
    fields: {
      anchorId: { type: 'text', label: 'Section Anchor ID (optional)' },
      background: {
        type: 'select',
        label: 'Background',
        options: [
          { label: 'Transparent', value: 'transparent' },
          { label: 'Subtle Surface', value: 'subtle' },
          { label: 'Brand Tint', value: 'brand' },
          { label: 'Dark Slate', value: 'dark' },
          { label: 'Custom Color', value: 'custom' },
        ],
      },
      customBg: createColorPickerField({ label: 'Custom Background' }),
      maxWidth: {
        type: 'select',
        label: 'Inner Width',
        options: [
          { label: 'Inherit Page Width', value: 'inherit' },
          { label: 'Narrow (max-w-4xl)', value: 'max-w-4xl' },
          { label: 'Medium (max-w-5xl)', value: 'max-w-5xl' },
          { label: 'Wide (max-w-6xl)', value: 'max-w-6xl' },
          { label: 'Full Bleed', value: 'full' },
        ],
      },
      padding: {
        type: 'radio',
        label: 'Vertical Padding',
        options: [
          { label: 'Compact', value: 'sm' },
          { label: 'Medium', value: 'md' },
          { label: 'Large', value: 'lg' },
        ],
      },
      rounded: {
        type: 'radio',
        label: 'Rounded Corners',
        options: [
          { label: 'Yes', value: true },
          { label: 'No', value: false },
        ],
      },
      content: { type: 'slot', label: 'Section Content' },
    },
    resolveFields: (data, { fields }) => {
      if (data.props.background === 'custom') return fields;
      const { customBg: _ignored, ...rest } = fields;
      return rest;
    },
    defaultProps: {
      anchorId: '',
      background: 'subtle',
      customBg: '',
      maxWidth: 'inherit',
      padding: 'md',
      rounded: true,
      content: [],
    },
    render: ({ anchorId, background, customBg, maxWidth, padding, rounded, content: ContentSlot }) => {
      const bgMap = {
        transparent: '',
        subtle: 'border border-slate-200/80 bg-slate-50/80 dark:border-zinc-800 dark:bg-zinc-900/60',
        brand: 'border border-cyan-200/70 bg-linear-to-br from-cyan-50 via-white to-sky-50 dark:border-cyan-900/60 dark:from-cyan-950/50 dark:via-zinc-900 dark:to-slate-900',
        dark: 'bg-slate-900 text-white dark:bg-zinc-950',
        custom: 'border border-slate-200/70 dark:border-zinc-800',
      };
      const padMap = {
        sm: 'px-4 py-5 sm:px-6',
        md: 'px-5 py-8 sm:px-8',
        lg: 'px-6 py-12 sm:px-10',
      };
      const widthClass = maxWidth === 'inherit' ? 'w-full' : maxWidth === 'full' ? 'w-full' : `mx-auto ${maxWidth}`;
      const cleanId = String(anchorId || '').replace(/[^a-zA-Z0-9_-]/g, '') || undefined;
      return (
        <section
          id={cleanId}
          style={background === 'custom' && /^#[0-9a-f]{6}$/i.test(customBg || '') ? { backgroundColor: customBg } : undefined}
          className={`${bgMap[background] || bgMap.subtle} ${padMap[padding] || padMap.md} ${rounded ? 'rounded-2xl' : ''}`}
        >
          <div className={widthClass}>
            <ContentSlot className="space-y-4" />
          </div>
        </section>
      );
    },
  },

  Columns: {
    label: 'Columns Grid',
    fields: {
      columns: {
        type: 'radio',
        label: 'Columns',
        options: [
          { label: '2 Columns', value: '2' },
          { label: '3 Columns', value: '3' },
          { label: '4 Columns', value: '4' },
        ],
      },
      layout: {
        type: 'select',
        label: '2-Column Ratio',
        options: [
          { label: 'Equal (50 / 50)', value: 'equal' },
          { label: 'Wide Left (66 / 33)', value: 'wide-left' },
          { label: 'Wide Right (33 / 66)', value: 'wide-right' },
        ],
      },
      gap: {
        type: 'radio',
        label: 'Gap Size',
        options: [
          { label: 'Small', value: 'sm' },
          { label: 'Medium', value: 'md' },
          { label: 'Large', value: 'lg' },
        ],
      },
      verticalAlign: {
        type: 'radio',
        label: 'Vertical Align',
        options: [
          { label: 'Top', value: 'top' },
          { label: 'Center', value: 'center' },
          { label: 'Stretch', value: 'stretch' },
        ],
      },
      col1: { type: 'slot', label: 'Column 1' },
      col2: { type: 'slot', label: 'Column 2' },
      col3: { type: 'slot', label: 'Column 3' },
      col4: { type: 'slot', label: 'Column 4' },
    },
    resolveFields: (data, { fields }) => {
      const count = Number(data.props.columns) || 2;
      const next = { ...fields };
      if (count !== 2) delete next.layout;
      if (count < 3) delete next.col3;
      if (count < 4) delete next.col4;
      return next;
    },
    defaultProps: {
      columns: '2',
      layout: 'equal',
      gap: 'md',
      verticalAlign: 'stretch',
      col1: [],
      col2: [],
      col3: [],
      col4: [],
    },
    render: ({ columns, layout, gap, verticalAlign, col1: Col1, col2: Col2, col3: Col3, col4: Col4 }) => {
      const count = Number(columns) || 2;
      const gridClass =
        count === 4
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          : count === 3
            ? 'grid-cols-1 md:grid-cols-3'
            : layout === 'wide-left'
              ? 'grid-cols-1 md:grid-cols-[2fr_1fr]'
              : layout === 'wide-right'
                ? 'grid-cols-1 md:grid-cols-[1fr_2fr]'
                : 'grid-cols-1 md:grid-cols-2';
      const gapClass = gap === 'sm' ? 'gap-3' : gap === 'lg' ? 'gap-8' : 'gap-5';
      const alignClass = verticalAlign === 'center' ? 'items-center' : verticalAlign === 'top' ? 'items-start' : 'items-stretch';
      const slots = [Col1, Col2, ...(count >= 3 ? [Col3] : []), ...(count >= 4 ? [Col4] : [])];

      return (
        <div className={`grid ${gridClass} ${gapClass} ${alignClass}`}>
          {slots.map((SlotComp, index) => (
            <div key={index} className="min-w-0">
              <SlotComp className="space-y-4" />
            </div>
          ))}
        </div>
      );
    },
  },

  Card: {
    label: 'Card Container',
    fields: {
      badge: { type: 'text', label: 'Badge (optional)' },
      title: { type: 'text', label: 'Card Title', contentEditable: true },
      description: { type: 'textarea', label: 'Card Summary', contentEditable: true },
      variant: {
        type: 'select',
        label: 'Surface Style',
        options: [
          { label: 'Elevated White', value: 'elevated' },
          { label: 'Outlined', value: 'outlined' },
          { label: 'Soft Tinted', value: 'tinted' },
        ],
      },
      accent: createColorPickerField({ label: 'Accent Color' }),
      footer: { type: 'slot', label: 'Card Footer Slot' },
    },
    defaultProps: {
      badge: 'PTE Tip',
      title: 'Structured Study Card',
      description: 'Drop buttons, notes, or images into this card footer slot.',
      variant: 'elevated',
      accent: '#0e7490',
      footer: [],
    },
    render: ({ badge, title, description, variant, accent, footer: FooterSlot }) => {
      const styleMap = {
        elevated: 'border border-slate-200/80 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900',
        outlined: 'border-2 border-slate-200 bg-transparent dark:border-zinc-700',
        tinted: 'border border-slate-200/70 bg-slate-50/90 dark:border-zinc-800 dark:bg-zinc-900/70',
      };
      const accentHex = /^#[0-9a-f]{6}$/i.test(accent || '') ? accent : '#0e7490';
      return (
        <div className={`flex h-full flex-col justify-between rounded-2xl p-5 sm:p-6 ${styleMap[variant] || styleMap.elevated}`}>
          <div className="space-y-2.5">
            {badge && (
              <span
                style={{ backgroundColor: `${accentHex}18`, color: accentHex }}
                className="inline-flex rounded-full px-3 py-1 text-xs font-bold"
              >
                {badge}
              </span>
            )}
            <h3 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h3>
            {description && <p className="text-sm leading-relaxed text-slate-600 dark:text-zinc-300">{description}</p>}
          </div>
          <div className="mt-4 pt-2">
            <FooterSlot className="space-y-3" />
          </div>
        </div>
      );
    },
  },

  Spacer: {
    label: 'Spacer / Divider',
    fields: {
      height: { type: 'number', label: 'Height (px)', min: 8, max: 160, step: 4 },
      showDivider: {
        type: 'radio',
        label: 'Show Divider Line',
        options: [
          { label: 'Yes', value: true },
          { label: 'No', value: false },
        ],
      },
      dividerStyle: {
        type: 'radio',
        label: 'Line Style',
        options: [
          { label: 'Solid', value: 'solid' },
          { label: 'Dashed', value: 'dashed' },
        ],
      },
    },
    resolveFields: (data, { fields }) => {
      if (data.props.showDivider) return fields;
      const { dividerStyle: _ignored, ...rest } = fields;
      return rest;
    },
    defaultProps: {
      height: 32,
      showDivider: true,
      dividerStyle: 'solid',
    },
    render: ({ height, showDivider, dividerStyle }) => (
      <div style={{ height: `${Math.max(8, Math.min(160, Number(height) || 32))}px` }} className="flex items-center">
        {showDivider && (
          <hr
            className={`w-full border-t border-slate-200 dark:border-zinc-700 ${
              dividerStyle === 'dashed' ? 'border-dashed' : 'border-solid'
            }`}
          />
        )}
      </div>
    ),
  },

  Heading: {
    label: 'Heading',
    fields: {
      eyebrow: { type: 'text', label: 'Eyebrow Label (optional)' },
      text: { type: 'text', label: 'Heading Text', contentEditable: true },
      level: {
        type: 'select',
        label: 'HTML Heading Tag',
        options: [
          { label: 'H1 (Main Title)', value: 'h1' },
          { label: 'H2 (Section)', value: 'h2' },
          { label: 'H3 (Subsection)', value: 'h3' },
          { label: 'H4 (Small)', value: 'h4' },
        ],
      },
      align: {
        type: 'radio',
        label: 'Alignment',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ],
      },
      color: createColorPickerField({ label: 'Text Color' }),
    },
    defaultProps: {
      eyebrow: '',
      text: 'Section heading',
      level: 'h2',
      align: 'left',
      color: '',
    },
    render: ({ eyebrow, text, level, align, color }) => {
      const Tag = ['h1', 'h2', 'h3', 'h4'].includes(level) ? level : 'h2';
      const sizeMap = {
        h1: 'text-3xl font-black tracking-tight sm:text-5xl',
        h2: 'text-2xl font-extrabold tracking-tight sm:text-3xl',
        h3: 'text-xl font-bold tracking-tight sm:text-2xl',
        h4: 'text-lg font-bold tracking-tight',
      };
      const textColor = /^#[0-9a-f]{6}$/i.test(color || '') ? { color } : undefined;
      return (
        <div className={`space-y-1.5 ${ALIGN_CLASSES[align] || ALIGN_CLASSES.left}`}>
          {eyebrow && (
            <p className="text-xs font-extrabold tracking-wider text-cyan-700 uppercase dark:text-cyan-400">
              {eyebrow}
            </p>
          )}
          <Tag style={textColor} className={sizeMap[Tag]}>
            {text}
          </Tag>
        </div>
      );
    },
  },

  RichText: {
    label: 'Rich Text (Tiptap)',
    fields: {
      html: {
        type: 'richtext',
        label: 'Formatted Content',
        contentEditable: true,
        initialHeight: 180,
      },
      align: {
        type: 'radio',
        label: 'Block Alignment',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ],
      },
    },
    defaultProps: {
      html: '<p>Write formatted headings, lists, links, and study notes here.</p>',
      align: 'left',
    },
    render: ({ html, align }) => {
      const richClasses = [
        'space-y-3 text-base leading-relaxed text-slate-700 dark:text-zinc-200',
        '[&_h1]:text-3xl [&_h1]:font-extrabold [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold',
        '[&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5',
        '[&_blockquote]:border-l-4 [&_blockquote]:border-cyan-600 [&_blockquote]:pl-4 [&_blockquote]:italic',
        '[&_a]:font-semibold [&_a]:text-cyan-700 [&_a]:underline dark:[&_a]:text-cyan-400',
        '[&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm dark:[&_code]:bg-zinc-800',
        ALIGN_CLASSES[align] || ALIGN_CLASSES.left,
      ].join(' ');

      if (isValidElement(html)) {
        return <div className={richClasses}>{html}</div>;
      }

      const safeHtml = sanitizeRichHtml(typeof html === 'string' ? html : '');
      return <div className={richClasses} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
    },
  },

  Paragraph: {
    label: 'Paragraph',
    fields: {
      text: { type: 'textarea', label: 'Text', contentEditable: true },
      size: {
        type: 'radio',
        label: 'Font Size',
        options: [
          { label: 'Small', value: 'sm' },
          { label: 'Normal', value: 'base' },
          { label: 'Large', value: 'lg' },
        ],
      },
      align: {
        type: 'radio',
        label: 'Alignment',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ],
      },
      muted: {
        type: 'radio',
        label: 'Tone',
        options: [
          { label: 'Normal', value: false },
          { label: 'Muted', value: true },
        ],
      },
    },
    defaultProps: {
      text: 'Add your text here.',
      size: 'base',
      align: 'left',
      muted: false,
    },
    render: ({ text, size, align, muted }) => {
      const sizeClass = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-lg sm:text-xl' : 'text-base';
      const toneClass = muted ? 'text-slate-500 dark:text-zinc-400' : 'text-slate-700 dark:text-zinc-200';
      return (
        <p className={`whitespace-pre-wrap leading-relaxed ${sizeClass} ${toneClass} ${ALIGN_CLASSES[align] || ALIGN_CLASSES.left}`}>
          {text}
        </p>
      );
    },
  },

  Callout: {
    label: 'Callout / Notice',
    fields: {
      tone: {
        type: 'select',
        label: 'Alert Tone',
        options: [
          { label: 'Info', value: 'info' },
          { label: 'Exam Tip', value: 'tip' },
          { label: 'Success', value: 'success' },
          { label: 'Warning', value: 'warning' },
        ],
      },
      title: { type: 'text', label: 'Title', contentEditable: true },
      text: { type: 'textarea', label: 'Message', contentEditable: true },
    },
    defaultProps: {
      tone: 'info',
      title: 'Exam Strategy Note',
      text: 'Highlight key reminders or exam day rules clearly for students.',
    },
    render: ({ tone, title, text }) => {
      const style = CALLOUT_STYLES[tone] || CALLOUT_STYLES.info;
      const IconComp = style.Icon;
      return (
        <div className={`flex items-start gap-3.5 rounded-2xl border p-4 sm:p-5 ${style.box}`}>
          <IconComp className={`mt-0.5 size-5 shrink-0 ${style.iconColor}`} />
          <div className="min-w-0 space-y-1">
            {title && <p className="text-sm font-extrabold sm:text-base">{title}</p>}
            {text && <p className="text-sm leading-relaxed opacity-90">{text}</p>}
          </div>
        </div>
      );
    },
  },

  Image: {
    label: 'Image',
    fields: {
      url: createMediaPickerField({ label: 'Image Source', purpose: 'image' }),
      alt: { type: 'text', label: 'Alternative Text' },
      caption: { type: 'text', label: 'Caption (optional)' },
      rounded: {
        type: 'select',
        label: 'Corner Radius',
        options: [
          { label: 'None', value: 'none' },
          { label: 'Medium', value: 'lg' },
          { label: 'Rounded XL', value: 'xl' },
          { label: 'Extra Rounded', value: '2xl' },
          { label: 'Pill / Circle', value: 'full' },
        ],
      },
      aspect: {
        type: 'select',
        label: 'Aspect Ratio',
        options: [
          { label: 'Natural', value: 'auto' },
          { label: '16:9 Widescreen', value: '16/9' },
          { label: '4:3 Classic', value: '4/3' },
          { label: '1:1 Square', value: '1/1' },
        ],
      },
      linkUrl: { type: 'text', label: 'Optional Link URL' },
    },
    defaultProps: {
      url: '',
      alt: '',
      caption: '',
      rounded: 'xl',
      aspect: 'auto',
      linkUrl: '',
    },
    render: ({ url, alt, caption, rounded, aspect, linkUrl, puck }) => {
      const src = normalizePuckUrl(url);
      if (!src) {
        return puck.isEditing ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Select an image from File Manager or enter an image URL
          </div>
        ) : null;
      }

      const radiusClass =
        rounded === 'none'
          ? 'rounded-none'
          : rounded === 'lg'
            ? 'rounded-lg'
            : rounded === '2xl'
              ? 'rounded-2xl'
              : rounded === 'full'
                ? 'rounded-full'
                : 'rounded-xl';
      const aspectClass =
        aspect === '16/9'
          ? 'aspect-video w-full object-cover'
          : aspect === '4/3'
            ? 'aspect-4/3 w-full object-cover'
            : aspect === '1/1'
              ? 'aspect-square w-full object-cover'
              : 'h-auto max-w-full';

      const img = <img src={src} alt={alt || ''} loading="lazy" className={`${aspectClass} ${radiusClass}`} />;
      const safeLink = !puck.isEditing ? normalizePuckUrl(linkUrl || '') : '';
      return (
        <figure className="space-y-2">
          {safeLink ? (
            <a href={safeLink} className="inline-block max-w-full">
              {img}
            </a>
          ) : (
            img
          )}
          {caption && <figcaption className="text-xs font-medium text-slate-500 dark:text-zinc-400">{caption}</figcaption>}
        </figure>
      );
    },
  },

  Video: {
    label: 'Video / Embed',
    fields: {
      url: createMediaPickerField({
        label: 'Video URL or YouTube/Vimeo Link',
        purpose: 'video',
        placeholder: '/api/media/file/... or https://www.youtube.com/watch?v=...',
      }),
      title: { type: 'text', label: 'Video Accessible Title' },
      caption: { type: 'text', label: 'Caption (optional)' },
      aspect: {
        type: 'radio',
        label: 'Aspect Ratio',
        options: [
          { label: '16:9', value: '16/9' },
          { label: '4:3', value: '4/3' },
        ],
      },
    },
    defaultProps: {
      url: '',
      title: 'PTE Strategy Video',
      caption: '',
      aspect: '16/9',
    },
    render: ({ url, title, caption, aspect, puck }) => {
      const embed = resolveSafeVideoEmbed(url);
      if (!embed) {
        return puck.isEditing ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Select a File Manager video or enter an HTTPS YouTube / Vimeo URL
          </div>
        ) : null;
      }

      const ratioClass = aspect === '4/3' ? 'aspect-4/3' : 'aspect-video';
      return (
        <figure className="space-y-2">
          <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm dark:border-zinc-800 ${ratioClass}`}>
            {embed.kind === 'iframe' ? (
              <iframe
                src={embed.src}
                title={title || 'Embedded video'}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <video controls playsInline preload="metadata" src={embed.src} className="h-full w-full object-cover" />
            )}
          </div>
          {caption && <figcaption className="text-xs font-medium text-slate-500 dark:text-zinc-400">{caption}</figcaption>}
        </figure>
      );
    },
  },

  Button: {
    label: 'Button',
    fields: {
      label: { type: 'text', label: 'Button Text' },
      url: { type: 'text', label: 'Destination URL' },
      variant: {
        type: 'select',
        label: 'Style',
        options: [
          { label: 'Primary (Cyan)', value: 'primary' },
          { label: 'Secondary (Dark)', value: 'secondary' },
          { label: 'Outline', value: 'outline' },
        ],
      },
      size: {
        type: 'radio',
        label: 'Size',
        options: [
          { label: 'Small', value: 'sm' },
          { label: 'Medium', value: 'md' },
          { label: 'Large', value: 'lg' },
        ],
      },
      align: {
        type: 'radio',
        label: 'Alignment',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ],
      },
      openInNewTab: {
        type: 'radio',
        label: 'Open in New Tab',
        options: [
          { label: 'No', value: false },
          { label: 'Yes', value: true },
        ],
      },
    },
    defaultProps: {
      label: 'Learn more',
      url: '/about-us',
      variant: 'primary',
      size: 'md',
      align: 'left',
      openInNewTab: false,
    },
    render: ({ label, url, variant, size, align, openInNewTab, puck }) => (
      <div className={`flex ${JUSTIFY_CLASSES[align] || JUSTIFY_CLASSES.left}`}>
        {renderSafeLink({
          label,
          url,
          openInNewTab,
          isEditing: puck.isEditing,
          className: `${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${BUTTON_SIZES[size] || BUTTON_SIZES.md}`,
        })}
      </div>
    ),
  },

  ButtonGroup: {
    label: 'Button Row',
    fields: {
      align: {
        type: 'radio',
        label: 'Alignment',
        options: [
          { label: 'Left', value: 'left' },
          { label: 'Center', value: 'center' },
          { label: 'Right', value: 'right' },
        ],
      },
      buttons: {
        type: 'array',
        label: 'Buttons',
        max: 6,
        defaultItemProps: { label: 'Start Practice', url: '/signup', variant: 'primary' },
        getItemSummary: (item) => item.label || 'Button',
        arrayFields: {
          label: { type: 'text', label: 'Label' },
          url: { type: 'text', label: 'URL' },
          variant: {
            type: 'select',
            label: 'Variant',
            options: [
              { label: 'Primary', value: 'primary' },
              { label: 'Secondary', value: 'secondary' },
              { label: 'Outline', value: 'outline' },
            ],
          },
        },
      },
    },
    defaultProps: {
      align: 'left',
      buttons: [
        { label: 'Start Free Practice', url: '/signup', variant: 'primary' },
        { label: 'View Pricing', url: '/pricing', variant: 'outline' },
      ],
    },
    render: ({ align, buttons = [], puck }) => (
      <div className={`flex flex-wrap gap-3 ${JUSTIFY_CLASSES[align] || JUSTIFY_CLASSES.left}`}>
        {(buttons || []).map((btn, idx) => (
          <div key={`${btn.label}-${idx}`}>
            {renderSafeLink({
              label: btn.label,
              url: btn.url,
              isEditing: puck.isEditing,
              className: `${BUTTON_VARIANTS[btn.variant] || BUTTON_VARIANTS.primary} ${BUTTON_SIZES.md}`,
            })}
          </div>
        ))}
      </div>
    ),
  },

  Hero: {
    label: 'Hero Banner',
    fields: {
      eyebrow: { type: 'text', label: 'Eyebrow Badge' },
      title: { type: 'text', label: 'Headline', contentEditable: true },
      subtitle: { type: 'textarea', label: 'Subtitle', contentEditable: true },
      primaryLabel: { type: 'text', label: 'Primary Button Label' },
      primaryUrl: { type: 'text', label: 'Primary Button URL' },
      secondaryLabel: { type: 'text', label: 'Secondary Button Label' },
      secondaryUrl: { type: 'text', label: 'Secondary Button URL' },
      imageUrl: createMediaPickerField({ label: 'Right / Hero Image', purpose: 'image' }),
      imageAlt: { type: 'text', label: 'Image Alt Text' },
      layout: {
        type: 'radio',
        label: 'Layout',
        options: [
          { label: 'Split', value: 'split' },
          { label: 'Centered', value: 'centered' },
        ],
      },
      theme: {
        type: 'select',
        label: 'Color Theme',
        options: [
          { label: 'Ocean Cyan', value: 'ocean' },
          { label: 'Indigo Gradient', value: 'indigo' },
          { label: 'Emerald', value: 'emerald' },
          { label: 'Dark Slate', value: 'slate' },
          { label: 'Custom Color', value: 'custom' },
        ],
      },
      accentColor: createColorPickerField({ label: 'Custom Background Color' }),
    },
    resolveFields: (data, { fields }) => {
      const next = { ...fields };
      if (data.props.theme !== 'custom') delete next.accentColor;
      return next;
    },
    defaultProps: {
      eyebrow: 'AI-Powered PTE Preparation',
      title: 'Achieve 79+ in PTE with Real-Time AI Scoring',
      subtitle: 'Practice Speaking, Writing, Reading, and Listening with instant examiner feedback and full-length mock tests.',
      primaryLabel: 'Start Free Practice',
      primaryUrl: '/signup',
      secondaryLabel: 'Explore Mock Tests',
      secondaryUrl: '/mock-tests',
      imageUrl: '',
      imageAlt: 'NinetyPTE study dashboard preview',
      layout: 'split',
      theme: 'ocean',
      accentColor: '#0e7490',
    },
    render: ({
      eyebrow,
      title,
      subtitle,
      primaryLabel,
      primaryUrl,
      secondaryLabel,
      secondaryUrl,
      imageUrl,
      imageAlt,
      layout,
      theme,
      accentColor,
      puck,
    }) => {
      const themeClasses = {
        ocean: 'bg-linear-to-br from-[#0d4f73] via-[#0e7490] to-[#0284c7] text-white',
        indigo: 'bg-linear-to-br from-[#3730a3] via-[#4f46e5] to-[#7c3aed] text-white',
        emerald: 'bg-linear-to-br from-[#064e3b] via-[#047857] to-[#0d9488] text-white',
        slate: 'bg-linear-to-br from-slate-900 via-slate-800 to-zinc-900 text-white',
        custom: 'text-white',
      };
      const cleanImg = normalizePuckUrl(imageUrl || '');
      const isCentered = layout === 'centered' || !cleanImg;
      const customStyle = theme === 'custom' && /^#[0-9a-f]{6}$/i.test(accentColor || '') ? { backgroundColor: accentColor } : undefined;

      return (
        <section style={customStyle} className={`overflow-hidden rounded-3xl p-6 shadow-md sm:p-10 ${themeClasses[theme] || themeClasses.ocean}`}>
          <div className={isCentered ? 'mx-auto max-w-3xl space-y-5 text-center' : 'grid items-center gap-8 md:grid-cols-2'}>
            <div className="space-y-4">
              {eyebrow && (
                <span className="inline-flex rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-white uppercase backdrop-blur-xs">
                  {eyebrow}
                </span>
              )}
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">{title}</h1>
              {subtitle && <p className="text-sm leading-relaxed text-white/90 sm:text-base">{subtitle}</p>}
              <div className={`flex flex-wrap gap-3 pt-2 ${isCentered ? 'justify-center' : 'justify-start'}`}>
                {renderSafeLink({
                  label: primaryLabel,
                  url: primaryUrl,
                  isEditing: puck.isEditing,
                  className: 'rounded-xl bg-white px-5 py-3 text-sm text-slate-900 hover:bg-slate-100',
                })}
                {renderSafeLink({
                  label: secondaryLabel,
                  url: secondaryUrl,
                  isEditing: puck.isEditing,
                  className: 'rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm text-white hover:bg-white/20',
                })}
              </div>
            </div>
            {cleanImg && layout !== 'centered' && (
              <div className="overflow-hidden rounded-2xl border border-white/20 bg-white/10">
                <img src={cleanImg} alt={imageAlt || ''} loading="lazy" className="h-auto w-full object-cover" />
              </div>
            )}
          </div>
        </section>
      );
    },
  },

  FeatureGrid: {
    label: 'Feature Grid',
    fields: {
      heading: { type: 'text', label: 'Section Heading', contentEditable: true },
      columns: {
        type: 'radio',
        label: 'Grid Columns',
        options: [
          { label: '2', value: '2' },
          { label: '3', value: '3' },
          { label: '4', value: '4' },
        ],
      },
      items: {
        type: 'array',
        label: 'Feature Cards',
        max: 12,
        defaultItemProps: {
          badge: 'AI',
          title: 'Smart Feature',
          description: 'Explain the key benefit clearly.',
          linkLabel: '',
          linkUrl: '',
        },
        getItemSummary: (item) => item.title || 'Feature',
        arrayFields: {
          badge: { type: 'text', label: 'Short Badge / Tag' },
          title: { type: 'text', label: 'Title' },
          description: { type: 'textarea', label: 'Description' },
          linkLabel: { type: 'text', label: 'Link Label (optional)' },
          linkUrl: { type: 'text', label: 'Link URL (optional)' },
        },
      },
    },
    defaultProps: {
      heading: 'Why Students Choose NinetyPTE',
      columns: '3',
      items: [
        { badge: 'AI Scoring', title: 'Instant Exam Feedback', description: 'Check pronunciation, fluency, and grammar using real PTE scoring rubrics.', linkLabel: 'Try Speaking', linkUrl: '/pte-speaking-practice' },
        { badge: 'Mocks', title: 'Full & Sectional Mocks', description: 'Simulate test-day pacing with realistic question timings and score breakdowns.', linkLabel: 'Explore Mocks', linkUrl: '/mock-tests' },
        { badge: 'Analytics', title: 'Track Weak Areas', description: 'Spot recurring mistakes across Speaking, Writing, Reading, and Listening.', linkLabel: 'Get Started', linkUrl: '/signup' },
      ],
    },
    render: ({ heading, columns, items = [], puck }) => {
      const colsClass =
        columns === '4'
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          : columns === '2'
            ? 'grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-3';
      return (
        <div className="space-y-5">
          {heading && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{heading}</h2>}
          <div className={`grid gap-4 ${colsClass}`}>
            {(items || []).map((item, idx) => (
              <div
                key={`${item.title}-${idx}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-2">
                  {item.badge && (
                    <span className="inline-flex rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-bold text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300">
                      {item.badge}
                    </span>
                  )}
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{item.title}</h3>
                  {item.description && <p className="text-sm leading-relaxed text-slate-600 dark:text-zinc-300">{item.description}</p>}
                </div>
                {item.linkLabel && item.linkUrl && (
                  <div className="mt-4">
                    {renderSafeLink({
                      label: item.linkLabel,
                      url: item.linkUrl,
                      isEditing: puck.isEditing,
                      className: 'text-sm text-cyan-700 hover:text-cyan-800 dark:text-cyan-400',
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    },
  },

  StatsBar: {
    label: 'Stats / Metrics Bar',
    fields: {
      surface: {
        type: 'radio',
        label: 'Surface Style',
        options: [
          { label: 'Brand Accent', value: 'brand' },
          { label: 'Light Card', value: 'light' },
          { label: 'Dark Slate', value: 'dark' },
        ],
      },
      items: {
        type: 'array',
        label: 'Metrics',
        max: 6,
        defaultItemProps: { value: '90/90', label: 'PTE Target', sublabel: 'Updated daily' },
        getItemSummary: (item) => `${item.value || ''} ${item.label || ''}`.trim() || 'Metric',
        arrayFields: {
          value: { type: 'text', label: 'Metric Value' },
          label: { type: 'text', label: 'Label' },
          sublabel: { type: 'text', label: 'Sublabel (optional)' },
        },
      },
    },
    defaultProps: {
      surface: 'brand',
      items: [
        { value: '15,000+', label: 'Practice Questions', sublabel: 'Academic & Core' },
        { value: '98%', label: 'Scoring Accuracy', sublabel: 'Real-time AI feedback' },
        { value: '79+', label: 'Target Score Ready', sublabel: 'Structured plans' },
      ],
    },
    render: ({ surface, items = [] }) => {
      const boxClass =
        surface === 'dark'
          ? 'bg-slate-900 text-white'
          : surface === 'light'
            ? 'border border-slate-200 bg-white text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white'
            : 'bg-linear-to-r from-cyan-700 to-sky-700 text-white';
      return (
        <div className={`grid gap-5 rounded-2xl p-6 sm:grid-cols-3 ${boxClass}`}>
          {(items || []).map((item, idx) => (
            <div key={`${item.label}-${idx}`} className="text-center">
              <p className="text-3xl font-black tracking-tight">{item.value}</p>
              <p className="mt-1 text-sm font-bold opacity-95">{item.label}</p>
              {item.sublabel && <p className="text-xs opacity-75">{item.sublabel}</p>}
            </div>
          ))}
        </div>
      );
    },
  },

  FAQAccordion: {
    label: 'FAQ Accordion',
    fields: {
      heading: { type: 'text', label: 'Heading', contentEditable: true },
      allowMultiple: {
        type: 'radio',
        label: 'Allow Multiple Open',
        options: [
          { label: 'Single at a time', value: false },
          { label: 'Multiple open', value: true },
        ],
      },
      items: {
        type: 'array',
        label: 'Questions',
        max: 20,
        defaultItemProps: { question: 'How does AI scoring work?', answer: 'Responses are graded on PTE rubrics immediately.' },
        getItemSummary: (item) => item.question || 'FAQ item',
        arrayFields: {
          question: { type: 'text', label: 'Question' },
          answer: { type: 'textarea', label: 'Answer' },
        },
      },
    },
    defaultProps: {
      heading: 'Frequently Asked Questions',
      allowMultiple: false,
      items: [
        { question: 'How accurate is NinetyPTE AI scoring?', answer: 'Our scoring evaluates Content, Pronunciation, Oral Fluency, Grammar, Vocabulary, and Spelling aligned with official PTE rubrics.' },
        { question: 'Can I practice both PTE Academic and PTE Core?', answer: 'Yes — switch seamlessly between PTE Academic / UKVI and PTE Core tracks anytime.' },
      ],
    },
    render: ({ heading, allowMultiple, items, puck }) => (
      <FaqAccordionBlock heading={heading} allowMultiple={allowMultiple} items={items} isEditing={puck.isEditing} />
    ),
  },

  Testimonials: {
    label: 'Testimonials',
    fields: {
      heading: { type: 'text', label: 'Heading', contentEditable: true },
      items: {
        type: 'array',
        label: 'Student Reviews',
        max: 12,
        defaultItemProps: { quote: 'Great practice platform!', author: 'Amina K.', role: 'PTE Academic', scoreBadge: '86/90' },
        getItemSummary: (item) => item.author || 'Testimonial',
        arrayFields: {
          quote: { type: 'textarea', label: 'Quote' },
          author: { type: 'text', label: 'Student Name' },
          role: { type: 'text', label: 'Exam / Track' },
          scoreBadge: { type: 'text', label: 'Score Badge' },
        },
      },
    },
    defaultProps: {
      heading: 'Student Success Stories',
      items: [
        { quote: 'The real-time pronunciation breakdown helped me raise Speaking from 68 to 85 in three weeks.', author: 'Amina K.', role: 'PTE Academic', scoreBadge: '85/90' },
        { quote: 'Mock test pacing and AI essay feedback gave me complete confidence on exam day.', author: 'Rohan S.', role: 'PTE UKVI', scoreBadge: '82/90' },
      ],
    },
    render: ({ heading, items = [] }) => (
      <div className="space-y-5">
        {heading && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{heading}</h2>}
        <div className="grid gap-4 md:grid-cols-2">
          {(items || []).map((item, idx) => (
            <blockquote
              key={`${item.author}-${idx}`}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <p className="text-sm leading-relaxed text-slate-700 italic dark:text-zinc-200">“{item.quote}”</p>
              <footer className="mt-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">{item.author}</p>
                  {item.role && <p className="text-xs text-slate-500 dark:text-zinc-400">{item.role}</p>}
                </div>
                {item.scoreBadge && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {item.scoreBadge}
                  </span>
                )}
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    ),
  },

  PricingCards: {
    label: 'Pricing Plans',
    fields: {
      heading: { type: 'text', label: 'Heading', contentEditable: true },
      items: {
        type: 'array',
        label: 'Plan Tiers',
        max: 4,
        defaultItemProps: {
          name: 'VIP Pro',
          price: '$29',
          period: '/month',
          badge: 'Popular',
          highlighted: false,
          featuresText: 'Unlimited AI Scoring\nFull Mock Tests\nPronunciation Breakdown',
          ctaLabel: 'Choose Plan',
          ctaUrl: '/pricing',
        },
        getItemSummary: (item) => `${item.name || 'Plan'} ${item.price || ''}`.trim(),
        arrayFields: {
          name: { type: 'text', label: 'Plan Name' },
          price: { type: 'text', label: 'Price' },
          period: { type: 'text', label: 'Billing Period' },
          badge: { type: 'text', label: 'Badge (optional)' },
          highlighted: {
            type: 'radio',
            label: 'Highlighted Tier',
            options: [
              { label: 'Standard', value: false },
              { label: 'Featured', value: true },
            ],
          },
          featuresText: { type: 'textarea', label: 'Features (one per line)' },
          ctaLabel: { type: 'text', label: 'Button Label' },
          ctaUrl: { type: 'text', label: 'Button URL' },
        },
      },
    },
    defaultProps: {
      heading: 'Flexible Study Plans',
      items: [
        {
          name: 'Starter Free',
          price: '$0',
          period: '/forever',
          badge: '',
          highlighted: false,
          featuresText: 'Daily AI Practice Credits\nEssential Study Tools\nVocabulary & Templates',
          ctaLabel: 'Start Free',
          ctaUrl: '/signup',
        },
        {
          name: '90+ Premium',
          price: '$29',
          period: '/month',
          badge: 'Best Value',
          highlighted: true,
          featuresText: 'Unlimited Gemini AI Scoring\nFull Academic & Core Mock Tests\nWord-by-Word Pronunciation Feedback',
          ctaLabel: 'Upgrade Now',
          ctaUrl: '/pricing',
        },
      ],
    },
    render: ({ heading, items = [], puck }) => {
      const list = Array.isArray(items) ? items : [];
      const cols = list.length >= 3 ? 'md:grid-cols-3' : list.length === 2 ? 'md:grid-cols-2' : 'grid-cols-1';
      return (
        <div className="space-y-5">
          {heading && <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{heading}</h2>}
          <div className={`grid gap-5 ${cols}`}>
            {list.map((tier, idx) => {
              const features = String(tier.featuresText || '')
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean);
              return (
                <div
                  key={`${tier.name}-${idx}`}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    tier.highlighted
                      ? 'border-cyan-600 bg-cyan-50/40 shadow-md ring-2 ring-cyan-600/20 dark:border-cyan-500 dark:bg-cyan-950/25'
                      : 'border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold">{tier.name}</h3>
                      {tier.badge && (
                        <span className="rounded-full bg-cyan-700 px-2.5 py-0.5 text-xs font-bold text-white">{tier.badge}</span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-black">{tier.price}</span>
                      {tier.period && <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">{tier.period}</span>}
                    </div>
                    <ul className="space-y-2 pt-2 text-sm text-slate-700 dark:text-zinc-200">
                      {features.map((f, fIdx) => (
                        <li key={fIdx} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-6">
                    {renderSafeLink({
                      label: tier.ctaLabel || 'Choose Plan',
                      url: tier.ctaUrl || '/pricing',
                      isEditing: puck.isEditing,
                      className: `w-full ${tier.highlighted ? BUTTON_VARIANTS.primary : BUTTON_VARIANTS.outline} ${BUTTON_SIZES.md}`,
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    },
  },

  CTABanner: {
    label: 'CTA Banner',
    fields: {
      title: { type: 'text', label: 'Headline', contentEditable: true },
      description: { type: 'textarea', label: 'Description', contentEditable: true },
      buttonLabel: { type: 'text', label: 'Primary Button Label' },
      buttonUrl: { type: 'text', label: 'Primary Button URL' },
      secondaryLabel: { type: 'text', label: 'Secondary Button Label (optional)' },
      secondaryUrl: { type: 'text', label: 'Secondary Button URL (optional)' },
      theme: {
        type: 'radio',
        label: 'Banner Theme',
        options: [
          { label: 'Ocean', value: 'ocean' },
          { label: 'Indigo', value: 'indigo' },
          { label: 'Dark', value: 'dark' },
        ],
      },
    },
    defaultProps: {
      title: 'Ready to Achieve Your Target PTE Score?',
      description: 'Create your free account in 30 seconds and test our real-time Gemini AI feedback.',
      buttonLabel: 'Get Started Free',
      buttonUrl: '/signup',
      secondaryLabel: 'Book Exam Voucher',
      secondaryUrl: '/book-exam',
      theme: 'ocean',
    },
    render: ({ title, description, buttonLabel, buttonUrl, secondaryLabel, secondaryUrl, theme, puck }) => {
      const bg =
        theme === 'indigo'
          ? 'bg-linear-to-r from-indigo-700 to-violet-700'
          : theme === 'dark'
            ? 'bg-linear-to-r from-slate-900 to-zinc-800'
            : 'bg-linear-to-r from-cyan-800 to-sky-700';
      return (
        <section className={`flex flex-col items-start justify-between gap-5 rounded-3xl p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-8 ${bg}`}>
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
            {description && <p className="text-sm text-white/85 sm:text-base">{description}</p>}
          </div>
          <div className="flex flex-wrap gap-3">
            {renderSafeLink({
              label: buttonLabel,
              url: buttonUrl,
              isEditing: puck.isEditing,
              className: 'rounded-xl bg-white px-5 py-3 text-sm text-slate-900 hover:bg-slate-100',
            })}
            {renderSafeLink({
              label: secondaryLabel,
              url: secondaryUrl,
              isEditing: puck.isEditing,
              className: 'rounded-xl border border-white/40 px-5 py-3 text-sm text-white hover:bg-white/15',
            })}
          </div>
        </section>
      );
    },
  },
};
