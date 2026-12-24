import { normalizePageSeo } from '../../../backend/shared/pageSeo.js';

export function prepareSeo(draft) {
  const preview = { ...draft };
  const invalid = new Set();
  for (const field of ['canonicalUrl', 'socialImage', 'twitterImage']) {
    if (normalizePageSeo({ [field]: draft[field] }) === null) {
      invalid.add(field);
      delete preview[field];
    }
  }
  if (draft.schemaType === 'custom' && !normalizePageSeo({ schemaType: 'custom', schemaJson: draft.schemaJson })) {
    invalid.add('schemaJson');
    preview.schemaType = 'none';
  }
  if (draft.analysis) {
    preview.analysis = {};
    for (const [field, value] of Object.entries(draft.analysis)) {
      if (normalizePageSeo({ analysis: { [field]: value } })) preview.analysis[field] = value;
      else invalid.add(field);
    }
  }
  return { normalized: normalizePageSeo(draft), preview: normalizePageSeo(preview) || {}, invalid };
}
