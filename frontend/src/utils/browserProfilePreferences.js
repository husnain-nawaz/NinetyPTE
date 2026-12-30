const profilePrefsKey = 'ninetypte_student_profile_prefs';

export function readBrowserProfilePreferences(user) {
  if (!user?.id) return {};
  try {
    const key = `${profilePrefsKey}:user:${user.id}`;
    const scoped = localStorage.getItem(key);
    const recovered = (user.learningHistory?.recoveredProfileIds ?? []).map(id => `${profilePrefsKey}:user:${id}`)
      .filter(storageKey => localStorage.getItem(storageKey) !== null);
    if (recovered.length) {
      const previous = Object.assign({}, ...[...recovered].reverse().map(storageKey => JSON.parse(localStorage.getItem(storageKey))));
      const merged = { ...previous, ...JSON.parse(scoped || '{}') };
      localStorage.setItem(key, JSON.stringify(merged));
      recovered.forEach(storageKey => localStorage.removeItem(storageKey));
      return merged;
    }
    if (scoped) return JSON.parse(scoped) ?? {};
    if (user.profileRestarted) return {};
    const legacy = JSON.parse(localStorage.getItem(profilePrefsKey) || 'null');
    if (!legacy?.email || legacy.email.toLowerCase() !== user.email?.toLowerCase()) return {};
    localStorage.setItem(key, JSON.stringify(legacy));
    localStorage.removeItem(profilePrefsKey);
    return legacy;
  } catch {
    return {};
  }
}

export function saveBrowserProfilePreferences(user, patch) {
  if (!user?.id) return;
  try {
    const next = { ...readBrowserProfilePreferences(user), ...patch };
    localStorage.setItem(`${profilePrefsKey}:user:${user.id}`, JSON.stringify(next));
  } catch {
    // Browser-only settings may be unavailable in private browsing.
  }
}
