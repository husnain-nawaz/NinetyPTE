import { lazy, Suspense, useState } from 'react';
import { ArrowLeft, Monitor, Save, Smartphone } from 'lucide-react';
import {
  ANNOUNCEMENT_BAR_STYLES,
  normalizeAnnouncementBarStyle,
} from '../../../backend/shared/announcementBarStyles.js';
import { announcementMessageFields, ANNOUNCEMENT_MESSAGE_LIMIT } from '../../../backend/shared/announcementMessage.js';
import { plainPassageDocument } from '../../../backend/modules/question-bank/questionPassage.js';
import { createPromoObject, toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import TopAnnouncementBar from '../../../frontend/src/promotions/TopAnnouncementBar';
import PromoCountryPicker from './PromoCountryPicker';

const QuestionPassageEditor = lazy(() => import('../../../frontend/src/components/QuestionPassageEditor'));

const PREVIEW_SIZES = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
];

function legacyMessageDocument({ description = '', headlineHighlight = '' }) {
  const document = plainPassageDocument(description);
  if (headlineHighlight) {
    const paragraph = document.content[0];
    const text = description ? `${headlineHighlight} ` : headlineHighlight;
    paragraph.content = [{ type: 'text', text, marks: [{ type: 'bold' }] }, ...(paragraph.content || [])];
  }
  return document;
}

export default function AnnouncementBarEditor({ initialPromo, darkMode, saving, saveError, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => {
    const promo = initialPromo || createPromoObject({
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
    });
    return { ...promo, messageDocument: promo.messageDocument || legacyMessageDocument(promo) };
  });
  const [editorRevision, setEditorRevision] = useState(0);
  const [validationError, setValidationError] = useState('');
  const [previewSize, setPreviewSize] = useState('desktop');
  const announcementStyle = normalizeAnnouncementBarStyle(draft.announcementStyle);
  const message = announcementMessageFields(draft.messageDocument);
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
    if (!message?.description) {
      setValidationError('Enter an announcement message.');
      return;
    }
    if (message.description.length > ANNOUNCEMENT_MESSAGE_LIMIT) {
      setValidationError(`Announcement messages can be up to ${ANNOUNCEMENT_MESSAGE_LIMIT} characters.`);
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
      ...message,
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
            onClick={() => {
              updateDraft({
                countryScope: 'specific',
                messageDocument: legacyMessageDocument({
                  headlineHighlight: 'Local Payments',
                  description: 'Now available! Pay easily with no extra charges, transaction fees, or hidden costs!',
                }),
              });
              setEditorRevision((revision) => revision + 1);
            }}
            className={secondaryButton}
          >
            Use Local Payments Template
          </button>
        )}
        <div className="space-y-1">
          <p id="announcement-message-label" className="text-xs font-bold">Message</p>
          <Suspense fallback={<div role="status" className="rounded-xl border border-slate-200 p-3 text-sm dark:border-zinc-700">Loading message editor…</div>}>
            <QuestionPassageEditor
              key={editorRevision}
              id="announcement-message"
              text={message?.description || ''}
              document={draft.messageDocument}
              onChange={(_, messageDocument) => updateDraft({ messageDocument })}
              placeholder="Write your announcement"
              disabled={saving}
              compact
            />
          </Suspense>
        </div>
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
                isPreview
                promo={{
                  announcementStyle,
                  messageDocument: message?.description ? message.messageDocument : null,
                  description: 'Your announcement message appears here.',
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
