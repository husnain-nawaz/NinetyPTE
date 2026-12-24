import { useEffect, useId, useState } from 'react';
import { CyanBarsLoader } from '../../PTEDashboard/shared/CyanBarsLoader';
import { Eye, Upload } from 'lucide-react';
import {
  DEFAULT_SITE_FAVICON_PATH,
  SITE_FAVICON_ENDPOINT,
  SITE_FAVICON_PATH,
  SITE_FAVICON_SIZE,
} from '../../backend/shared/siteFavicon.js';
import BrowserTabPreview from '../plugins/power-seo/BrowserTabPreview';
import { apiRequest } from '../services/adminApiRequest';
import useSuccessNotice from './useSuccessNotice';

const ACCEPTED_FILES = '.png,.jpg,.jpeg,.webp,.svg,.ico';
const secondaryButton = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800';

async function prepareFavicon(file) {
  if (file.size > 2 * 1024 * 1024 || !/\.(png|jpe?g|webp|svg|ico)$/i.test(file.name)) {
    throw new Error('Choose a PNG, JPEG, WebP, SVG, or ICO image up to 2 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error('Missing image dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = SITE_FAVICON_SIZE;
    canvas.height = SITE_FAVICON_SIZE;
    const scale = SITE_FAVICON_SIZE / Math.max(width, height);
    const scaledWidth = width * scale;
    const scaledHeight = height * scale;
    canvas.getContext('2d').drawImage(image, (canvas.width - scaledWidth) / 2, (canvas.height - scaledHeight) / 2, scaledWidth, scaledHeight);
    return canvas.toDataURL('image/png');
  } catch {
    throw new Error('This image could not be opened. Choose another file.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function savedFavicon(control) {
  return control?.isEnabled ? control.config?.image || '' : '';
}

export default function FaviconSettings() {
  const previewId = useId();
  const [savedImage, setSavedImage] = useState(null);
  const [draftImage, setDraftImage] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pending, setPending] = useState('');
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useSuccessNotice();

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(SITE_FAVICON_ENDPOINT, { signal: controller.signal }).then((control) => {
      if (controller.signal.aborted) return;
      const image = savedFavicon(control);
      setSavedImage(image);
      setDraftImage(image);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [retry]);

  async function selectFile(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPending('prepare');
    setError('');
    setNotice('');
    try {
      setDraftImage(await prepareFavicon(file));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }

  async function save(event) {
    event.preventDefault();
    if (pending || savedImage === draftImage) return;
    setPending('save');
    setError('');
    setNotice('');
    try {
      const control = await apiRequest(SITE_FAVICON_ENDPOINT, {
        method: 'PUT',
        body: JSON.stringify({ label: 'Website favicon', config: { image: draftImage } }),
      });
      const image = savedFavicon(control);
      setSavedImage(image);
      setDraftImage(image);
      document.head.querySelector('link[data-site-favicon]')?.setAttribute('href', `${SITE_FAVICON_PATH}?v=${Date.now()}`);
      setNotice('Favicon saved.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }

  if (savedImage === null) return error ? (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
      <button type="button" className={secondaryButton} onClick={() => {
        setError('');
        setRetry((attempt) => attempt + 1);
      }}>Retry</button>
    </div>
  ) : <CyanBarsLoader compact label="Loading favicon" />;

  const iconSrc = draftImage || DEFAULT_SITE_FAVICON_PATH;
  return (
    <form onSubmit={save} className="space-y-3">
      <div className="flex items-center gap-3">
        <img src={iconSrc} alt="" className="size-10 rounded-lg border border-slate-200 p-1.5 object-contain dark:border-zinc-700" />
        <p className="text-sm text-slate-600 dark:text-zinc-400">{draftImage !== savedImage ? 'Unsaved change' : savedImage ? 'Custom favicon' : 'Default favicon'}</p>
      </div>
      <p className="text-xs text-slate-600 dark:text-zinc-400">PNG, JPEG, WebP, SVG, or ICO up to 2 MB.</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${secondaryButton} focus-within:outline-2 focus-within:outline-cyan-600 has-disabled:cursor-default has-disabled:opacity-50`}>
          <Upload aria-hidden="true" className="size-4" />
          {pending === 'prepare' ? 'Preparing…' : 'Choose image'}
          <input type="file" className="sr-only" accept={ACCEPTED_FILES} onChange={selectFile} disabled={Boolean(pending)} />
        </label>
        <button type="button" title="Preview favicon" aria-controls={previewId} aria-expanded={previewOpen} className={secondaryButton}
          onClick={() => setPreviewOpen((open) => !open)}>
          <Eye aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Preview</span>
        </button>
        <button type="submit" disabled={Boolean(pending) || draftImage === savedImage}
          className="min-h-11 cursor-pointer rounded-lg bg-theme-primary px-3 text-sm font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:cursor-default disabled:opacity-50">
          {pending === 'save' ? 'Saving…' : 'Save favicon'}
        </button>
        {draftImage && <button type="button" disabled={Boolean(pending)} className={secondaryButton} onClick={() => {
          setDraftImage('');
          setError('');
          setNotice('');
        }}>Use default</button>}
      </div>
      <div id={previewId} hidden={!previewOpen}>
        {previewOpen && <BrowserTabPreview title="NinetyPTE" iconSrc={iconSrc} />}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">{notice}</p>}
    </form>
  );
}
