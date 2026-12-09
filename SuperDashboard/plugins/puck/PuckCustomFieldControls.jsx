import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FieldLabel } from '@puckeditor/core';
import { Film, FolderOpen, Image as ImageIcon, Palette, Search, X } from 'lucide-react';
import { fetchManagedMedia } from '../../services/superAdminApi';
import { normalizePuckUrl } from '../../../backend/shared/puckContent.js';

const PRESET_SWATCHES = [
  '#0e7490',
  '#4f46e5',
  '#059669',
  '#d97706',
  '#e11d48',
  '#0f172a',
  '#f1f5f9',
  '#ffffff',
];

function MediaPickerContent({ purpose, onSelect, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchManagedMedia({ pageSize: 60, purpose, signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setItems(Array.isArray(res?.items) ? res.items : []);
          setError('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err?.message || 'Unable to load File Manager media.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [purpose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => String(item.originalName || item.assetKey || '').toLowerCase().includes(q));
  }, [items, search]);

  return createPortal(
    <div
      className="fixed inset-0 z-1000 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose file from File Manager"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[var(--theme-light-surface)] text-slate-900 shadow-2xl dark:bg-[var(--theme-dark-surface)]"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2 font-bold">
            {purpose === 'video' ? <Film className="size-4 text-cyan-700" /> : <ImageIcon className="size-4 text-cyan-700" />}
            <span>Select {purpose === 'video' ? 'Video' : 'Image'} from File Manager</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close File Manager picker"
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-5 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded files by name…"
              className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-sm focus:border-cyan-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && <p className="py-8 text-center text-sm text-slate-500">Loading uploaded media…</p>}
          {!loading && error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
          {!loading && !error && filtered.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">
              No matching {purpose === 'video' ? 'videos' : 'images'} found. Upload files in File Manager first.
            </p>
          )}
          {!loading && !error && filtered.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.fileUrl);
                    onClose();
                  }}
                  className="group cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-cyan-700 hover:shadow-sm"
                >
                  {purpose === 'video' ? (
                    <div className="grid h-24 place-items-center bg-slate-900 text-white">
                      <Film className="size-7 opacity-80" />
                    </div>
                  ) : (
                    <img
                      src={item.fileUrl}
                      alt={item.originalName || 'Media asset'}
                      loading="lazy"
                      className="h-24 w-full object-cover transition group-hover:scale-105"
                    />
                  )}
                  <div className="px-2.5 py-2">
                    <p className="truncate text-xs font-semibold text-slate-800">{item.originalName || item.assetKey}</p>
                    <p className="truncate text-[11px] text-slate-500">{item.fileUrl}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export function MediaPickerFieldInput({ name, label, purpose, placeholder, value, onChange, readOnly }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const safePreview = normalizePuckUrl(value || '');

  return (
    <FieldLabel
      label={label}
      icon={purpose === 'video' ? <Film className="size-3.5" /> : <ImageIcon className="size-3.5" />}
      readOnly={readOnly}
    >
      <div className="space-y-2">
        <input
          type="text"
          name={name}
          value={value || ''}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-cyan-700 focus:outline-none disabled:opacity-50"
        />
        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <FolderOpen className="size-3.5" />
              <span>Browse File Manager</span>
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="cursor-pointer rounded border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
              >
                Clear
              </button>
            )}
          </div>
        )}
        {purpose === 'image' && safePreview && (
          <img src={safePreview} alt="Selected asset preview" className="max-h-24 w-full rounded border border-slate-200 object-cover" />
        )}
      </div>
      {pickerOpen && typeof document !== 'undefined' && (
        <MediaPickerContent
          purpose={purpose}
          onSelect={(url) => onChange(url)}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </FieldLabel>
  );
}

export function ColorPickerFieldInput({ name, label, value, onChange, readOnly }) {
  return (
    <FieldLabel label={label} icon={<Palette className="size-3.5" />} readOnly={readOnly}>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#0e7490'}
            disabled={readOnly}
            onChange={(e) => onChange(e.target.value)}
            className="h-8 w-10 shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
          />
          <input
            type="text"
            name={name}
            value={value || ''}
            readOnly={readOnly}
            placeholder="Default"
            onChange={(e) => onChange(e.target.value)}
            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900 focus:border-cyan-700 focus:outline-none"
          />
          {!readOnly && value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="cursor-pointer rounded border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
            >
              Reset
            </button>
          )}
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-1.5">
            {PRESET_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                title={hex}
                aria-label={`Select color ${hex}`}
                onClick={() => onChange(hex)}
                style={{ backgroundColor: hex }}
                className={`size-5 cursor-pointer rounded-full border transition ${
                  value?.toLowerCase() === hex.toLowerCase()
                    ? 'scale-110 border-slate-900 ring-2 ring-cyan-600/40'
                    : 'border-slate-300 hover:scale-105'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </FieldLabel>
  );
}
