import { analyzeContent, checkHeadings, checkSingleH1, detectIntent } from '@power-seo/content-analysis';
import { calculateKeywordDensity, getTextStatistics } from '@power-seo/core';
import { analyzeReadability, automatedReadability, colemanLiau, gunningFog } from '@power-seo/readability';
import { getFocusKeywords, MAX_FOCUS_KEYWORDS } from '../../../backend/shared/pageSeo.js';

const METADATA_CHECKS = new Set([
  'title-presence', 'title-keyphrase', 'meta-description-presence', 'meta-description-keyphrase', 'canonical-url',
  'keyphrase-slug', 'keyphrase-length', 'keyphrase-title-position', 'url-length', 'headline-analyzer',
  'title-number', 'title-sentiment', 'title-power-word', 'previously-used-keyphrase',
  'intent-keyword-classification', 'intent-sub-type', 'intent-modifier-analysis', 'intent-multi-detection',
  'intent-title-match', 'intent-meta-match',
]);

export function readSeoPageContent(main) {
  const body = main.cloneNode(true);
  body.querySelectorAll('script, style, template, [data-power-seo-page]').forEach((element) => element.remove());
  return body.innerHTML;
}

export function focusKeywordAnalysis(seo) {
  const [focusKeyphrase = '', ...secondaryKeyphrases] = getFocusKeywords(seo).slice(0, MAX_FOCUS_KEYWORDS);
  return { focusKeyphrase, secondaryKeyphrases };
}

export function analyzePageContent(input) {
  const hasContent = input.content != null;
  const { results: checks } = analyzeContent({ ...input, content: input.content ?? '' });
  // An SEO title is metadata. Count only the headings actually rendered in the body.
  const headingInput = { ...input, title: undefined };
  const headings = hasContent ? new Map([
    ...checkHeadings(headingInput), checkSingleH1(headingInput),
  ].map((check) => [check.id, check])) : null;
  const checksToShow = hasContent ? checks : checks.filter(({ id }) => METADATA_CHECKS.has(id));
  const results = checksToShow.map((check) => {
    if (check.id === 'aeo-structured-data-hints' && check.status !== 'na') {
      return { ...check, description: check.status === 'good' ? 'Multiple structured patterns make this page easier to scan.'
        : 'Use relevant comparison tables, ordered steps, or lists to make answers easier to extract.' };
    }
    return headings?.get(check.id) ?? check;
  });
  const applicable = results.filter(({ status }) => status !== 'na');
  const maximum = applicable.reduce((total, { maxScore }) => total + maxScore, 0);
  const points = applicable.reduce((total, { score }) => total + score, 0);
  const intent = input.focusKeyphrase ? detectIntent(input.focusKeyphrase) : null;
  let readability;
  let keywordCoverage = [];
  if (hasContent) {
    const stats = getTextStatistics(input.content);
    if (stats.wordCount && stats.sentenceCount) {
      readability = {
        ...analyzeReadability({ content: input.content, locale: input.locale }),
        words: stats.wordCount, sentences: stats.sentenceCount, paragraphs: stats.paragraphCount,
        fog: gunningFog(input.content), colemanLiau: colemanLiau(stats, input.content), ari: automatedReadability(stats),
      };
    }
    keywordCoverage = [...new Set([input.focusKeyphrase, ...(input.secondaryKeyphrases || [])].filter(Boolean))]
      .map((keyword) => calculateKeywordDensity(keyword, input.content));
  }
  return { score: maximum ? Math.round(100 * points / maximum) : 0, results, readability, keywordCoverage, intent };
}

export function contentAnalysisSettings(analysis = {}, context = {}, snapshot) {
  const settings = { ...context, ...analysis };
  const split = (list) => list?.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 15);
  const attributedAuthor = snapshot?.schema?.find((item) => item.author && !Array.isArray(item.author))?.author;
  const name = settings.authorName || attributedAuthor?.name || snapshot?.author;
  const author = typeof name === 'string' ? {
    name,
    bio: settings.authorBio || (typeof attributedAuthor?.description === 'string' ? attributedAuthor.description : undefined),
    url: settings.authorUrl || (typeof attributedAuthor?.url === 'string' ? attributedAuthor.url : undefined),
    jobTitle: settings.authorJobTitle || (typeof attributedAuthor?.jobTitle === 'string' ? attributedAuthor.jobTitle : undefined),
    knowsAbout: split(settings.authorTopics),
  } : undefined;
  return {
    expectedIntent: settings.expectedIntent,
    contentCategory: settings.contentCategory,
    locale: settings.language || snapshot?.locale || 'en',
    author,
    editorialReviewer: settings.reviewerName ? { name: settings.reviewerName, credentials: settings.reviewerCredentials, url: settings.reviewerUrl } : undefined,
    publishDate: settings.publishedOn || snapshot?.publishDate,
    modifiedDate: settings.updatedOn || snapshot?.modifiedDate,
    privacyPolicyUrl: settings.privacyPolicyUrl || (snapshot ? '/privacy-policy' : undefined),
    correctionPolicyUrl: settings.correctionPolicyUrl,
    isPillarContent: settings.isPillarContent,
    isSponsored: settings.isSponsored,
    hasAffiliateLinks: settings.hasAffiliateLinks || snapshot?.hasAffiliateLinks,
  };
}
