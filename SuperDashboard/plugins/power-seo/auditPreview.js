export const SEO_PREVIEW_PARAM = 'power-seo-preview';

export function isSeoDraftPreview(auditPreview) {
  return auditPreview && new URLSearchParams(window.location.search).get(SEO_PREVIEW_PARAM) === 'draft';
}
