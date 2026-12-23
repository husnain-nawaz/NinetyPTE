import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Globe2, Image, Monitor, PanelTop, Search, Share2, Smartphone, Tablet } from 'lucide-react';
import { generateOgPreview, generateSerpPreview, generateTwitterPreview, truncateAtPixelWidth } from '@power-seo/preview';
import { SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';
import BrowserTabPreview from './BrowserTabPreview';
import PublicPagePreview from './PublicPagePreview';
import { CARD, MUTED, TAB } from './seoStyles';

const DEVICES = {
  desktop: { label: 'Desktop', Icon: Monitor, width: 1440, height: 900, snippet: 'max-w-full' },
  tablet: { label: 'Tablet', Icon: Tablet, width: 820, height: 1080, snippet: 'max-w-md' },
  mobile: { label: 'Mobile', Icon: Smartphone, width: 390, height: 844, snippet: 'max-w-[21rem]' },
};

const MODES = [
  { id: 'search', label: 'Search result', Icon: Search },
  { id: 'browser', label: 'Browser tab', Icon: PanelTop },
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
      <div className="seo-preview-sheet mx-auto box-content overflow-hidden rounded-xl" style={{ width: Math.max(0, scale * device.width - 2) }}>
        <div aria-hidden="true" className="seo-subtle seo-divider flex items-center gap-2 border-b px-2.5 py-1.5">
          <span className="flex shrink-0 gap-1"><i className="size-1.5 rounded-full bg-rose-300" /><i className="size-1.5 rounded-full bg-amber-300" /><i className="size-1.5 rounded-full bg-emerald-300" /></span>
          <span className="seo-muted min-w-0 flex-1 truncate font-mono text-[10px]">{path}</span>
        </div>
        <div className="relative overflow-hidden" style={{ height: scale * device.height }}>
          <PublicPagePreview path={path} draft={draft} onReady={handleReady} onError={handleError} visible
            style={{ width: device.width, height: device.height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
          {!result && <div role="status" className="seo-preview-sheet seo-muted absolute inset-0 grid place-items-center border-0 text-sm font-semibold">Loading page preview…</div>}
          {result?.error && <div role="alert" className="seo-preview-sheet absolute inset-0 grid place-items-center border-0 p-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{result.error}</div>}
        </div>
      </div>
      <p className="seo-muted text-xs font-medium tabular-nums">{device.width} × {device.height} px viewport</p>
    </div>
  );
}

function SearchPreview({ head, device }) {
  const url = new URL(head.canonicalUrl);
  const snippet = generateSerpPreview({ title: head.title, description: head.description, url: head.canonicalUrl });
  const narrow = device.width < 600;
  const title = narrow ? truncateAtPixelWidth(head.title, device.width - 48) : { text: snippet.title, truncated: snippet.titleTruncated };
  return (
    <div className={`seo-preview-sheet mx-auto w-full ${device.snippet} min-w-0 overflow-hidden rounded-[.9rem] text-left`}>
      <div className="p-4 sm:p-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <img src={SITE_FAVICON_PATH} alt="" className="seo-subtle size-8 shrink-0 rounded-full p-1" />
        <div className="min-w-0">
          <p className="text-xs font-semibold">NinetyPTE</p>
          <p title={head.canonicalUrl} className="seo-muted truncate text-[11px]">{url.host}{url.pathname === '/' ? '' : ` › ${url.pathname.slice(1).replaceAll('/', ' › ')}`}</p>
        </div>
      </div>
      <p className="mt-2.5 line-clamp-2 break-words text-base font-semibold leading-snug text-indigo-700 dark:text-indigo-300">{title.text}</p>
      {!head.robots.includes('nosnippet') && <p className="seo-muted mt-1.5 line-clamp-3 break-words text-xs leading-relaxed">{snippet.description}</p>}
      </div>
      <div className="seo-subtle seo-divider seo-muted flex flex-wrap gap-x-3 gap-y-1 border-t px-4 py-2.5 text-[11px] tabular-nums sm:px-5">
        <span>Title {Math.round(snippet.titleValidation.pixelWidth)} px</span><span>Description {Math.round(snippet.descriptionValidation.pixelWidth)} px</span>
        {(title.truncated || snippet.descriptionTruncated) && <span className="font-semibold text-amber-800 dark:text-amber-300">Truncated in preview</span>}
      </div>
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
            className={`${TAB} rounded-full px-3 py-1.5`}>{label}</button>
        ))}
      </div>
      <div className={`seo-preview-sheet mx-auto w-full ${device.snippet} overflow-hidden rounded-xl`}>
        {card.image && failedImage !== card.image ? (
          <img src={card.image} alt="" referrerPolicy="no-referrer" className="aspect-[1.91] w-full object-cover" onError={() => setFailedImage(card.image)}
            onLoad={({ currentTarget }) => setDimensions({ url: card.image, width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })} />
        ) : (
          <div className="seo-subtle seo-muted flex min-h-28 items-center justify-center gap-2 px-3 text-xs font-medium">
            <Image aria-hidden="true" className="size-4" /> {card.image ? 'Image unavailable' : 'No social image set'}
          </div>
        )}
        <div className="space-y-1 p-4">
          <p className="seo-muted text-[10px] font-bold uppercase">{new URL(head.canonicalUrl).host}</p>
          <p className="line-clamp-2 break-words text-sm font-bold">{preview.title}</p>
          <p className="seo-muted line-clamp-2 break-words text-xs leading-relaxed">{preview.description}</p>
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
      <div className="space-y-3 p-4 sm:px-5">
        <div className="seo-section-label"><span className="seo-section-icon"><PanelTop aria-hidden="true" /></span><h2 id="seo-preview-title" className="seo-section-title">Preview</h2></div>
        <div role="group" aria-label="Preview format" className="seo-editor-tabs">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)}
            className={TAB}>
            <Icon aria-hidden="true" className="size-4" /> {id === 'page' && draft ? 'Draft page' : label}
          </button>
        ))}
        </div>
      </div>
      <div className="seo-preview-canvas p-4 sm:p-5">
        {mode !== 'browser' && <div role="group" aria-label="Preview device" className="seo-editor-tabs mx-auto w-fit justify-center gap-0.5 p-0.5">
          {Object.entries(DEVICES).map(([id, { Icon, label }]) => (
            <button key={id} type="button" aria-pressed={size === id} onClick={() => setSize(id)}
              className={`${TAB} px-2.5 py-1.5`}>
              <Icon aria-hidden="true" className="size-3.5" /> {label}
            </button>
          ))}
        </div>}
        {mode === 'search' && <SearchPreview head={head} device={device} />}
        {mode === 'browser' && <BrowserTabPreview title={head.title} description={head.description} />}
        {mode === 'social' && <SocialPreview head={head} device={device} />}
        {mode === 'page' && (draft && !page.canEditContent ? <p className={MUTED}>Draft content requires access to the page editor.</p>
          : <DeviceFrame key={revision} path={page.path} device={device} draft={draft} />)}
        {mode === 'search' && head.robots.startsWith('noindex') && <p role="status" className="text-center text-xs font-semibold text-amber-800 dark:text-amber-300">Search indexing is disabled.</p>}
      </div>
    </section>
  );
}
