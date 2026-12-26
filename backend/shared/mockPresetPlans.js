import { getMockTestPlan, MOCK_SKILLS } from './mockTestPlans.js';
import { fixedMockTaskSeconds, getMockTiming } from './mockTestTiming.js';

const fullLengths = [60, 62, 64, 66, 68, 70, 72, 74, 77, 80];
const fullLevels = ['easy', 'medium', 'easy', 'medium', 'hard', 'medium', 'easy', 'hard', 'medium', 'hard'];
const trackLabels = { core: 'PTE Core', academic: 'PTE Academic' };

export function resizeMockTestPlan(plan, questionCount, track) {
  if (plan.questionCount === questionCount) return plan;
  const taskCount = plan.sections.reduce((total, section) => total + section.tasks.length, 0);
  if (!Number.isInteger(questionCount) || questionCount < taskCount || questionCount > 120) return null;
  const expanding = questionCount > plan.questionCount;
  const keepsCount = (task) => track && plan.skillSection === 'all' && fixedMockTaskSeconds(track, task.taskSlug);
  const minimumCount = (task) => expanding || keepsCount(task) ? task.count : 1;
  const weight = (task) => keepsCount(task) ? 0 : expanding ? task.count : task.count - 1;
  const allTasks = plan.sections.flatMap((section) => section.tasks);
  const minimum = allTasks.reduce((sum, task) => sum + minimumCount(task), 0);
  if (questionCount < minimum) return track ? resizeMockTestPlan(plan, questionCount) : null;
  const spare = questionCount - minimum;
  const totalWeight = allTasks.reduce((sum, task) => sum + weight(task), 0);
  const sections = plan.sections.map((section) => ({ ...section, tasks: section.tasks.map((task) => {
    const floor = minimumCount(task);
    const share = spare * (totalWeight ? weight(task) / totalWeight : 1 / taskCount);
    return { ...task, count: floor + Math.floor(share), remainder: share % 1 };
  }) }));
  const tasks = sections.flatMap((section) => section.tasks);
  const spareAfterRounding = questionCount - tasks.reduce((total, task) => total + task.count, 0);
  for (const task of tasks.toSorted((a, b) => b.remainder - a.remainder).slice(0, spareAfterRounding)) task.count += 1;
  return { ...plan, questionCount, sections: sections.map((section) => ({
    ...section, questionCount: section.tasks.reduce((total, task) => total + task.count, 0),
    tasks: section.tasks.map(({ remainder: _remainder, ...task }) => task),
  })) };
}

export function getMockPlanTiming(track, mode, plan) {
  return getMockTiming(track, mode, plan.sections.flatMap(({ skill, tasks }) => tasks.flatMap(({ taskSlug, count }) =>
    Array.from({ length: count }, () => ({ skill, taskSlug })))));
}

export function getMockPresetPlans(track) {
  if (!Object.hasOwn(trackLabels, track)) return [];
  const full = getMockTestPlan(track, 'full');
  const label = trackLabels[track];
  const presets = fullLengths.map((questionCount, index) => ({
    mode: 'full', skillSection: 'all', title: `${label} Full Mock ${String(index + 1).padStart(2, '0')}`,
    difficulty: fullLevels[index], plan: resizeMockTestPlan(full, questionCount, track),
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
    ...preset, track, plan, catalogKind: 'preset', questionCount: plan.questionCount,
    durationMinutes: getMockPlanTiming(track, preset.mode, plan).durationMinutes,
    blueprintCode: `apex-mock-00000000-0000-4000-8${track === 'core' ? '001' : '002'}-${String(index + 1).padStart(12, '0')}`,
  }));
}
