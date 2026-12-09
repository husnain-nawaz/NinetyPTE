import { BLOG_POST_CATEGORIES, DEFAULT_BLOG_CATEGORY } from '../../../backend/shared/blogPages.js';
import { puckComponents } from './puckBlocks';

export const puckConfig = {
  categories: {
    layout: {
      title: 'Layout & Containers',
      defaultExpanded: true,
      components: ['Section', 'Columns', 'Card', 'Spacer'],
    },
    typography: {
      title: 'Typography & Content',
      defaultExpanded: true,
      components: ['Heading', 'RichText', 'Paragraph', 'Callout'],
    },
    media: {
      title: 'Media & Buttons',
      defaultExpanded: true,
      components: ['Image', 'Video', 'ButtonGroup', 'Button'],
    },
    marketing: {
      title: 'Marketing & PTE Sections',
      defaultExpanded: true,
      components: ['Hero', 'FeatureGrid', 'StatsBar', 'FAQAccordion', 'Testimonials', 'PricingCards', 'CTABanner'],
    },
  },
  root: {
    fields: {
      pageTitle: { type: 'text', label: 'Page Label (internal note)' },
      maxWidth: {
        type: 'select',
        label: 'Container Max Width',
        options: [
          { label: 'Standard (max-w-5xl)', value: 'max-w-5xl' },
          { label: 'Wide (max-w-6xl)', value: 'max-w-6xl' },
          { label: 'Extra Wide (max-w-7xl)', value: 'max-w-7xl' },
          { label: 'Full Width', value: 'full' },
        ],
      },
      surface: {
        type: 'select',
        label: 'Canvas Surface',
        options: [
          { label: 'Default Clean', value: 'default' },
          { label: 'Soft Gray Tint', value: 'soft' },
          { label: 'Brand Azure Tint', value: 'brand' },
          { label: 'Dark Contrast', value: 'dark' },
        ],
      },
      paddingY: {
        type: 'radio',
        label: 'Vertical Spacing',
        options: [
          { label: 'Compact', value: 'compact' },
          { label: 'Normal', value: 'normal' },
          { label: 'Spacious', value: 'spacious' },
        ],
      },
    },
    defaultProps: {
      pageTitle: '',
      seo: {},
      maxWidth: 'max-w-6xl',
      surface: 'default',
      paddingY: 'normal',
    },
    render: ({ children, maxWidth = 'max-w-6xl', surface = 'default', paddingY = 'normal' }) => {
      const widthClass = maxWidth === 'full' ? 'w-full' : `mx-auto ${maxWidth}`;
      const surfaceClass =
        surface === 'dark'
          ? 'bg-slate-950 text-white'
          : surface === 'brand'
            ? 'bg-cyan-50/40 text-slate-900 dark:bg-cyan-950/20 dark:text-zinc-100'
            : surface === 'soft'
              ? 'bg-slate-50/70 text-slate-900 dark:bg-zinc-950/60 dark:text-zinc-100'
              : 'text-slate-900 dark:text-zinc-100';
      const padClass = paddingY === 'compact' ? 'py-4' : paddingY === 'spacious' ? 'py-12' : 'py-8';

      return (
        <div data-puck-content className={surfaceClass}>
          <div className={`${widthClass} space-y-6 px-5 sm:px-8 ${padClass}`}>
            {children}
          </div>
        </div>
      );
    },
  },
  components: puckComponents,
};
export const blogPuckConfig = {
  ...puckConfig,
  root: {
    ...puckConfig.root,
    fields: {
      ...puckConfig.root.fields,
      pageTitle: { type: 'text', label: 'Post title' },
      blogExcerpt: { type: 'textarea', label: 'Excerpt' },
      blogAuthor: { type: 'text', label: 'Author' },
      blogCategory: { type: 'select', label: 'Category', options: BLOG_POST_CATEGORIES.map((category) => ({ label: category, value: category })) },
      blogCover: { type: 'text', label: 'Cover image URL' },
    },
    defaultProps: {
      ...puckConfig.root.defaultProps,
      blogExcerpt: '',
      blogAuthor: '',
      blogCategory: DEFAULT_BLOG_CATEGORY,
      blogCover: '',
    },
  },
};
