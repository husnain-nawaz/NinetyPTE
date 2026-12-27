export const LEARNING_ACTIVITY_EVENT = 'ninetypte:learning-activity';

export function notifyLearningActivity() {
  window.dispatchEvent(new Event(LEARNING_ACTIVITY_EVENT));
  try {
    localStorage.setItem(LEARNING_ACTIVITY_EVENT, String(Date.now()));
  } catch {
    // The in-tab event still works in browsers that block local storage.
  }
}
