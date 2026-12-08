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

export default function analyzePublicPage(pageDocument, main, path, focusKeyphrase) {
  const body = main.cloneNode(true);
  body.querySelectorAll('script, style, template, [data-power-seo-page]').forEach((element) => element.remove());

  return analyzePageContent({
    title: pageDocument.title.trim(),
    metaDescription: pageDocument.querySelector('meta[name="description"]')?.content.trim() || '',
    canonicalUrl: pageDocument.querySelector('link[rel="canonical"]')?.href,
    siteUrl: pageDocument.location.origin,
    slug: path,
    content: body.innerHTML,
    focusKeyphrase,
  });
}

export function analyzePageContent(input) {
  const checks = [checkTitle, checkMetaDescription, checkCanonicalUrl, checkImages, checkLinks,
    checkWordCount, checkKeyphraseUsage, checkKeyphraseSlug];
  const results = [
    ...checks.flatMap((check) => check(input)),
    // Power SEO otherwise counts the browser title as an extra H1.
    ...checkHeadings({ ...input, title: undefined }),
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
