import { useState } from 'react';
import {
  article, blogPosting, brand, breadcrumbList, course, event, faqPage, howTo, imageObject, itemList, jobPosting,
  localBusiness, newsArticle, organization, person, product, recipe, review, schemaGraph, service,
  siteNavigationElement, softwareApp, toJsonLdString, validateSchema, videoObject, webSite,
} from '@power-seo/schema';
import { BUTTON, INPUT, MUTED } from './seoStyles';
import { schemaEntries } from './seoInspection';

const TEMPLATES = {
  Article: ({ title, ...page }) => article({ headline: title, ...page }),
  BlogPosting: ({ title, ...page }) => blogPosting({ headline: title, ...page }),
  NewsArticle: ({ title, ...page }) => newsArticle({ headline: title, ...page }),
  Brand: ({ title }) => brand({ name: title }),
  BreadcrumbList: ({ title, url }) => breadcrumbList([{ name: 'Home', url: new URL('/', url).href }, { name: title, url }]),
  Course: ({ title, description }) => course({ name: title, description, provider: { '@type': 'Organization', name: 'NinetyPTE' } }),
  Event: ({ title, description }) => event({ name: title, description, startDate: '', location: { '@type': 'Place', name: '' } }),
  FAQPage: () => faqPage([{ question: '', answer: '' }]),
  HowTo: ({ title, description }) => howTo({ name: title, description, step: [{ '@type': 'HowToStep', text: '' }] }),
  ImageObject: ({ title, image }) => imageObject({ name: title, contentUrl: image || '' }),
  ItemList: ({ title, url }) => itemList({ name: title, itemListElement: [{ '@type': 'ListItem', position: 1, name: title, url }] }),
  JobPosting: ({ title, description }) => jobPosting({ title, description, datePosted: '', hiringOrganization: { '@type': 'Organization', name: '' } }),
  LocalBusiness: ({ title, url }) => localBusiness({ name: title, url, address: { '@type': 'PostalAddress', addressLocality: '' } }),
  Organization: ({ url }) => organization({ name: 'NinetyPTE', url: new URL('/', url).href }),
  Person: () => person({ name: '', jobTitle: '' }),
  Product: ({ title, description, image }) => product({ name: title, description, image: image || '' }),
  Recipe: ({ title, image }) => recipe({ name: title, image: image || '', recipeIngredient: [''] }),
  Review: () => review({ itemReviewed: { '@type': 'Thing', name: '' }, author: { '@type': 'Person', name: '' }, reviewBody: '' }),
  Service: ({ title, description, url }) => service({ name: title, description, url }),
  SiteNavigationElement: ({ title, url }) => siteNavigationElement({ name: title, url }),
  SoftwareApplication: ({ title, description }) => softwareApp({ name: title, description, operatingSystem: '' }),
  VideoObject: ({ title, description, image }) => videoObject({ name: title, description, thumbnailUrl: image || '', uploadDate: '' }),
  WebSite: ({ url }) => webSite({ name: 'NinetyPTE', url: new URL('/', url).href }),
};

export default function SeoSchemaTools({ head, value, onTemplate }) {
  const [type, setType] = useState('Course');
  const entries = schemaEntries(value);
  const validation = entries.length ? validateSchema(entries) : null;
  const issues = validation?.issues || [];

  function insert(append) {
    const template = TEMPLATES[type]({ title: head.title, description: head.description, url: head.canonicalUrl, image: head.social.image });
    onTemplate(toJsonLdString(append && entries.length ? schemaGraph([...entries, template]) : template, true));
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
      <label className="block text-sm font-semibold">Schema template
        <select value={type} onChange={(event) => setType(event.target.value)} className={INPUT}>
          {Object.keys(TEMPLATES).map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => insert(false)} className={BUTTON}>Use template</button>
        {entries.length > 0 && <button type="button" onClick={() => insert(true)} className={BUTTON}>Add to schema graph</button>}
      </div>
      <p className={MUTED}>Fill template fields with information visible on the page before saving.</p>
      {validation && (
        <details open={issues.length > 0 || undefined} className="text-xs">
          <summary className="cursor-pointer font-semibold">{issues.length ? `Schema validation (${issues.length})` : 'Schema validation passed'}</summary>
          {issues.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-700 dark:text-zinc-300">{issues.map(({ field, message }, index) => <li key={`${field}-${index}`}>{field ? `${field} — ` : ''}{message}</li>)}</ul>}
        </details>
      )}
    </div>
  );
}
