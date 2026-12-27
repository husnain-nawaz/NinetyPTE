export const COMMUNITY_PAGE_SIZE = 5;
export const COMMUNITY_DISPLAY_LIMIT = 500;
export const COMMUNITY_SCORE_LOOKBACK = 1000;

export function communityPageInput(query) {
  const offset = Number(query.offset ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset >= COMMUNITY_DISPLAY_LIMIT) return null;
  return { offset };
}

export function communityPageResult(rows, { offset }) {
  const size = Math.min(COMMUNITY_DISPLAY_LIMIT - offset, COMMUNITY_PAGE_SIZE);
  return { items: rows.slice(0, size), nextOffset: rows.length > size && offset + size < COMMUNITY_DISPLAY_LIMIT ? offset + size : null };
}
