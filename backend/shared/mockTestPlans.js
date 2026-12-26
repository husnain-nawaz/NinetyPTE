import { getPracticeSkillGroupsForTrack } from './practiceTasksMeta.js';
import { getScoringRule } from './scoring/index.js';

export const MOCK_DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Difficult' };
export const MOCK_DIFFICULTY_MIXES = {
  easy: { easy: 65, medium: 25, hard: 10 },
  medium: { easy: 25, medium: 50, hard: 25 },
  hard: { easy: 10, medium: 25, hard: 65 },
};

export const MOCK_SKILLS = { speaking: 'Speaking', writing: 'Writing', reading: 'Reading', listening: 'Listening' };
export const MOCK_MODE_LABELS = { full: 'Full Mock Test', sectional: 'Sectional Mock Test', timed_sectional: 'Timed Sectional Mock Test' };
export const MOCK_SKILL_CODES = { speaking: 'S', writing: 'W', reading: 'R', listening: 'L' };
const skills = Object.keys(MOCK_SKILLS);
const sectionalSizes = {
  core: { speaking: 28, writing: 12, reading: 15, listening: 16 },
  academic: { speaking: 32, writing: 10, reading: 16, listening: 18 },
};
const sectionMinutes = {
  core: { speaking: 30, writing: 32, reading: 28, listening: 27 },
  academic: { speaking: 36, writing: 40, reading: 25, listening: 33 },
};

// Counts follow the question-type order in each track's Pearson test specification.
const fullPlans = {
  core: {
    minutes: [60, 28, 27],
    counts: {
      speaking: { RA: 7, RS: 11, DI: 3, RTS: 3, ASQ: 5 },
      writing: { SWT: 2, WEM: 2 },
      reading: { RWB: 5, MCM: 2, RO: 2, RB: 4, MCS: 2 },
      listening: { SST: 1, MCM: 2, FIB: 2, MCS: 2, SMW: 2, HIW: 2, WFD: 3 },
    },
  },
  academic: {
    minutes: [79, 25, 33],
    counts: {
      speaking: { RA: 7, RS: 11, DI: 5, RL: 2, ASQ: 5, SGD: 2, RTS: 2 },
      writing: { SWT: 2, WE: 1 },
      reading: { RWB: 5, MCM: 2, RO: 3, RB: 4, MCS: 2 },
      listening: { SST: 1, MCM: 2, FIB: 3, HCS: 2, MCS: 2, SMW: 1, HIW: 3, WFD: 3 },
    },
  },
};

export function getMockTestPlan(track, mode, skillSection = 'all') {
  if (!Object.hasOwn(MOCK_MODE_LABELS, mode) || !Object.hasOwn(fullPlans, track) ||
      (mode === 'full' ? skillSection !== 'all' : !skills.includes(skillSection))) return null;
  const { minutes, counts } = fullPlans[track];
  const groups = getPracticeSkillGroupsForTrack(track);
  let sections = skills.map((skill) => {
    const group = groups.find((entry) => entry.skill === skill);
    const tasks = Object.entries(counts[skill]).map(([code, count]) => {
      const { slug: taskSlug, title } = group.tasks.find((task) => task.code === code);
      return { taskSlug, title, count };
    });
    return { skill, label: group.label, tasks };
  });
  if (mode === 'timed_sectional') sections = sections.filter(({ skill }) => skill === skillSection);
  if (mode === 'sectional') {
    const target = MOCK_SKILL_CODES[skillSection];
    sections = sections.map(({ skill, label, tasks }) => ({
      skill, label,
      tasks: tasks.filter(({ taskSlug }) => getScoringRule(track, skill, taskSlug)?.skills.includes(target)),
    })).filter(({ tasks }) => tasks.length);
    const eligible = sections.flatMap(({ tasks }) => tasks);
    const total = sectionalSizes[track][skillSection];
    const extras = Math.max(0, total - eligible.length);
    const weight = eligible.reduce((sum, task) => sum + task.count, 0);
    const ranked = eligible.map((task) => {
      const share = extras * task.count / weight;
      task.count = 1 + Math.floor(share);
      return { task, remainder: share % 1 };
    }).sort((a, b) => b.remainder - a.remainder);
    const outstanding = total - eligible.reduce((sum, task) => sum + task.count, 0);
    for (const { task } of ranked.slice(0, outstanding)) task.count += 1;
  }
  sections = sections.map((section) => ({
    ...section, questionCount: section.tasks.reduce((sum, task) => sum + task.count, 0),
  }));
  return {
    sections,
    skillSection,
    durationMinutes: mode === 'full' ? minutes.reduce((sum, value) => sum + value, 0) : sectionMinutes[track][skillSection],
    questionCount: sections.reduce((sum, section) => sum + section.questionCount, 0),
  };
}

export function hasMockDifficultyMix(counts, difficulty) {
  const { easy, medium, hard } = counts;
  const total = easy + medium + hard;
  if (total && total <= 5) {
    if (total === 1) return counts[difficulty] === 1;
    if (Math.max(easy, medium, hard) === total) return false;
    if (difficulty === 'medium') return medium >= 1 && Math.abs(easy - hard) <= 1;
    return counts[difficulty] === Math.max(easy, medium, hard) && (difficulty === 'easy' ? easy > hard : hard > easy);
  }
  if (!total || Math.min(easy, medium, hard) < Math.ceil(total * 0.05)) return false;
  if (difficulty === 'medium') {
    return medium >= total * 0.4 && medium > Math.max(easy, hard) && Math.abs(easy - hard) <= total * 0.15;
  }
  return counts[difficulty] > total / 2 && medium >= total * 0.15 &&
    (difficulty === 'easy' ? easy - hard : hard - easy) >= total * 0.3;
}
