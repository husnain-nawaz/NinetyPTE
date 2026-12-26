import { getPracticeSkillGroupsForTrack } from './practiceTasksMeta.js';

export const MOCK_DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Difficult' };
export const MOCK_DIFFICULTY_MIXES = {
  easy: { easy: 65, medium: 25, hard: 10 },
  medium: { easy: 25, medium: 50, hard: 25 },
  hard: { easy: 10, medium: 25, hard: 65 },
};

const skills = ['speaking', 'writing', 'reading', 'listening'];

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

export function getMockTestPlan(track, mode) {
  if (mode !== 'full' || !Object.hasOwn(fullPlans, track)) return null;
  const { minutes, counts } = fullPlans[track];
  const groups = getPracticeSkillGroupsForTrack(track);
  const sections = skills.map((skill) => {
    const group = groups.find((entry) => entry.skill === skill);
    const tasks = Object.entries(counts[skill]).map(([code, count]) => {
      const { slug: taskSlug, title } = group.tasks.find((task) => task.code === code);
      return { taskSlug, title, count };
    });
    return { skill, label: group.label, tasks, questionCount: tasks.reduce((sum, task) => sum + task.count, 0) };
  });
  return {
    sections,
    durationMinutes: minutes.reduce((sum, value) => sum + value, 0),
    questionCount: sections.reduce((sum, section) => sum + section.questionCount, 0),
  };
}

export function hasMockDifficultyMix(counts, difficulty) {
  const { easy, medium, hard } = counts;
  const total = easy + medium + hard;
  if (!total || Math.min(easy, medium, hard) < Math.ceil(total * 0.05)) return false;
  if (difficulty === 'medium') {
    return medium >= total * 0.4 && medium > Math.max(easy, hard) && Math.abs(easy - hard) <= total * 0.15;
  }
  return counts[difficulty] > total / 2 && medium >= total * 0.15 &&
    (difficulty === 'easy' ? easy - hard : hard - easy) >= total * 0.3;
}
