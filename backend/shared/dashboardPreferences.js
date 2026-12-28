export const DASHBOARD_TARGET_SKILLS = ['Listening', 'Reading', 'Speaking', 'Writing'];

export const DASHBOARD_TARGETS = {
  academic: [
    { id: 'vocational', label: 'Vocational', scores: [33, 36, 24, 29], legacyRange: '24 - 36' },
    { id: 'competent', label: 'Competent', scores: [47, 48, 54, 51], legacyRange: '50 - 58' },
    { id: 'proficient', label: 'Proficient', scores: [58, 59, 76, 69], legacyRange: '65 - 78' },
    { id: 'superior', label: 'Superior', scores: [69, 70, 88, 85], legacyRange: '69 - 88' },
  ],
  core: [
    { id: 'clb6', label: 'CLB 6', scores: [50, 51, 59, 60], legacyRange: '51 - 58' },
    { id: 'clb7', label: 'CLB 7', scores: [60, 60, 68, 69], legacyRange: '59 - 68' },
    { id: 'clb8', label: 'CLB 8', scores: [71, 69, 76, 79], legacyRange: '69 - 87' },
    { id: 'clb9', label: 'CLB 9', scores: [82, 78, 84, 88], legacyRange: '78 - 88' },
    { id: 'clb10', label: 'CLB 10', scores: [89, 88, 89, 90], legacyRange: '88 - 90' },
  ],
};

export const DEFAULT_DASHBOARD_TARGETS = { academic: 'superior', core: 'clb8' };
export const HOME_PRACTICE_DAYS = { 'Last 1 day': 1, 'Last 7 days': 7, 'Last 15 days': 15, 'Last 30 days': 30, 'Last 60 days': 60 };

export function getDashboardTarget(track, targetId = DEFAULT_DASHBOARD_TARGETS[track]) {
  const presets = DASHBOARD_TARGETS[track];
  return presets.find(({ id }) => id === targetId) ?? presets.find(({ id }) => id === DEFAULT_DASHBOARD_TARGETS[track]);
}
