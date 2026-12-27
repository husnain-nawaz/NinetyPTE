import { getMockPlanTiming, resizeMockTestPlan } from '../../backend/shared/mockPresetPlans.js';
import { getMockTestPlan } from '../../backend/shared/mockTestPlans.js';
import { FULL_MOCK_QUESTION_RANGE } from '../../backend/shared/mockTestTiming.js';

export const MOCK_TEST_MODES = [
  { id: 'full', label: 'Full Mock Test' },
  { id: 'sectional', label: 'Sectional Mock Test' },
  { id: 'timed', label: 'Timed Sectional Mock Test' },
];

export const SCORE_HISTORY_MODES = [
  { id: 'full', label: 'Full Mock Test' },
  { id: 'sectional', label: 'Sectional Mock Test' },
];

export const SCORE_HISTORY_FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 days' },
  { id: '15d', label: 'Last 15 days' },
  { id: '30d', label: 'Last 30 days' },
];

export const MOCK_DIFFICULTY_FILTERS = [
  'All',
  'Difficult',
  'Medium',
  'Easy',
  'Bookmark',
];

export const SECTION_TABS = ['Speaking', 'Writing', 'Reading', 'Listening'];

// Screenshot of Score History Sectional tab places Listening before Reading.
export const SCORE_SECTION_TABS = ['Speaking', 'Writing', 'Listening', 'Reading'];

export const SKILL_THEME_TOKENS = {
  Speaking: {
    activeTabClass: 'border-b-2 border-[#eb8c44] text-[#eb8c44]',
    iconBgClass: 'bg-[#fdf1e6] text-[#eb8c44]',
    cardAccentClass: 'text-[#eb8c44]',
    ringColor: '#eb8c44',
    barColor: 'bg-[#eb8c44]',
  },
  Writing: {
    activeTabClass: 'border-b-2 border-[#3b82f6] text-[#3b82f6]',
    iconBgClass: 'bg-[#eaf2ff] text-[#3b82f6]',
    cardAccentClass: 'text-[#3b82f6]',
    ringColor: '#3b82f6',
    barColor: 'bg-[#3b82f6]',
  },
  Reading: {
    activeTabClass: 'border-b-2 border-[#16a34a] text-[#16a34a]',
    iconBgClass: 'bg-[#e8f8ed] text-[#16a34a]',
    cardAccentClass: 'text-[#16a34a]',
    ringColor: '#16a34a',
    barColor: 'bg-[#16a34a]',
  },
  Listening: {
    activeTabClass: 'border-b-2 border-[#0d5488] text-[#0d5488]',
    iconBgClass: 'bg-[#e6eff8] text-[#0d5488]',
    cardAccentClass: 'text-[#0d5488]',
    ringColor: '#0d5488',
    barColor: 'bg-[#0d5488]',
  },
  Overall: {
    activeTabClass: 'border-b-2 border-[#7c3aed] text-[#7c3aed]',
    iconBgClass: 'bg-[#f3ecff] text-[#7c3aed]',
    cardAccentClass: 'text-[#7c3aed]',
    ringColor: '#7c3aed',
    barColor: 'bg-[#7c3aed]',
  },
};

export function getMockTestsDataset(track) {
  const isCore = track === 'core';
  const basePath = isCore ? '/v1/core/mock-test' : '/v1/mock-test';
  const demoCount = isCore ? 62 : 78;

  return {
    track,
    trackLabel: isCore ? 'PTE Core' : 'PTE Academic',
    routes: {
      full: `${basePath}/mock-test-list`,
      sectional: `${basePath}/mock-test-list/sectional-mock-test`,
      timed: `${basePath}/mock-test-list/timed-section-mock-test/timed-section-mock-test-list`,
      scores: `${basePath}/mock-test-result-list`,
      viewScore: `${basePath}/mock-test-result-list/view-score`,
      analytics: `${basePath}/mock-test-result-list/full-test-analytics`,
      aiFeedback: `${basePath}/mock-test-result-list/ai-feedback`,
      history: `${basePath}/score-history`,
    },
    freeFullTest: {
      id: `${isCore ? 'core' : 'academic'}-full-free`,
      mode: 'full',
      title: 'Free Mock Test',
      questions: demoCount,
      attempts: 0,
      trackLabel: isCore ? 'PTE Core' : 'PTE Academic',
      isFree: true,
      durationMinutes: getFullMockTiming(track, demoCount).durationMinutes,
    },
    customRangeLabel: `Questions: ${FULL_MOCK_QUESTION_RANGE.min}–${FULL_MOCK_QUESTION_RANGE.max}`,
    customDefaultCount: isCore ? 60 : 70,
    customBounds: FULL_MOCK_QUESTION_RANGE,
  };
}

export function getFullMockTiming(track, questionCount) {
  const plan = resizeMockTestPlan(getMockTestPlan(track, 'full'), questionCount, track);
  return getMockPlanTiming(track, 'full', plan);
}

const BOOKMARKS_KEY = 'ninetypte_mock_bookmarks_v1';
const ATTEMPTS_KEY_PREFIX = 'ninetypte_mock_attempts_v1_';
const CUSTOM_TESTS_KEY_PREFIX = 'ninetypte_custom_mocks_v1_';

export function readMockBookmarks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMockBookmarks(ids) {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function readMockAttempts(track) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${ATTEMPTS_KEY_PREFIX}${track}`) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readMockAttemptById(track, attemptId) {
  const list = readMockAttempts(track);
  if (!attemptId) return list[0] || null;
  return list.find((entry) => String(entry.id) === String(attemptId)) || list[0] || null;
}

export function appendMockAttempt(track, attempt) {
  const prev = readMockAttempts(track);
  const next = [attempt, ...prev.filter((item) => item.id !== attempt.id)];
  try {
    localStorage.setItem(`${ATTEMPTS_KEY_PREFIX}${track}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors gracefully
  }
  return next;
}

export function clearMockAttempts(track) {
  try {
    localStorage.removeItem(`${ATTEMPTS_KEY_PREFIX}${track}`);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function deleteMockAttempt(track, attemptId) {
  const prev = readMockAttempts(track);
  const next = prev.filter((item) => String(item.id) !== String(attemptId));
  try {
    localStorage.setItem(`${ATTEMPTS_KEY_PREFIX}${track}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors gracefully
  }
  return next;
}

export function readCustomMocks(track) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${CUSTOM_TESTS_KEY_PREFIX}${track}`) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendCustomMock(track, mockItem) {
  const next = [mockItem, ...readCustomMocks(track)];
  localStorage.setItem(`${CUSTOM_TESTS_KEY_PREFIX}${track}`, JSON.stringify(next));
  return next;
}

export function deleteCustomMock(track, mockId) {
  const next = readCustomMocks(track).filter((item) => item.id !== mockId);
  localStorage.setItem(`${CUSTOM_TESTS_KEY_PREFIX}${track}`, JSON.stringify(next));
  return next;
}
