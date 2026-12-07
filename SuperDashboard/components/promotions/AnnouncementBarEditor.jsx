import { useState } from 'react';
import { ArrowLeft, Monitor, Save, Smartphone } from 'lucide-react';
import {
  ANNOUNCEMENT_BAR_STYLES,
  normalizeAnnouncementBarStyle,
} from '../../../backend/shared/announcementBarStyles.js';
import { createPromoObject, toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import TopAnnouncementBar from '../../../frontend/src/promotions/TopAnnouncementBar';
import PromoCountryPicker from './PromoCountryPicker';

const PREVIEW_SIZES = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
];

export default function AnnouncementBarEditor({ initialPromo, darkMode, saving, saveError, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => initialPromo || createPromoObject({
    name: '',
    campaignCategory: 'announcement',
    placement: 'top-bar',
    targetScope: 'all',
    targetPaths: [],
    headlinePrefix: '',
    headlineHighlight: '',
    headlineSuffix: '',
    features: [],
    ctaLabel: '',
    ctaUrl: '',
    showCountdown: false,
    imageMode: 'none',
    dismissible: false,
  }));
  const [validationError, setValidationError] = useState('');
  const [previewSize, setPreviewSize] = useState('desktop');
  const announcementStyle = normalizeAnnouncementBarStyle(draft.announcementStyle);
  const inputClass = `block w-full rounded-xl border px-3 py-2 text-sm ${
    darkMode ? 'border-zinc-700 bg-[#181c23]' : 'border-slate-200 bg-slate-50'
  }`;
  const panelClass = `rounded-2xl border p-5 ${darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-200 bg-white'}`;
  const secondaryButton = 'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold hover:border-cyan-500 dark:border-zinc-700';
  const error = validationError || saveError;

  const updateDraft = (patch) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setValidationError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (saving) return;
    const name = draft.name.trim();
    const description = draft.description.trim();
    if (!name || !description) {
      setValidationError('Enter a name and announcement message.');
      return;
    }
    if (draft.countryScope === 'specific' && !draft.targetCountries.length) {
      setValidationError('Select at least one target country.');
      return;
    }
    if (draft.startsAt && draft.endsAt && Date.parse(draft.endsAt) <= Date.parse(draft.startsAt)) {
      setValidationError('The end time must be after the start time.');
      return;
    }
    onSave({
      ...draft,
      name,
      description,
      announcementStyle,
      targetCountries: draft.countryScope === 'specific' ? draft.targetCountries : [],
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onCancel} disabled={saving} className={secondaryButton}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Cancel
          </button>
          <h2 className="text-lg font-black">{initialPromo ? 'Edit Announcement Bar' : 'New Announcement Bar'}</h2>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-cyan-600 disabled:opacity-50"
        >
          <Save aria-hidden="true" className="h-4 w-4" />
          {saving ? 'Saving…' : initialPromo ? 'Save Changes' : 'Save Announcement Bar'}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500">
          {error}
        </p>
      )}

      <fieldset disabled={saving} className={`${panelClass} space-y-4`}>
        {!initialPromo && (
          <button
            type="button"
            onClick={() => updateDraft({
              name: 'Local Payments',
              countryScope: 'specific',
              headlineHighlight: 'Local Payments',
              description: 'Now available! Pay easily with no extra charges, transaction fees, or hidden costs!',
            })}
            className={secondaryButton}
          >
            Use Local Payments Template
          </button>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-bold">
            <span>Internal Name</span>
            <input required maxLength={80} value={draft.name} onChange={(event) => updateDraft({ name: event.target.value })} className={inputClass} />
          </label>
          <label className="space-y-1 text-xs font-bold">
            <span>Highlighted Text (Optional)</span>
            <input maxLength={60} value={draft.headlineHighlight} onChange={(event) => updateDraft({ headlineHighlight: event.target.value })} className={inputClass} />
          </label>
        </div>
        <label className="block space-y-1 text-xs font-bold">
          <span>Message</span>
          <textarea required maxLength={260} rows={2} value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} className={inputClass} />
        </label>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-xs font-bold">Bar Style</legend>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(ANNOUNCEMENT_BAR_STYLES).map(([id, label]) => (
              <label
                key={id}
                className="flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 hover:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500 has-checked:border-cyan-500 dark:border-zinc-700 dark:has-checked:border-cyan-500"
              >
                <div aria-hidden="true" className="grid flex-1">
                  <TopAnnouncementBar promo={{ announcementStyle: id, headlineHighlight: 'Notice', description: 'Sample message' }} />
                </div>
                <span className="flex items-center gap-2 px-3 py-2 text-xs font-bold">
                  <input
                    type="radio"
                    name="announcementStyle"
                    value={id}
                    checked={announcementStyle === id}
                    onChange={() => updateDraft({ announcementStyle: id })}
                    className="accent-cyan-600"
                  />
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold">Dashboard Preview</p>
            <div
              role="group"
              aria-label="Preview size"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-zinc-700 dark:bg-zinc-900"
            >
              {PREVIEW_SIZES.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={previewSize === id}
                  onClick={() => setPreviewSize(id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-zinc-700"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-zinc-700 dark:bg-zinc-900">
            <div className={`mx-auto overflow-hidden rounded-lg ${previewSize === 'mobile' ? 'max-w-[375px]' : ''}`}>
              <TopAnnouncementBar
                promo={{
                  announcementStyle,
                  headlineHighlight: draft.headlineHighlight.trim(),
                  description: draft.description.trim() || 'Your announcement message appears here.',
                }}
              />
            </div>
          </div>
        </div>
        <label className="block max-w-xs space-y-1 text-xs font-bold">
          <span>Visibility</span>
          <select value={draft.countryScope} onChange={(event) => updateDraft({ countryScope: event.target.value })} className={inputClass}>
            <option value="all">All Countries</option>
            <option value="specific">Specific Countries Only</option>
          </select>
        </label>
        {draft.countryScope === 'specific' && (
          <PromoCountryPicker
            countries={draft.targetCountries}
            onChange={(targetCountries) => updateDraft({ targetCountries })}
            darkMode={darkMode}
            inputClass={inputClass}
          />
        )}
      </fieldset>

      <fieldset disabled={saving} className={`${panelClass} space-y-3`}>
        <p className="text-sm font-bold">Schedule</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[{ field: 'startsAt', label: 'Starts At' }, { field: 'endsAt', label: 'Ends At' }].map(({ field, label }) => (
            <label key={field} className="space-y-1 text-xs font-bold">
              <span>{label}</span>
              <input
                type="datetime-local"
                value={toDatetimeLocalValue(draft[field])}
                onChange={(event) => {
                  const date = event.target.value ? new Date(event.target.value) : null;
                  updateDraft({ [field]: date && Number.isFinite(date.getTime()) ? date.toISOString() : '' });
                }}
                className={inputClass}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Leave both dates blank to keep the bar visible until paused. Dates use your device’s time zone.
        </p>
        <label className="inline-flex items-center gap-2 text-xs font-bold">
          <input type="checkbox" checked={draft.enabled} onChange={(event) => updateDraft({ enabled: event.target.checked })} />
          Enabled
        </label>
      </fieldset>
    </form>
  );
}
