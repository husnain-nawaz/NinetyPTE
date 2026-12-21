import { useId } from 'react';
import { AlignLeft, CodeXml, FolderOpen, Globe2, Search, Share2, SlidersHorizontal, SquarePen } from 'lucide-react';
import { getBlogPagePath, LANDING_NAME_MAX_LENGTH } from '../../../backend/shared/cmsPages.js';
import { IMAGE_PREVIEW_SIZES, SEO_ANALYSIS_LIMITS, SEO_INTENTS, SEO_JSON_LD_LIMIT, SEO_LIMITS, SEO_SCHEMA_TYPES } from '../../../backend/shared/pageSeo.js';
import PermalinkField from '../puck/PermalinkField';
import SeoSchemaTools from './SeoSchemaTools';
import { BUTTON, CARD, INPUT, TAB } from './seoStyles';

const SECTIONS = [
  { id: 'search', label: 'Search', Icon: Search },
  { id: 'social', label: 'Social', Icon: Share2 },
  { id: 'indexing', label: 'Indexing', Icon: Globe2 },
  { id: 'schema', label: 'Schema', Icon: CodeXml },
  { id: 'analysis', label: 'Audit settings', Icon: SlidersHorizontal },
];

const SCHEMA_LABELS = {
  none: 'Disabled', WebPage: 'Web page', AboutPage: 'About page', ContactPage: 'Contact page',
  Article: 'Article', BlogPosting: 'Blog post', custom: 'Custom JSON-LD',
};

function Field({ name, label, draft, onChange, placeholder, multiline = false, recommended, invalid, invalidMessage = 'Enter a site path or a full HTTPS URL.', type, limits = SEO_LIMITS }) {
  const Input = multiline ? 'textarea' : 'input';
  const value = draft[name] ?? '';
  const errorId = useId();
  return (
    <label className="block text-sm font-semibold">
      <span className="flex items-baseline justify-between gap-2">
        {label}
        {recommended && <span className="seo-field-counter shrink-0 text-[11px] font-medium tabular-nums" data-over={value.length > recommended} title="Current length and suggested limit">{value.length} / {recommended}</span>}
      </span>
      <Input
        className={INPUT}
        rows={multiline ? 3 : undefined}
        type={type}
        maxLength={limits[name]}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
      />
      {invalid && <span id={errorId} className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{invalidMessage}</span>}
    </label>
  );
}

function Toggle({ label, help, name, draft, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{help}</span>
      </span>
      <input type="checkbox" role="switch" aria-label={label} checked={Boolean(draft[name])} onChange={(event) => onChange(name, event.target.checked)}
        className="relative mt-0.5 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 transition before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-teal-700 checked:before:translate-x-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 dark:bg-zinc-700 dark:checked:bg-teal-600" />
    </label>
  );
}

export default function SeoFields({ section, onSection, draft, onChange, onPatch, defaults, head, page, path, pageName, identity, onIdentityChange, heading, readOnly, disabled, invalid, onPickImage }) {
  const fields = { draft, onChange };
  const analysis = { draft: draft.analysis || {}, onChange: (field, value) => onChange('analysis', { ...draft.analysis, [field]: value }) };
  return (
    <section aria-labelledby="seo-editor-title" className={CARD}>
      <div className="space-y-3 px-4 pt-4 sm:px-5">
        <div className="seo-section-header">
          <div className="seo-section-label"><span className="seo-section-icon"><SquarePen aria-hidden="true" /></span><h2 id="seo-editor-title" className="seo-section-title">Page settings</h2></div>
          {readOnly && <span className="seo-muted text-xs font-semibold">View only</span>}
        </div>
        <div role="group" aria-label="SEO settings sections" className="seo-editor-tabs">
          {SECTIONS.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={section === id} onClick={() => onSection(id)} className={TAB}>
              <Icon aria-hidden="true" className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <fieldset disabled={readOnly || disabled} className="min-w-0 space-y-5 p-4 sm:p-5">
        {section === 'search' && (
          <>
            <div className="space-y-4 rounded-xl border border-slate-200 p-3 dark:border-zinc-700 sm:p-4">
              {page.canEditContent && <Field name="pageTitle" label={getBlogPagePath(path) ? 'Post title' : 'Page name'}
                draft={identity} onChange={onIdentityChange} placeholder={pageName} limits={{ pageTitle: LANDING_NAME_MAX_LENGTH }} />}
              <PermalinkField path={page.path} slug={identity.slug} editable={page.canEditPermalink} published={page.status === 'published'}
                lockedReason={page.canEditContent ? undefined : 'Changing the URL requires page editor access.'}
                onChange={(value) => onIdentityChange('slug', value)} />
            </div>
            <div className="space-y-1.5">
              <Field {...fields} name="title" label="Browser tab and search title" recommended={60} placeholder={defaults.title} />
              {heading && !readOnly && <button type="button" className="seo-link inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold hover:underline" onClick={() => onChange('title', heading.slice(0, SEO_LIMITS.title))}><AlignLeft aria-hidden="true" className="size-3.5" /> Use page heading</button>}
            </div>
            <Field {...fields} name="description" label="Meta description" recommended={160} multiline placeholder={defaults.description} />
            <div className="space-y-1.5"><Field {...fields} name="focusKeyphrase" label="Focus keyphrase" placeholder="e.g. PTE Core speaking practice" />
              <p className="seo-muted text-xs">Used to evaluate keyword coverage in the page audit.</p></div>
          </>
        )}
        {section === 'social' && (
          <>
            <Field {...fields} name="socialTitle" label="Open Graph title" placeholder={head.title} />
            <Field {...fields} name="socialDescription" label="Open Graph description" multiline placeholder={head.description} />
            <Field {...fields} name="socialImage" label="Open Graph image URL" placeholder={defaults.social.image || '/images/share.jpg'} invalid={invalid.has('socialImage')} />
            {onPickImage && <button type="button" onClick={() => onPickImage('socialImage')} className={BUTTON}><FolderOpen aria-hidden="true" className="size-4" />Choose social image</button>}
            <Field {...fields} name="socialImageAlt" label="Social image description" placeholder="Describe the image for screen readers" />
            <details open={Boolean(draft.twitterTitle || draft.twitterDescription || draft.twitterImage || invalid.has('twitterImage')) || undefined} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
              <summary className="cursor-pointer text-sm font-semibold">X card overrides</summary>
              <Field {...fields} name="twitterTitle" label="X title" placeholder={head.social.title} />
              <Field {...fields} name="twitterDescription" label="X description" multiline placeholder={head.social.description} />
              <Field {...fields} name="twitterImage" label="X image URL" placeholder={head.social.image || '/images/share.jpg'} invalid={invalid.has('twitterImage')} />
              {onPickImage && <button type="button" onClick={() => onPickImage('twitterImage')} className={BUTTON}><FolderOpen aria-hidden="true" className="size-4" />Choose X image</button>}
              <Field {...fields} name="twitterImageAlt" label="X image description" placeholder="Describe the image for screen readers" />
            </details>
          </>
        )}
        {section === 'indexing' && (
          <>
            <Field {...fields} name="canonicalUrl" label="Canonical URL" placeholder={`${window.location.origin}${path}`} invalid={invalid.has('canonicalUrl')} />
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3 dark:divide-zinc-800 dark:border-zinc-700">
              <Toggle {...fields} name="noIndex" label="Prevent indexing" help="Ask search engines to keep this page out of search results." />
              <Toggle {...fields} name="noFollow" label="Prevent link following" help="Ask crawlers to avoid following links from this page." />
              <Toggle {...fields} name="noSnippet" label="Hide search snippet" help="Ask search engines to omit text snippets and video previews." />
              <Toggle {...fields} name="excludeFromSitemap" label="Exclude from XML sitemap" help="Remove this URL from the sitemap while keeping its indexing settings." />
            </div>
            <label className="block text-sm font-semibold">
              Search image preview size
              <select value={draft.imagePreview || ''} onChange={(event) => onChange('imagePreview', event.target.value)} className={INPUT}>
                <option value="">Search engine default</option>
                {IMAGE_PREVIEW_SIZES.map((size) => <option value={size} key={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
              </select>
            </label>
            <p className="break-words rounded-xl bg-slate-100 px-3 py-2 font-mono text-xs text-slate-700 dark:bg-zinc-950 dark:text-zinc-300">{head.robots}</p>
          </>
        )}
        {section === 'schema' && (
          <>
            <label className="block text-sm font-semibold">
              Structured data type
              <select value={draft.schemaType || ''} onChange={(event) => onChange('schemaType', event.target.value)} className={INPUT}>
                <option value="">Automatic ({path.startsWith('/blog/') ? 'Blog post' : 'Web page'})</option>
                {SEO_SCHEMA_TYPES.map((type) => <option key={type} value={type}>{SCHEMA_LABELS[type]}</option>)}
              </select>
            </label>
            {draft.schemaType === 'custom' ? (
              <label className="block text-sm font-semibold">
                Schema.org JSON-LD
                <textarea className={`${INPUT} font-mono text-xs`} rows={10} spellCheck={false} maxLength={SEO_JSON_LD_LIMIT}
                  value={draft.schemaJson || ''} onChange={(event) => onChange('schemaJson', event.target.value)} aria-invalid={invalid.has('schemaJson') || undefined}
                  placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "WebPage"\n}'} />
                {invalid.has('schemaJson') && <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">Use valid JSON with a Schema.org context and a type or typed graph.</span>}
              </label>
            ) : head.schema && (
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3 text-xs leading-relaxed text-slate-100">{JSON.stringify(JSON.parse(head.schema), null, 2)}</pre>
            )}
            <SeoSchemaTools head={head} value={draft.schemaType === 'custom' ? draft.schemaJson : head.schema}
              onTemplate={(schemaJson) => onPatch({ schemaType: 'custom', schemaJson })} />
            <a href="https://validator.schema.org/" target="_blank" rel="noreferrer" className={BUTTON}><CodeXml aria-hidden="true" className="size-4" /> Schema validator</a>
          </>
        )}
        {section === 'analysis' && (
          <>
            <Field {...analysis} limits={SEO_ANALYSIS_LIMITS} name="secondaryKeyphrases" label="Secondary keyphrases" placeholder="Separate related phrases with commas" />
            <label className="block text-sm font-semibold">Target search intent
              <select className={INPUT} value={analysis.draft.expectedIntent || ''} onChange={(event) => analysis.onChange('expectedIntent', event.target.value)}>
                <option value="">Detect from focus keyphrase</option>
                {SEO_INTENTS.map((intent) => <option value={intent} key={intent}>{intent.replaceAll('-', ' ')}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field {...analysis} limits={SEO_ANALYSIS_LIMITS} name="contentCategory" label="Content category" placeholder="e.g. PTE Core preparation" />
              <Field {...analysis} limits={SEO_ANALYSIS_LIMITS} name="language" label="Content language" placeholder="e.g. en or en-GB" invalid={invalid.has('language')} invalidMessage="Enter a language code such as en or en-GB." />
              <Field {...analysis} name="publishedOn" label="Published on" type="date" invalid={invalid.has('publishedOn')} invalidMessage="Enter a valid publication date." />
              <Field {...analysis} name="updatedOn" label="Last reviewed or updated" type="date" invalid={invalid.has('updatedOn')} invalidMessage="Enter a valid review date." />
            </div>
            <details className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
              <summary className="cursor-pointer text-sm font-semibold">Author, reviewer, and policies</summary>
              {[
                ['authorName', 'Author name'], ['authorJobTitle', 'Author position'], ['authorBio', 'Author bio'],
                ['authorUrl', 'Author profile URL'], ['authorTopics', 'Author specialties (comma-separated)'],
                ['reviewerName', 'Reviewer name'], ['reviewerCredentials', 'Reviewer credentials'], ['reviewerUrl', 'Reviewer profile URL'],
                ['correctionPolicyUrl', 'Corrections policy URL'], ['privacyPolicyUrl', 'Privacy policy URL'],
              ].map(([name, label]) => <Field key={name} {...analysis} limits={SEO_ANALYSIS_LIMITS} name={name} label={label} invalid={invalid.has(name)} />)}
            </details>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3 dark:divide-zinc-800 dark:border-zinc-700">
              <Toggle {...analysis} name="isPillarContent" label="Pillar content" help="Evaluate this as a primary resource within its topic." />
              <Toggle {...analysis} name="isSponsored" label="Sponsored content" help="Include the disclosure checks in the report." />
              <Toggle {...analysis} name="hasAffiliateLinks" label="Contains affiliate links" help="Check that the page discloses affiliate relationships." />
            </div>
          </>
        )}
      </fieldset>
    </section>
  );
}
