import { applyLandingPageDetails } from '../../../backend/shared/cmsPages.js';

const DRAFT_KEY_PREFIX = 'ninetypte_puck_draft_v1:';

export function readLocalDraft(path) {
  try {
    return JSON.parse(window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${path}`));
  } catch {
    return null;
  }
}

export function writeLocalDraft(path, data) {
  try {
    window.localStorage.setItem(`${DRAFT_KEY_PREFIX}${path}`, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalDraft(path) {
  try {
    window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${path}`);
  } catch {
    // Storage may be unavailable in the browser.
  }
}

export function updateLocalLandingDraft(previousPath, details) {
  const draft = readLocalDraft(previousPath);
  if (!Array.isArray(draft?.content)) return true;
  const updated = applyLandingPageDetails(draft, details);
  return details.path === previousPath ? writeLocalDraft(details.path, updated) : moveLocalPuckDraft(previousPath, details.path, updated);
}

export function moveLocalPuckDraft(previousPath, path, draft = readLocalDraft(previousPath)) {
  if (path === previousPath || !Array.isArray(draft?.content)) return true;
  const props = { ...draft.root?.props };
  const slug = props.permalinkSlug;
  if (slug === path.split('/').at(-1) || slug === previousPath.split('/').at(-1)) delete props.permalinkSlug;
  if (props.seo?.canonicalUrl === previousPath) props.seo = { ...props.seo, canonicalUrl: path };
  const saved = writeLocalDraft(path, { ...draft, root: { ...draft.root, props } });
  if (saved) clearLocalDraft(previousPath);
  return saved;
}
