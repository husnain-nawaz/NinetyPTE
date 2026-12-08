import { normalizePuckUrl } from '../../../backend/shared/puckContent.js';

const buttonClass = 'inline-flex rounded-xl bg-cyan-700 px-5 py-3 font-bold text-white hover:bg-cyan-800';

export const puckConfig = {
  root: {
    render: ({ children }) => (
      <div className="mx-auto max-w-5xl space-y-5 px-5 py-8 text-slate-900 sm:px-8">
        {children}
      </div>
    ),
  },
  components: {
    Heading: {
      fields: { text: { type: 'text', label: 'Heading' } },
      defaultProps: { text: 'Section heading' },
      render: ({ text }) => <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{text}</h2>,
    },
    Paragraph: {
      fields: { text: { type: 'textarea', label: 'Text' } },
      defaultProps: { text: 'Add your text here.' },
      render: ({ text }) => <p className="whitespace-pre-wrap text-base leading-relaxed">{text}</p>,
    },
    Image: {
      fields: {
        url: { type: 'text', label: 'Image URL' },
        alt: { type: 'text', label: 'Alternative text' },
      },
      defaultProps: { url: '', alt: '' },
      render: ({ url, alt, puck }) => {
        const src = normalizePuckUrl(url);
        if (src) return <img src={src} alt={alt} loading="lazy" className="h-auto max-w-full rounded-xl" />;
        return puck.isEditing ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm">Enter an image URL</div>
        ) : null;
      },
    },
    Button: {
      fields: {
        label: { type: 'text', label: 'Button text' },
        url: { type: 'text', label: 'Destination URL' },
      },
      defaultProps: { label: 'Learn more', url: '/about-us' },
      render: ({ label, url, puck }) => {
        const href = normalizePuckUrl(url);
        if (puck.isEditing) return <span className={buttonClass}>{label}</span>;
        return href && label ? <a href={href} className={buttonClass}>{label}</a> : null;
      },
    },
  },
};
