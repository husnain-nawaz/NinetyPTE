import { getMockTestPlan, MOCK_SKILLS } from './mockTestPlans.js';

const fullLengths = {
  core: [56, 57, 58, 59, 60, 61, 62, 63, 64, 65],
  academic: [65, 66, 67, 68, 69, 70, 71, 72, 73, 75],
};
const fullLevels = ['easy', 'medium', 'easy', 'medium', 'hard', 'medium', 'easy', 'hard', 'medium', 'hard'];
const trackLabels = { core: 'PTE Core', academic: 'PTE Academic' };

export function resizeMockTestPlan(plan, questionCount) {
  if (plan.questionCount === questionCount) return plan;
  const taskCount = plan.sections.reduce((total, section) => total + section.tasks.length, 0);
  if (!Number.isInteger(questionCount) || questionCount < taskCount || questionCount > 120) return null;
  const spare = questionCount - taskCount;
  const baseExtras = plan.questionCount - taskCount;
  const sections = plan.sections.map((section) => ({ ...section, tasks: section.tasks.map((task) => {
    const share = spare * (baseExtras ? (task.count - 1) / baseExtras : 1 / taskCount);
    return { ...task, count: 1 + Math.floor(share), remainder: share % 1 };
  }) }));
  const tasks = sections.flatMap((section) => section.tasks);
  const spareAfterRounding = questionCount - tasks.reduce((total, task) => total + task.count, 0);
  for (const task of tasks.toSorted((a, b) => b.remainder - a.remainder).slice(0, spareAfterRounding)) task.count += 1;
  return { ...plan, questionCount, sections: sections.map((section) => ({
    ...section, questionCount: section.tasks.reduce((total, task) => total + task.count, 0),
    tasks: section.tasks.map(({ remainder: _remainder, ...task }) => task),
  })) };
}

export function getMockPresetPlans(track) {
  if (!Object.hasOwn(fullLengths, track)) return [];
  const full = getMockTestPlan(track, 'full');
  const label = trackLabels[track];
  const presets = fullLengths[track].map((questionCount, index) => ({
    mode: 'full', skillSection: 'all', title: `${label} Full Mock ${String(index + 1).padStart(2, '0')}`,
    difficulty: fullLevels[index], plan: resizeMockTestPlan(full, questionCount),
  }));
  for (const mode of ['sectional', 'timed_sectional']) {
    for (const [skillSection, skill] of Object.entries(MOCK_SKILLS)) {
      const plan = getMockTestPlan(track, mode, skillSection);
      const title = `${label} ${skill} ${mode === 'sectional' ? 'Sectional' : 'Timed Sectional'} Preset`;
      presets.push({ mode, skillSection, title, difficulty: 'medium', plan });
    }
  }
  // The IDs are stable across retries and deployments. Existing saved presets own their contents.
  return presets.map(({ plan, ...preset }, index) => ({
    ...preset, track, plan, catalogKind: 'preset', questionCount: plan.questionCount, durationMinutes: plan.durationMinutes,
    blueprintCode: `apex-mock-00000000-0000-4000-8${track === 'core' ? '001' : '002'}-${String(index + 1).padStart(12, '0')}`,
  }));
}
