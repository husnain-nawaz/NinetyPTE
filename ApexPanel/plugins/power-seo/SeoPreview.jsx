import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { Globe2, Image, Monitor, PanelTop, Search, Share2, Smartphone, Tablet, X } from 'lucide-react';
import { generateOgPreview, generateSerpPreview, generateTwitterPreview, truncateAtPixelWidth } from '@power-seo/preview';
import { SITE_FAVICON_PATH } from '../../../backend/shared/siteFavicon.js';
import BrowserTabPreview from './BrowserTabPreview';
import PublicPagePreview from './PublicPagePreview';
import { CARD, MUTED, TAB } from './seoStyles';
import './powerSeo.css';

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

function DeviceFrame({ device, path, draft, unavailable }) {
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
          {!unavailable && <PublicPagePreview path={path} draft={draft} onReady={handleReady} onError={handleError} visible
            style={{ width: device.width, height: device.height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />}
          {!unavailable && !result && <CyanBarsLoader label="Loading page preview" className="seo-preview-sheet absolute inset-0 border-0" />}
          {result?.error && <div role="alert" className="seo-preview-sheet absolute inset-0 grid place-items-center border-0 p-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{result.error}</div>}
        </div>
      </div>
      <p className="seo-muted text-xs font-medium tabular-nums">{device.width} × {device.height} px viewport</p>
    </div>
  );
}

function SearchPreview({ head, device, stableLayout }) {
  const url = new URL(head.canonicalUrl);
  const snippet = generateSerpPreview({ title: head.title, description: head.description, url: head.canonicalUrl });
  const narrow = device.width < 600;
  const title = narrow ? truncateAtPixelWidth(head.title, device.width - 48) : { text: snippet.title, truncated: snippet.titleTruncated };
  const showDescription = !head.robots.includes('nosnippet');
  const truncated = title.truncated || snippet.descriptionTruncated;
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
        <p className={`mt-2.5 line-clamp-2 break-words text-base font-semibold leading-snug text-indigo-700 dark:text-indigo-300 ${stableLayout ? 'min-h-[2lh]' : ''}`}>{title.text}</p>
        {(stableLayout || showDescription) && <p className={`seo-muted mt-1.5 line-clamp-3 break-words text-xs leading-relaxed ${stableLayout ? 'min-h-[3lh]' : ''}`}>
          {showDescription && snippet.description}
        </p>}
      </div>
      <div className="seo-subtle seo-divider seo-muted flex flex-wrap gap-x-3 gap-y-1 border-t px-4 py-2.5 text-[11px] tabular-nums sm:px-5">
        <span>Title {Math.round(snippet.titleValidation.pixelWidth)} px</span><span>Description {Math.round(snippet.descriptionValidation.pixelWidth)} px</span>
        {(stableLayout || truncated) && <span className={`font-semibold text-amber-800 dark:text-amber-300 ${stableLayout ? 'min-h-4 basis-full' : ''}`}>
          {truncated && 'Truncated in preview'}
        </span>}
      </div>
    </div>
  );
}

function ShareCard({ head, device, network, imageOnly, stableLayout, unavailable }) {
  const [failedImage, setFailedImage] = useState(false);
  const [dimensions, setDimensions] = useState(null);
  const card = head[network];
  const image = card.image ? { url: card.image, ...dimensions } : undefined;
  const preview = network === 'social'
    ? generateOgPreview({ title: card.title, description: card.description, image, url: head.canonicalUrl, siteName: 'NinetyPTE' })
    : generateTwitterPreview({ title: card.title, description: card.description, image, cardType: image ? 'summary_large_image' : 'summary' });
  const imageClass = imageOnly ? 'max-h-[55dvh] w-full object-contain' : 'aspect-[1.91] w-full object-cover';
  return (
    <div className={`seo-preview-sheet mx-auto w-full ${imageOnly ? 'max-w-3xl' : device.snippet} overflow-hidden rounded-xl`}>
      {!unavailable && card.image && !failedImage ? (
        <img src={card.image} alt={card.alt || (imageOnly ? 'Social sharing image' : '')} referrerPolicy="no-referrer"
          className={imageClass} onError={() => setFailedImage(true)}
          onLoad={({ currentTarget }) => setDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })} />
      ) : (
        <div className={`seo-subtle seo-muted flex items-center justify-center gap-2 px-3 text-xs font-medium ${stableLayout && !imageOnly ? 'aspect-[1.91]' : 'min-h-28'}`}>
          <Image aria-hidden="true" className="size-4" /> {card.image ? 'Image unavailable' : 'No social image set'}
        </div>
      )}
      {imageOnly ? dimensions && <div className="seo-muted space-y-1 px-4 py-3 text-xs">
        <p>{dimensions.width} × {dimensions.height} px</p>
        {preview.image?.message && <p>{preview.image.message}</p>}
      </div> : (
        <div className="space-y-1 p-4">
          <p className="seo-muted text-[10px] font-bold uppercase">{new URL(head.canonicalUrl).host}</p>
          <p className={`line-clamp-2 break-words text-sm font-bold ${stableLayout ? 'min-h-[2lh]' : ''}`}>{preview.title}</p>
          <p className={`seo-muted line-clamp-2 break-words text-xs leading-relaxed ${stableLayout ? 'min-h-[2lh]' : ''}`}>{preview.description}</p>
          {(stableLayout || preview.image?.message) && <p className={`text-xs text-amber-800 dark:text-amber-300 ${stableLayout ? 'min-h-4' : ''}`}>{preview.image?.message}</p>}
        </div>
      )}
    </div>
  );
}

function SocialPreview({ head, device, imageOnly, initialNetwork = 'social', stableLayout, unavailable }) {
  const [network, setNetwork] = useState(initialNetwork);
  return (
    <div className="space-y-3">
      <div role="group" aria-label={imageOnly ? 'Sharing image format' : 'Social card format'} className="flex flex-wrap justify-center gap-1.5">
        {[['social', 'Open Graph'], ['twitter', 'X card']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setNetwork(id)} aria-pressed={network === id}
            className={`${TAB} rounded-full px-3 py-1.5`}>{label}</button>
        ))}
      </div>
      <ShareCard key={`${network}:${head[network].image}`} head={head} device={device} network={network} imageOnly={imageOnly} stableLayout={stableLayout} unavailable={unavailable} />
    </div>
  );
}

function PreviewCanvas({ mode, head, page, revision, initialNetwork, browserUrl, browserDescription, deviceSize, onDeviceChange, unavailable, stableLayout }) {
  const [localSize, setLocalSize] = useState('desktop');
  const size = deviceSize ?? localSize;
  const setSize = onDeviceChange ?? setLocalSize;
  const device = DEVICES[size];
  const draft = page.status !== 'published';
  const indexingDisabled = !unavailable && head.robots.startsWith('noindex');
  return (
    <div className="seo-preview-canvas p-4 sm:p-5">
      {mode !== 'browser' && mode !== 'image' && <div role="group" aria-label="Preview device" className="seo-editor-tabs mx-auto w-fit justify-center gap-0.5 p-0.5">
        {Object.entries(DEVICES).map(([id, { Icon, label }]) => (
          <button key={id} type="button" aria-pressed={size === id} onClick={() => setSize(id)} className={`${TAB} px-2.5 py-1.5`}>
            <Icon aria-hidden="true" className="size-3.5" /> {label}
          </button>
        ))}
      </div>}
      <div className={unavailable ? 'min-w-0 invisible' : 'min-w-0'} inert={unavailable}>
        {mode === 'search' && <SearchPreview head={head} device={device} stableLayout={stableLayout} />}
        {mode === 'browser' && <BrowserTabPreview title={head.title} address={browserUrl} description={browserDescription} />}
        {(mode === 'social' || mode === 'image') && <SocialPreview head={head} device={device} imageOnly={mode === 'image'} initialNetwork={initialNetwork}
          stableLayout={stableLayout} unavailable={unavailable} />}
        {mode === 'page' && (!unavailable && draft && !page.canEditContent ? <p className={MUTED}>Draft content requires access to the page editor.</p>
          : <DeviceFrame key={revision} path={page.path} device={device} draft={draft} unavailable={unavailable} />)}
      </div>
      {mode === 'search' && (stableLayout || indexingDisabled) && <p role="status" className="min-h-4 text-center text-xs font-semibold text-amber-800 dark:text-amber-300">
        {indexingDisabled && 'Search indexing is disabled.'}
      </p>}
    </div>
  );
}

export default function SeoPreview({ mode, onMode, head, page, revision, deviceSize, onDeviceChange, unavailable }) {
  const draft = page.status !== 'published';
  return (
    <section aria-labelledby="seo-preview-title" aria-busy={unavailable} className={`${CARD} self-start overflow-hidden`}>
      <div className="space-y-3 p-4 sm:px-5">
        <div className="seo-section-label"><span className="seo-section-icon"><PanelTop aria-hidden="true" /></span><h2 id="seo-preview-title" className="seo-section-title">Preview</h2></div>
        <div role="group" aria-label="Preview format" className="seo-editor-tabs seo-preview-tabs">
          {MODES.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)} className={TAB}>
              <Icon aria-hidden="true" className="size-4" /> {id === 'page' && draft ? 'Draft page' : label}
            </button>
          ))}
        </div>
      </div>
      <PreviewCanvas mode={mode} head={head} page={page} revision={revision} deviceSize={deviceSize} onDeviceChange={onDeviceChange} unavailable={unavailable} stableLayout />
    </section>
  );
}

export function SeoPreviewDialog({ mode, network, head, page, browserUrl, browserDescription, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const title = mode === 'image' ? 'Sharing image preview' : mode === 'page' && page.status !== 'published'
    ? 'Saved draft preview' : `${MODES.find(({ id }) => id === mode).label} preview`;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      className={`seo-workspace ${CARD} m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] ${mode === 'browser' ? 'max-w-md' : 'max-w-4xl'} overflow-hidden p-0 open:flex open:flex-col backdrop:bg-slate-950/65 [&_.seo-tab]:min-h-11`}>
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-2 sm:px-5">
        <h2 id={titleId} className="text-base font-bold">{title}</h2>
        <button type="button" aria-label="Close SEO preview" onClick={onClose} className="seo-button grid size-11 cursor-pointer place-items-center rounded-lg">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <PreviewCanvas mode={mode} initialNetwork={network} head={head} page={page} browserUrl={browserUrl} browserDescription={browserDescription} />
      </div>
    </dialog>
  );
}
