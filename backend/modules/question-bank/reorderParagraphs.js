export const REORDER_TASK = 'reorder-paragraphs';
export const MIN_REORDER_PARAGRAPHS = 4;
export const REORDER_PARAGRAPH_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function reorderQuestionError(paragraphs) {
  if (!Array.isArray(paragraphs) || paragraphs.length < MIN_REORDER_PARAGRAPHS || paragraphs.length > REORDER_PARAGRAPH_IDS.length) {
    return `Enter ${MIN_REORDER_PARAGRAPHS} to ${REORDER_PARAGRAPH_IDS.length} paragraphs.`;
  }
  if (paragraphs.some((paragraph) => typeof paragraph?.text !== 'string' || !paragraph.text.trim())) {
    return 'Enter text in every paragraph box.';
  }
  if (paragraphs.some(({ id }) => typeof id !== 'string' || !id.trim()) || new Set(paragraphs.map(({ id }) => id)).size !== paragraphs.length) {
    return 'Each paragraph must have a unique ID.';
  }
  if (paragraphs.some(({ correctOrder }) => !Number.isInteger(correctOrder) || correctOrder < 1 || correctOrder > paragraphs.length) ||
      new Set(paragraphs.map(({ correctOrder }) => correctOrder)).size !== paragraphs.length) {
    return `Use each correct order number from 1 to ${paragraphs.length} once.`;
  }
  return '';
}

export function getReorderParagraphs(modelAnswer) {
  if (!Array.isArray(modelAnswer?.reorderParagraphs)) return [];
  const seen = new Set();
  return modelAnswer.reorderParagraphs.filter((paragraph) => {
    if (typeof paragraph?.id !== 'string' || !paragraph.id.trim() || seen.has(paragraph.id) ||
        typeof paragraph.text !== 'string' || !paragraph.text.trim()) return false;
    seen.add(paragraph.id);
    return true;
  });
}

export function getCorrectParagraphIds(paragraphs) {
  return [...paragraphs].sort((a, b) => a.correctOrder - b.correctOrder).map(({ id }) => id);
}

export function getParagraphLabel(index) {
  return REORDER_PARAGRAPH_IDS[index] ?? String(index + 1);
}

export function getReorderReview(breakdown) {
  const review = breakdown?.reorderReview;
  const score = review?.score ?? breakdown?.matchedPairs;
  const max = review?.max ?? breakdown?.totalPairs;
  if (!Number.isInteger(score) || !Number.isInteger(max) || max < 1 || score < 0 || score > max) return undefined;

  const readList = (items) => Array.isArray(items) && items.every((item) => typeof item === 'string')
    ? items.slice(0, REORDER_PARAGRAPH_IDS.length) : undefined;
  return {
    score,
    max,
    promptItems: readList(review?.promptItems),
    correctOrder: readList(review?.correctOrder),
    userOrder: readList(review?.userOrder),
    pairStatuses: readList(review?.pairStatuses)?.map((status) => status === 'good' || status === 'bad' ? status : null),
  };
}
