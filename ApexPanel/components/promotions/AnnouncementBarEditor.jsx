import { lazy, Suspense, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import { CalendarDays, FileText, Globe, Monitor, Palette, Smartphone } from 'lucide-react';
import {
  ANNOUNCEMENT_BAR_STYLES,
  normalizeAnnouncementBarStyle,
} from '../../../backend/shared/announcementBarStyles.js';
import { announcementMessageFields, ANNOUNCEMENT_MESSAGE_LIMIT } from '../../../backend/shared/announcementMessage.js';
import { plainPassageDocument } from '../../../backend/modules/question-bank/questionPassage.js';
import { createPromoObject } from '../../../frontend/src/promotions/promoPresets';
import TopAnnouncementBar from '../../../frontend/src/promotions/TopAnnouncementBar';
import PromoCountryPicker from './PromoCountryPicker';
import PromotionDiscountField from './PromotionDiscountField';
import PromotionEditorLayout, { promotionInput, promotionPanel, promotionSecondary } from './PromotionEditorLayout';
import PromotionPreview from './PromotionPreview';
import PromotionScheduleField from './PromotionScheduleField';

const QuestionPassageEditor = lazy(() => import('../../plugins/tiptap/QuestionPassageEditor'));

const sections = [
  { id: 'content', label: 'Message', Icon: FileText },
  { id: 'design', label: 'Style', Icon: Palette },
  { id: 'audience', label: 'Audience', Icon: Globe },
  { id: 'schedule', label: 'Schedule', Icon: CalendarDays },
];

const previewSizes = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
];

function legacyMessageDocument({ description = '', headlineHighlight = '' }) {
  const document = plainPassageDocument(description);
  if (headlineHighlight) {
    const paragraph = document.content[0];
    const text = description ? headlineHighlight + ' ' : headlineHighlight;
    paragraph.content = [{ type: 'text', text, marks: [{ type: 'bold' }] }, ...(paragraph.content || [])];
  }
  return document;
}

export default function AnnouncementBarEditor({ initialPromo, discountOptions, darkMode, saving, saveError, onSave, onCancel }) {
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
  const [section, setSection] = useState('content');
  const [editorRevision, setEditorRevision] = useState(0);
  const [validationError, setValidationError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSize, setPreviewSize] = useState('desktop');
  const announcementStyle = normalizeAnnouncementBarStyle(draft.announcementStyle);
  const message = announcementMessageFields(draft.messageDocument);
  const previewDiscount = discountOptions.records.find((discount) => discount.id === draft.discountId);

  function updateDraft(patch) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setValidationError('');
  }

  function showError(message, sectionId) {
    setValidationError(message);
    setSection(sectionId);
  }

  function handleSave() {
    if (!message?.description) {
      showError('Enter an announcement message.', 'content');
      return;
    }
    if (message.description.length > ANNOUNCEMENT_MESSAGE_LIMIT) {
      showError('Announcement messages can be up to ' + ANNOUNCEMENT_MESSAGE_LIMIT + ' characters.', 'content');
      return;
    }
    if (draft.countryScope === 'specific' && !draft.targetCountries.length) {
      showError('Select at least one target country.', 'audience');
      return;
    }
    if (draft.startsAt && draft.endsAt && Date.parse(draft.endsAt) <= Date.parse(draft.startsAt)) {
      showError('The end time must be after the start time.', 'schedule');
      return;
    }
    onSave({
      ...draft,
      ...message,
      announcementStyle,
      targetCountries: draft.countryScope === 'specific' ? draft.targetCountries : [],
      updatedAt: new Date().toISOString(),
    });
  }

  return (
    <PromotionEditorLayout
      title={initialPromo ? 'Edit announcement bar' : 'New announcement bar'}
      sections={sections}
      section={section}
      onSectionChange={setSection}
      saving={saving}
      saveLabel={initialPromo ? 'Save changes' : 'Save announcement bar'}
      onSave={handleSave}
      onCancel={onCancel}
      error={validationError || saveError}
      previewOpen={previewOpen}
      onTogglePreview={() => setPreviewOpen(!previewOpen)}
      preview={(
        <section aria-label="Announcement preview" className={promotionPanel + ' space-y-3 p-3 sm:p-4'}>
          <div role="group" aria-label="Preview size" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-zinc-900">
            {previewSizes.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={previewSize === id}
                onClick={() => setPreviewSize(id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-cyan-600 aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-zinc-700"
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
          <div className={previewSize === 'mobile' ? 'mx-auto max-w-[375px]' : undefined}>
            <PromotionPreview
              promo={{
                placement: 'top-bar',
                announcementStyle,
                discount: previewDiscount,
                messageDocument: message?.description ? message.messageDocument : null,
                description: 'Your announcement message appears here.',
              }}
            />
          </div>
        </section>
      )}
    >
      {section === 'content' && (
        <>
          {!initialPromo && (
            <button type="button" onClick={() => {
              updateDraft({
                countryScope: 'specific',
                messageDocument: legacyMessageDocument({
                  headlineHighlight: 'Local Payments',
                  description: 'Now available! Pay easily with no extra charges, transaction fees, or hidden costs!',
                }),
              });
              setEditorRevision((previous) => previous + 1);
            }} className={promotionSecondary}>
              Use local payments template
            </button>
          )}
          <div className="space-y-1.5">
            <p id="announcement-message-label" className="text-sm font-medium">Announcement text</p>
            <Suspense fallback={<CyanBarsLoader compact label="Loading message editor" />}>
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
            <p className="text-right text-xs text-slate-600 dark:text-zinc-400">{message?.description.length || 0} / {ANNOUNCEMENT_MESSAGE_LIMIT} characters</p>
          </div>
        </>
      )}

      {section === 'design' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(ANNOUNCEMENT_BAR_STYLES).map(([id, label]) => (
            <label
              key={id}
              className="flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 hover:border-cyan-600 focus-within:ring-2 focus-within:ring-cyan-600 has-checked:border-cyan-600 dark:border-zinc-700 dark:has-checked:border-cyan-500"
            >
              <div aria-hidden="true" className="grid flex-1">
                <TopAnnouncementBar promo={{ announcementStyle: id, headlineHighlight: 'Notice', description: 'Sample message' }} />
              </div>
              <span className="flex items-center gap-2 px-3 py-3 text-sm font-semibold">
                <input type="radio" name="announcementStyle" value={id} checked={announcementStyle === id} onChange={() => updateDraft({ announcementStyle: id })} className="accent-cyan-700" />
                {label}
              </span>
            </label>
          ))}
        </div>
      )}

      {section === 'audience' && (
        <>
          <label className="block max-w-xs space-y-1.5 text-sm font-medium">
            <span>Countries</span>
            <select value={draft.countryScope} onChange={(event) => updateDraft({ countryScope: event.target.value })} className={promotionInput}>
              <option value="all">All countries</option>
              <option value="specific">Specific countries</option>
            </select>
          </label>
          {draft.countryScope === 'specific' && (
            <PromoCountryPicker countries={draft.targetCountries} onChange={(targetCountries) => updateDraft({ targetCountries })} darkMode={darkMode} inputClass={promotionInput} />
          )}
        </>
      )}

      {section === 'schedule' && (
        <>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => updateDraft({ enabled: event.target.checked })} className="size-4 accent-cyan-700" />
            Enable announcement bar
          </label>
          <div className="space-y-2">
            <PromotionScheduleField startsAt={draft.startsAt} endsAt={draft.endsAt} onChange={updateDraft} />
            <p className="text-xs text-slate-600 dark:text-zinc-400">Leave both dates blank to keep the bar visible until paused. Dates use your device’s time zone.</p>
          </div>
          <PromotionDiscountField
            optional
            discountId={draft.discountId}
            options={discountOptions}
            startsAt={draft.startsAt}
            endsAt={draft.endsAt}
            onChange={(discountId) => updateDraft({ discountId })}
          />
        </>
      )}
    </PromotionEditorLayout>
  );
}
