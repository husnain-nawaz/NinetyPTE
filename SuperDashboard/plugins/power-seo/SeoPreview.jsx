import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Globe2, Image, Monitor, Search, Share2, Smartphone, Tablet } from 'lucide-react';
import { generateOgPreview, generateSerpPreview, generateTwitterPreview, truncateAtPixelWidth } from '@power-seo/preview';
import PublicPagePreview from './PublicPagePreview';
import { CARD, MUTED } from './seoStyles';

const DEVICES = {
  desktop: { label: 'Desktop', Icon: Monitor, width: 1440, height: 900, snippet: 'max-w-full' },
  tablet: { label: 'Tablet', Icon: Tablet, width: 820, height: 1080, snippet: 'max-w-md' },
  mobile: { label: 'Mobile', Icon: Smartphone, width: 390, height: 844, snippet: 'max-w-[21rem]' },
};

const MODES = [
  { id: 'search', label: 'Search result', Icon: Search },
  { id: 'social', label: 'Social card', Icon: Share2 },
  { id: 'page', label: 'Live page', Icon: Globe2 },
];

function DeviceFrame({ device, path, draft }) {
  const stage = useRef(null);
  const [width, setWidth] = useState(0);
  const [result, setResult] = useState(null);
  const handleReady = useCallback(() => setResult({ ready: true }), []);
  const handleError = useCallback((error) => setResult({ error }), []);

  useLayoutEffect(() => {
    const element = stage.current;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    setWidth(element.clientWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(width / device.width, 560 / device.height, 1);
  return (
    <div ref={stage} className="min-w-0 space-y-2 text-center">
      <div className="relative mx-auto overflow-hidden rounded-lg border border-slate-300 bg-white ring-1 ring-slate-950/5 dark:border-zinc-700" style={{ width: scale * device.width, height: scale * device.height }}>
        <PublicPagePreview path={path} draft={draft} onReady={handleReady} onError={handleError} visible
          style={{ width: device.width, height: device.height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
        {!result && <div role="status" className="absolute inset-0 grid place-items-center bg-white text-sm font-semibold text-slate-600 dark:bg-zinc-950 dark:text-zinc-300">Loading page preview…</div>}
        {result?.error && <div role="alert" className="absolute inset-0 grid place-items-center bg-white p-3 text-sm font-semibold text-rose-700 dark:bg-zinc-950 dark:text-rose-300">{result.error}</div>}
      </div>
      <p className="text-xs font-medium tabular-nums text-slate-500 dark:text-zinc-400">{device.width} × {device.height} px viewport</p>
    </div>
  );
}

function SearchPreview({ head, device }) {
  const url = new URL(head.canonicalUrl);
  const snippet = generateSerpPreview({ title: head.title, description: head.description, url: head.canonicalUrl });
  const narrow = device.width < 600;
  const title = narrow ? truncateAtPixelWidth(head.title, device.width - 48) : { text: snippet.title, truncated: snippet.titleTruncated };
  return (
    <div className={`mx-auto w-full ${device.snippet} rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm dark:border-zinc-700 dark:bg-zinc-900`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-teal-50 text-sm font-black text-teal-800 dark:bg-teal-950 dark:text-teal-200">N</span>
        <div className="min-w-0">
          <p className="text-xs font-semibold">NinetyPTE</p>
          <p title={head.canonicalUrl} className="truncate text-[11px] text-slate-500 dark:text-zinc-400">{url.host}{url.pathname === '/' ? '' : ` › ${url.pathname.slice(1).replaceAll('/', ' › ')}`}</p>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 break-words text-base font-semibold leading-snug text-indigo-700 dark:text-indigo-300">{title.text}</p>
      {!head.robots.includes('nosnippet') && <p className="mt-1 line-clamp-3 break-words text-xs leading-relaxed text-slate-600 dark:text-zinc-300">{snippet.description}</p>}
      <p className="mt-3 text-xs text-slate-500 dark:text-zinc-400">Title {Math.round(snippet.titleValidation.pixelWidth)} px · Description {Math.round(snippet.descriptionValidation.pixelWidth)} px{title.truncated || snippet.descriptionTruncated ? ' · Truncated in preview' : ''}</p>
    </div>
  );
}

function SocialPreview({ head, device }) {
  const [network, setNetwork] = useState('social');
  const [failedImage, setFailedImage] = useState('');
  const [dimensions, setDimensions] = useState(null);
  const card = head[network];
  const image = card.image ? { url: card.image, ...(dimensions?.url === card.image ? dimensions : {}) } : undefined;
  const preview = network === 'social'
    ? generateOgPreview({ title: card.title, description: card.description, image, url: head.canonicalUrl, siteName: 'NinetyPTE' })
    : generateTwitterPreview({ title: card.title, description: card.description, image, cardType: image ? 'summary_large_image' : 'summary' });
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Social card format" className="flex flex-wrap justify-center gap-1.5">
        {[['social', 'Open Graph'], ['twitter', 'X card']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setNetwork(id)} aria-pressed={network === id}
            className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 aria-pressed:border-teal-500 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-500 dark:border-zinc-700 dark:text-zinc-300 dark:aria-pressed:bg-teal-950 dark:aria-pressed:text-teal-200">{label}</button>
        ))}
      </div>
      <div className={`mx-auto w-full ${device.snippet} overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900`}>
        {card.image && failedImage !== card.image ? (
          <img src={card.image} alt="" referrerPolicy="no-referrer" className="aspect-[1.91] w-full object-cover" onError={() => setFailedImage(card.image)}
            onLoad={({ currentTarget }) => setDimensions({ url: card.image, width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })} />
        ) : (
          <div className="flex min-h-20 items-center justify-center gap-2 bg-slate-100 px-3 text-xs font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
            <Image aria-hidden="true" className="size-4" /> {card.image ? 'Image unavailable' : 'No social image set'}
          </div>
        )}
        <div className="space-y-1 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-zinc-400">{new URL(head.canonicalUrl).host}</p>
          <p className="line-clamp-2 break-words text-sm font-bold">{preview.title}</p>
          <p className="line-clamp-2 break-words text-xs leading-relaxed text-slate-600 dark:text-zinc-300">{preview.description}</p>
          {preview.image?.message && <p className="text-xs text-amber-800 dark:text-amber-300">{preview.image.message}</p>}
        </div>
      </div>
    </div>
  );
}

export default function SeoPreview({ mode, onMode, head, page, revision }) {
  const [size, setSize] = useState('desktop');
  const device = DEVICES[size];
  const draft = page.status !== 'published';
  return (
    <section aria-labelledby="seo-preview-title" className={`${CARD} self-start overflow-hidden`}>
      <div className="px-4 pt-4 sm:px-5"><h2 id="seo-preview-title" className="text-base font-extrabold tracking-tight">Preview</h2></div>
      <div role="group" aria-label="Preview format" className="mt-2 flex flex-wrap gap-1 border-b border-slate-200 px-3 pb-2 dark:border-zinc-800 sm:px-4">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-500 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:aria-pressed:bg-teal-950/60 dark:aria-pressed:text-teal-200">
            <Icon aria-hidden="true" className="size-4" /> {id === 'page' && draft ? 'Draft page' : label}
          </button>
        ))}
      </div>
      <div className="space-y-4 bg-slate-50/80 p-4 dark:bg-zinc-950/60 sm:p-5">
        <div role="group" aria-label="Preview device" className="mx-auto flex w-fit flex-wrap justify-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
          {Object.entries(DEVICES).map(([id, { Icon, label }]) => (
            <button key={id} type="button" aria-pressed={size === id} onClick={() => setSize(id)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm focus-visible:outline-2 focus-visible:outline-teal-500 dark:text-zinc-300 dark:aria-pressed:bg-zinc-800 dark:aria-pressed:text-teal-300">
              <Icon aria-hidden="true" className="size-3.5" /> {label}
            </button>
          ))}
        </div>
        {mode === 'search' && <SearchPreview head={head} device={device} />}
        {mode === 'social' && <SocialPreview head={head} device={device} />}
        {mode === 'page' && (draft && !page.canEditContent ? <p className={MUTED}>Draft content requires access to the page editor.</p>
          : <DeviceFrame key={revision} path={page.path} device={device} draft={draft} />)}
        {mode === 'search' && head.robots.startsWith('noindex') && <p role="status" className="text-center text-xs font-semibold text-amber-800 dark:text-amber-300">Search indexing is disabled.</p>}
      </div>
    </section>
  );
}
