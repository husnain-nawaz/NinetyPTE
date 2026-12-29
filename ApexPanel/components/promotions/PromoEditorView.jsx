import { useState } from 'react';
import { CalendarDays, ChevronDown, FileText, Globe, Palette, Upload } from 'lucide-react';
import {
  COMMON_PROMO_ROUTES,
  createPromoObject,
  PROMO_CATEGORIES,
  PROMO_GRADIENT_PRESETS,
  PROMO_STARTER_TEMPLATES,
  PROMO_WEEKDAYS,
  PromoRemainingClockBadge,
  WORLD_FESTIVAL_TEMPLATES,
} from '../../../frontend/src/promotions';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import { uploadMediaFile } from '../../services/apexPanelApi';
import { notify } from '../../../frontend/src/notifications';
import FileManagerPicker from '../../plugins/file-manager/FileManagerPicker';
import AdminDateTimeField from '../AdminDateTimeField';
import PromoCountryPicker from './PromoCountryPicker';
import PromotionDiscountField from './PromotionDiscountField';
import PromotionEditorLayout, { promotionInput, promotionSecondary } from './PromotionEditorLayout';
import PromotionPreview from './PromotionPreview';
import PromotionScheduleField from './PromotionScheduleField';

const sections = [
  { id: 'content', label: 'Content', Icon: FileText },
  { id: 'design', label: 'Design', Icon: Palette },
  { id: 'audience', label: 'Audience', Icon: Globe },
  { id: 'schedule', label: 'Schedule', Icon: CalendarDays },
];

const placements = {
  'dashboard-banner': 'Dashboard banner',
  'popup-modal': 'Popup modal',
  'floating-card': 'Floating popup',
  'right-rail-card': 'Sidebar card',
};

const pageScopes = {
  all: 'All website pages',
  dashboard: 'Student dashboard home',
  landing: 'Marketing pages',
  practice: 'Practice and mock tests',
  custom: 'Specific pages',
};

const imageModes = {
  'gift-art': 'Built-in gift artwork',
  'side-image': 'Side image',
  'top-cover': 'Cover image',
  'full-banner-image': 'Full image banner',
  none: 'Text only',
};

const colors = [
  { key: 'bgFrom', label: 'Background start', fallback: '#04234d' },
  { key: 'bgVia', label: 'Background middle', fallback: '#063d6e' },
  { key: 'bgTo', label: 'Background end', fallback: '#0b6880' },
  { key: 'highlightColor', label: 'Offer text', fallback: '#d946ef' },
  { key: 'eyebrowColor', label: 'Badge text', fallback: '#22d3ee' },
  { key: 'ctaBgColor', label: 'Button', fallback: '#d946ef', optional: true },
];

const quickDurations = [
  { label: '6 hours', d: 0, h: 6, m: 0, s: 0 },
  { label: '12 hours', d: 0, h: 12, m: 0, s: 0 },
  { label: '24 hours', d: 1, h: 0, m: 0, s: 0 },
  { label: '3 days', d: 3, h: 0, m: 0, s: 0 },
  { label: '7 days', d: 7, h: 0, m: 0, s: 0 },
];

const insetClass = 'space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60';
const labelClass = 'block space-y-1.5 text-sm font-medium';
const chipClass = 'cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-pressed:border-cyan-600 aria-pressed:bg-cyan-50 aria-pressed:text-cyan-800 dark:border-zinc-700 dark:bg-zinc-900 dark:aria-pressed:bg-cyan-400/10 dark:aria-pressed:text-cyan-200';

function ExtraOptions({ title, children }) {
  return (
    <details className={insetClass + ' group'}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm text-sm font-semibold focus-visible:outline-2 focus-visible:outline-cyan-600 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
      </summary>
      {children}
    </details>
  );
}

function getDurationParts(promo) {
  if (!promo.countdownEndsAt) return { d: 0, h: Number(promo.rollingHours ?? 6), m: 0, s: 0 };
  const seconds = Math.max(0, Math.floor((Date.parse(promo.countdownEndsAt) - Date.now()) / 1000));
  return {
    d: Math.floor(seconds / 86400),
    h: Math.floor((seconds % 86400) / 3600),
    m: Math.floor((seconds % 3600) / 60),
    s: seconds % 60,
  };
}

export default function PromoEditorView({ initialPromo, discountOptions, darkMode, saving, saveError, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => createPromoObject(initialPromo || {}));
  const [section, setSection] = useState('content');
  const [starterTab, setStarterTab] = useState('festivals');
  const [featureText, setFeatureText] = useState(() => draft.features.join(', '));
  const [customPathInput, setCustomPathInput] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [durationParts, setDurationParts] = useState(() => getDurationParts(draft));

  const showButtonLabel = draft.placement !== 'dashboard-banner' || draft.imageMode === 'full-banner-image';
  const overlay = ['popup-modal', 'floating-card'].includes(draft.placement);
  const templateChoices = starterTab === 'festivals' ? WORLD_FESTIVAL_TEMPLATES : PROMO_STARTER_TEMPLATES;
  const previewDiscount = discountOptions.records.find((discount) => discount.id === draft.discountId);
  const updateDraft = (patch) => setDraft((previous) => ({ ...previous, ...patch }));
  const bind = (key) => ({
    value: draft[key] ?? '',
    onChange: (event) => updateDraft({ [key]: event.target.value }),
    className: promotionInput,
  });

  function applyStarterPreset(template) {
    const next = createPromoObject({ ...template.promo, id: draft.id });
    setDraft(next);
    setFeatureText(next.features.join(', '));
    setDurationParts(getDurationParts(next));
  }

  function toggleSelection(key, value) {
    const selection = draft[key] || [];
    updateDraft({ [key]: selection.includes(value) ? selection.filter((item) => item !== value) : [...selection, value] });
  }

  function addCustomPath() {
    const path = customPathInput.trim();
    if (!path) return;
    const normalized = path.startsWith('/') ? path : '/' + path;
    if (!draft.targetPaths.includes(normalized)) updateDraft({ targetPaths: [...draft.targetPaths, normalized] });
    setCustomPathInput('');
  }

  function applyDurationTimer(parts) {
    const { d, h, m, s } = parts;
    const seconds = d * 86400 + h * 3600 + m * 60 + s;
    setDurationParts({ d, h, m, s });
    updateDraft({
      showCountdown: true,
      countdownEndsAt: seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : '',
    });
  }

  function setImage(fileUrl) {
    setDraft((previous) => ({
      ...previous,
      imageUrl: fileUrl,
      imageMode: ['none', 'gift-art'].includes(previous.imageMode) ? 'side-image' : previous.imageMode,
    }));
  }

  async function handleUploadImage(file) {
    if (!file) return false;
    setErrorMsg('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadMediaFile(file, { purpose: 'image' });
      if (uploaded?.fileUrl) {
        setImage(uploaded.fileUrl);
        notify.created('Uploaded promotional image to File Manager.', { recordAdmin: true, section: 'Promotions' });
        return true;
      }
    } catch (err) {
      setErrorMsg(err.message || 'Image upload failed.');
      notify.error(err.message || 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
    return false;
  }

  return (
    <>
      <PromotionEditorLayout
        title={initialPromo ? 'Edit promotion' : 'New promotion'}
        sections={sections}
        section={section}
        onSectionChange={setSection}
        saving={saving}
        saveDisabled={uploadingImage}
        saveLabel={!initialPromo && draft.enabled ? 'Save and publish' : 'Save promotion'}
        onSave={() => onSave(createPromoObject({ ...draft, updatedAt: new Date().toISOString() }))}
        onCancel={onCancel}
        error={errorMsg || saveError}
        previewOpen={previewOpen}
        onTogglePreview={() => setPreviewOpen(!previewOpen)}
        preview={<PromotionPreview promo={{ ...draft, discount: previewDiscount }} onClose={() => setPreviewOpen(false)} />}
      >
        {section === 'content' && (
          <>
            {!initialPromo && (
              <ExtraOptions title="Start from a template">
                <div role="group" aria-label="Template type" className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={starterTab === 'festivals'} onClick={() => setStarterTab('festivals')} className={chipClass}>
                    Festivals
                  </button>
                  <button type="button" aria-pressed={starterTab === 'general'} onClick={() => setStarterTab('general')} className={chipClass}>
                    Offers and custom
                  </button>
                </div>
                <div className="grid max-h-64 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
                  {templateChoices.map((template) => (
                    <button
                      key={template.templateId}
                      type="button"
                      onClick={(event) => {
                        applyStarterPreset(template);
                        const disclosure = event.currentTarget.closest('details');
                        disclosure.open = false;
                        disclosure.querySelector('summary')?.focus();
                      }}
                      className={chipClass + ' space-y-1 p-3 text-left'}
                    >
                      <span className="block">{template.templateTitle}</span>
                      <span className="block font-normal text-slate-600 dark:text-zinc-400">{template.templateSubtitle}</span>
                    </button>
                  ))}
                </div>
              </ExtraOptions>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                <span>Campaign name</span>
                <input type="text" {...bind('name')} />
              </label>
              <label className={labelClass}>
                <span>Placement</span>
                <select {...bind('placement')}>
                  {Object.entries(placements).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            </div>

            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">Headline</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={labelClass}>
                  <span className="text-xs text-slate-600 dark:text-zinc-400">Start</span>
                  <input type="text" {...bind('headlinePrefix')} />
                </label>
                <label className={labelClass}>
                  <span className="text-xs text-slate-600 dark:text-zinc-400">Highlighted text</span>
                  <input type="text" {...bind('headlineHighlight')} />
                </label>
                <label className={labelClass}>
                  <span className="text-xs text-slate-600 dark:text-zinc-400">End</span>
                  <input type="text" {...bind('headlineSuffix')} />
                </label>
              </div>
            </fieldset>

            <label className={labelClass}>
              <span>Description</span>
              <textarea rows={2} {...bind('description')} />
            </label>
            <div className={showButtonLabel ? 'grid gap-4 sm:grid-cols-2' : undefined}>
              <label className={labelClass}>
                <span>{draft.placement === 'dashboard-banner' ? 'Banner link' : 'Link URL'}</span>
                <input type="text" {...bind('ctaUrl')} />
              </label>
              {showButtonLabel && (
                <label className={labelClass}>
                  <span>Button label</span>
                  <input type="text" {...bind('ctaLabel')} />
                </label>
              )}
            </div>

            <ExtraOptions title="More content settings">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  <span>Badge text</span>
                  <input type="text" {...bind('eyebrow')} />
                </label>
                <label className={labelClass}>
                  <span>Feature labels</span>
                  <input type="text" value={featureText} placeholder="Separate labels with commas" className={promotionInput} onChange={(event) => {
                    const value = event.target.value;
                    setFeatureText(value);
                    updateDraft({ features: value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 6) });
                  }} />
                </label>
                <label className={labelClass}>
                  <span>Category</span>
                  <select {...bind('campaignCategory')}>
                    {PROMO_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label className={labelClass}>
                  <span>Festival or event name</span>
                  <input type="text" {...bind('festivalName')} />
                </label>
              </div>
            </ExtraOptions>
          </>
        )}

        {section === 'design' && (
          <>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Color theme</h3>
              <div className="flex flex-wrap gap-2">
                {PROMO_GRADIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={draft.gradientPreset === preset.id}
                    onClick={() => updateDraft({
                      gradientPreset: preset.id,
                      bgFrom: preset.bgFrom,
                      bgVia: preset.bgVia,
                      bgTo: preset.bgTo,
                      eyebrowColor: preset.eyebrowColor,
                      highlightColor: preset.highlightColor,
                      ctaBgColor: preset.ctaBgColor || '',
                    })}
                    style={{ background: 'linear-gradient(90deg, ' + preset.bgFrom + ', ' + preset.bgTo + ')' }}
                    className="cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 aria-pressed:ring-2 aria-pressed:ring-cyan-600 aria-pressed:ring-offset-2 dark:ring-offset-zinc-900"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
            <ExtraOptions title="Custom colors">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {colors.map(({ key, label, fallback, optional }) => {
                  const value = draft[key] || fallback;
                  return (
                    <div key={key} className="flex items-end gap-2">
                      <label className={labelClass + ' min-w-0 flex-1'}>
                        <span>{label}</span>
                        <input
                          type="text"
                          value={draft[key] || (optional ? '' : fallback)}
                          placeholder={optional ? 'Auto' : fallback}
                          onChange={(event) => updateDraft({ [key]: event.target.value, gradientPreset: 'custom' })}
                          className={promotionInput + ' font-mono'}
                        />
                      </label>
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(value) ? value : fallback}
                        onChange={(event) => updateDraft({ [key]: event.target.value, gradientPreset: 'custom' })}
                        aria-label={label + ' color picker'}
                        className="size-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 dark:border-zinc-700"
                      />
                    </div>
                  );
                })}
              </div>
              {draft.ctaBgColor && (
                <button type="button" onClick={() => updateDraft({ ctaBgColor: '' })} className={promotionSecondary}>Reset button color</button>
              )}
            </ExtraOptions>
            <div className={insetClass}>
              <h3 className="text-sm font-semibold">Artwork</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  <span>Image layout</span>
                  <select {...bind('imageMode')}>
                    {Object.entries(imageModes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label className={labelClass}>
                  <span>Image URL</span>
                  <input type="text" {...bind('imageUrl')} />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className={promotionSecondary + ' focus-within:outline-2 focus-within:outline-cyan-600'}>
                  <Upload aria-hidden="true" className="size-4" />
                  <span>{uploadingImage ? 'Uploading…' : 'Upload image'}</span>
                  <input type="file" accept="image/*" className="sr-only" disabled={uploadingImage} onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    handleUploadImage(file);
                  }} />
                </label>
                <button type="button" disabled={uploadingImage} onClick={() => { setErrorMsg(''); setMediaModalOpen(true); }} className={promotionSecondary}>
                  Choose from File Manager
                </button>
              </div>
            </div>
          </>
        )}

        {section === 'audience' && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className={labelClass}>
                <span>Countries</span>
                <select {...bind('countryScope')}>
                  <option value="all">All countries</option>
                  <option value="specific">Specific countries</option>
                </select>
              </label>
              <label className={labelClass}>
                <span>Pages</span>
                <select {...bind('targetScope')}>
                  {Object.entries(pageScopes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                <span>Visitors</span>
                <select {...bind('audience')}>
                  <option value="all">All visitors</option>
                  <option value="logged-in">Logged-in students</option>
                  <option value="guests">Guests</option>
                </select>
              </label>
            </div>
            {draft.countryScope === 'specific' && (
              <PromoCountryPicker
                countries={draft.targetCountries}
                onChange={(targetCountries) => updateDraft({ targetCountries })}
                darkMode={darkMode}
                inputClass={promotionInput}
              >
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => updateDraft({ targetCountries: ['IN', 'NP', 'SG', 'MY'] })} className={chipClass}>Diwali countries</button>
                  <button type="button" onClick={() => updateDraft({ targetCountries: ['PK', 'AE', 'SA', 'BD', 'MY'] })} className={chipClass}>Eid countries</button>
                  <button type="button" onClick={() => updateDraft({ targetCountries: ['AU', 'GB', 'US', 'CA', 'NZ', 'IE'] })} className={chipClass}>Christmas countries</button>
                </div>
              </PromoCountryPicker>
            )}
            {draft.targetScope === 'custom' && (
              <div className={insetClass}>
                <h3 className="text-sm font-semibold">Page paths</h3>
                <div className="flex flex-wrap gap-2">
                  {COMMON_PROMO_ROUTES.map(({ path, label }) => (
                    <button key={path} type="button" aria-pressed={draft.targetPaths.includes(path)} onClick={() => toggleSelection('targetPaths', path)} className={chipClass}>
                      {label}
                    </button>
                  ))}
                  {draft.targetPaths.filter((path) => !COMMON_PROMO_ROUTES.some((route) => route.path === path)).map((path) => (
                    <button key={path} type="button" aria-label={'Remove ' + path} onClick={() => toggleSelection('targetPaths', path)} className={chipClass + ' max-w-full break-all'}>
                      {path} ×
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input aria-label="Custom page path" type="text" value={customPathInput} onChange={(event) => setCustomPathInput(event.target.value)} placeholder="/pricing" className={promotionInput} onKeyDown={(event) => {
                    if (event.key === 'Enter') { event.preventDefault(); addCustomPath(); }
                  }} />
                  <button type="button" onClick={addCustomPath} disabled={!customPathInput.trim()} className={promotionSecondary + ' shrink-0'}>Add path</button>
                </div>
              </div>
            )}
            {draft.placement !== 'dashboard-banner' && <ExtraOptions title="Display behavior">
              <div className="grid gap-3 sm:grid-cols-2">
                {overlay && (
                  <label className={labelClass}>
                    <span>Popup delay in seconds</span>
                    <input type="number" min={0} max={60} value={draft.delaySeconds} onChange={(event) => updateDraft({ delaySeconds: Number(event.target.value) || 0 })} className={promotionInput} />
                  </label>
                )}
                <label className={labelClass}>
                  <span>Frequency</span>
                  <select {...bind('frequency')}>
                    <option value="always-per-load">Every visit</option>
                    <option value="once-per-session">Once per session</option>
                    <option value="once-until-updated">Once until updated</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={Boolean(draft.dismissible)} onChange={(event) => updateDraft({ dismissible: event.target.checked })} className="size-4 accent-cyan-700" />
                Allow visitors to close the promotion
              </label>
            </ExtraOptions>}
          </>
        )}

        {section === 'schedule' && (
          <>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={Boolean(draft.enabled)} disabled={!previewDiscount && !draft.enabled}
                onChange={(event) => updateDraft({ enabled: event.target.checked })} className="size-4 accent-cyan-700" />
              Enable promotion
            </label>
            <div className="space-y-2">
              <PromotionScheduleField startsAt={draft.startsAt} endsAt={draft.endsAt} onChange={updateDraft} />
              <p className="text-xs text-slate-600 dark:text-zinc-400">Dates use your device’s time zone.</p>
            </div>
            <PromotionDiscountField
              discountId={draft.discountId}
              options={discountOptions}
              startsAt={draft.startsAt}
              endsAt={draft.endsAt}
              onChange={(discountId) => updateDraft({ discountId, ...(!discountId && { enabled: false }) })}
            />
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Days of the week (Pakistan time)</h3>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Schedule shortcuts">
                <button type="button" aria-pressed={!draft.scheduleDays.length} onClick={() => updateDraft({ scheduleDays: [] })} className={chipClass}>Every day</button>
                <button type="button" onClick={() => updateDraft({ scheduleDays: [5] })} className={chipClass}>Fridays only</button>
                <button type="button" onClick={() => updateDraft({ scheduleDays: [5, 6, 0] })} className={chipClass}>Friday to Sunday</button>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Select specific days">
                {PROMO_WEEKDAYS.map(({ day, short, label }) => (
                  <button key={day} type="button" aria-label={label} aria-pressed={draft.scheduleDays.includes(day)} onClick={() => toggleSelection('scheduleDays', day)} className={chipClass}>{short}</button>
                ))}
              </div>
            </div>
            <ExtraOptions title="Countdown timer">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={Boolean(draft.showCountdown)} onChange={(event) => updateDraft({ showCountdown: event.target.checked })} className="size-4 accent-cyan-700" />
                  Show countdown
                </label>
                <PromoRemainingClockBadge promo={draft} darkMode={darkMode} />
              </div>
              {draft.showCountdown && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {quickDurations.map((duration) => (
                      <button key={duration.label} type="button" onClick={() => applyDurationTimer(duration)} className={chipClass}>{duration.label}</button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { key: 'd', label: 'Days', max: 365 },
                      { key: 'h', label: 'Hours', max: 23 },
                      { key: 'm', label: 'Minutes', max: 59 },
                      { key: 's', label: 'Seconds', max: 59 },
                    ].map(({ key, label, max }) => (
                      <label key={key} className={labelClass}>
                        <span>{label}</span>
                        <input type="number" min={0} max={max} value={durationParts[key]} onChange={(event) => {
                          const value = Math.max(0, Math.min(max, Number(event.target.value) || 0));
                          applyDurationTimer({ ...durationParts, [key]: value });
                        }} className={promotionInput} />
                      </label>
                    ))}
                    <AdminDateTimeField
                      label="Exact end date and time"
                      value={toDatetimeLocalValue(draft.countdownEndsAt)}
                      onChange={(value) => {
                        const countdownEndsAt = value ? new Date(value).toISOString() : '';
                        updateDraft({ countdownEndsAt });
                        setDurationParts(getDurationParts({ ...draft, countdownEndsAt }));
                      }}
                      className="col-span-2"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelClass}>
                      <span>Countdown label</span>
                      <input type="text" {...bind('countdownLabel')} />
                    </label>
                    <label className={labelClass}>
                      <span>Rolling hours without an end date</span>
                      <input type="number" min={0} max={720} value={draft.rollingHours} onChange={(event) => {
                        const rollingHours = Number(event.target.value) || 0;
                        updateDraft({ rollingHours, countdownEndsAt: '' });
                        setDurationParts(getDurationParts({ rollingHours }));
                      }} className={promotionInput} />
                    </label>
                  </div>
                </>
              )}
            </ExtraOptions>
          </>
        )}
      </PromotionEditorLayout>

      {mediaModalOpen && (
        <FileManagerPicker
          purpose="image"
          darkMode={darkMode}
          uploading={uploadingImage}
          uploadError={errorMsg}
          onClose={() => setMediaModalOpen(false)}
          onUpload={async (file) => {
            if (await handleUploadImage(file)) setMediaModalOpen(false);
          }}
          onSelect={({ fileUrl }) => {
            setImage(fileUrl);
            setMediaModalOpen(false);
          }}
        />
      )}
    </>
  );
}
