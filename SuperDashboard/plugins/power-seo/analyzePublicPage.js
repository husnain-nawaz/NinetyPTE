import {
  checkCanonicalUrl,
  checkHeadings,
  checkImages,
  checkKeyphraseSlug,
  checkKeyphraseUsage,
  checkLinks,
  checkMetaDescription,
  checkTitle,
  checkWordCount,
} from '@power-seo/content-analysis';

export function readSeoPageContent(main) {
  const body = main.cloneNode(true);
  body.querySelectorAll('script, style, template, [data-power-seo-page]').forEach((element) => element.remove());
  return body.innerHTML;
}

export function analyzePageContent(input) {
  const checks = [checkTitle, checkMetaDescription, checkCanonicalUrl, checkKeyphraseSlug];
  if (input.content != null) checks.push(checkImages, checkLinks, checkWordCount, checkKeyphraseUsage);
  const results = [
    ...checks.flatMap((check) => check(input)),
    // Power SEO otherwise counts the browser title as an extra H1.
    ...(input.content != null ? checkHeadings({ ...input, title: undefined }) : []),
  ].filter(({ status }) => status !== 'na');

  const maximum = results.reduce((total, { maxScore }) => total + maxScore, 0);
  const points = results.reduce((total, { score }) => total + score, 0);
  return {
    title: input.title,
    metaDescription: input.metaDescription,
    score: maximum ? Math.round(100 * points / maximum) : 0,
    results,
  };
}
