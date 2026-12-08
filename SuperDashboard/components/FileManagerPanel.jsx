import { useEffect, useRef, useState } from 'react';
import { Filemanager, Willow, WillowDark, getMenuOptions } from '@svar-ui/react-filemanager';
import '@svar-ui/react-filemanager/all.css';
import { LibraryUpload } from './MediaLibrary';
import { fetchMediaLibrary } from '../services/superAdminApi';

const FOLDERS = {
  image: '/Images',
  question_audio: '/Audio',
  video: '/Videos',
};
const MEDIA_FILE_URL = /^\/api\/media\/file\/[a-z0-9_-]{6,96}$/i;

function buildFileTree(assets) {
  const folders = Object.values(FOLDERS).map((id) => ({ id, type: 'folder' }));
  const usedPaths = new Set();
  const files = [];
  for (const asset of assets) {
    const folder = Object.hasOwn(FOLDERS, asset.purpose) ? FOLDERS[asset.purpose] : null;
    if (!folder || !MEDIA_FILE_URL.test(asset.fileUrl)) continue;

    const name = String(asset.originalName || '').replace(/[\\/]/g, '_').trim() || asset.assetKey;
    const extensionIndex = name.lastIndexOf('.');
    const base = extensionIndex > 0 ? name.slice(0, extensionIndex) : name;
    const extension = extensionIndex > 0 ? name.slice(extensionIndex) : '';
    let id = `${folder}/${name}`;
    for (let suffix = 2; usedPaths.has(id); suffix += 1) {
      id = `${folder}/${base} (${suffix})${extension}`;
    }
    usedPaths.add(id);
    files.push({
      id,
      type: 'file',
      date: asset.createdAt ? new Date(asset.createdAt) : undefined,
      size: Number(asset.byteSize) || 0,
      url: asset.fileUrl,
      purpose: asset.purpose,
    });
  }
  return [...folders, ...files];
}

async function fetchFileTree(signal) {
  const assets = [];
  let beforeId;
  do {
    const page = await fetchMediaLibrary({ pageSize: 48, beforeId, signal });
    assets.push(...page.items);
    beforeId = page.nextCursor;
  } while (beforeId);
  // The library lists newest first. Name collisions should keep the oldest file's display path.
  return buildFileTree(assets.reverse());
}

function fileMenuOptions(mode) {
  return getMenuOptions(mode || 'file').filter((option) => option.id === 'download');
}

function imagePreview(file) {
  return file.purpose === 'image' ? file.url : null;
}

export default function FileManagerPanel({ darkMode }) {
  const apiRef = useRef(null);
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const Theme = darkMode ? WillowDark : Willow;

  useEffect(() => {
    const request = new AbortController();
    fetchFileTree(request.signal).then((data) => {
      if (!request.signal.aborted) setFiles(data);
    }).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message || 'Could not load library files.');
    });
    return () => request.abort();
  }, [revision]);

  const refresh = () => {
    setError('');
    setRevision((previous) => previous + 1);
  };

  const openFile = ({ id }) => {
    const file = apiRef.current?.getFile(id);
    if (file?.url) window.open(file.url, '_blank', 'noopener,noreferrer');
  };

  const downloadFile = ({ id }) => {
    const file = apiRef.current?.getFile(id);
    if (!file?.url) return;

    const link = document.createElement('a');
    link.href = file.url;
    link.download = file.name;
    link.click();
  };

  return (
    <section aria-labelledby="file-manager-heading" className="space-y-4">
      <h1 id="file-manager-heading" className="text-2xl font-extrabold">File Manager</h1>
      <LibraryUpload onComplete={refresh} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/40 px-4 py-3 text-sm">
          <p>{error}</p>
          <button type="button" onClick={refresh} className="cursor-pointer font-semibold text-cyan-700 underline dark:text-cyan-300">Retry</button>
        </div>
      )}
      {files && (
        <div className="h-[clamp(28rem,65dvh,48rem)] min-w-0 overflow-hidden rounded-xl border border-slate-200 [&>div]:h-full dark:border-zinc-800">
          <Theme fonts={false}>
            <Filemanager
              ref={apiRef}
              data={files}
              readonly
              icons="simple"
              previews={imagePreview}
              menuOptions={fileMenuOptions}
              onRequestData={refresh}
              onOpenFile={openFile}
              onDownloadFile={downloadFile}
            />
          </Theme>
        </div>
      )}
      {!files && !error && <p role="status" className="text-sm text-slate-600 dark:text-zinc-300">Loading library files…</p>}
    </section>
  );
}
