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
  const saved = writeLocalDraft(details.path, applyLandingPageDetails(draft, details));
  if (saved && details.path !== previousPath) clearLocalDraft(previousPath);
  return saved;
}
