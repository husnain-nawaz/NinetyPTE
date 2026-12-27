import { getPracticeSkillGroupsForTrack, PRACTICE_SKILL_GROUPS } from './practiceTasksMeta.js';

export function performanceTaskCode(skill, slug, track) {
  if (slug === 'multiple-choice-multiple') return skill === 'listening' ? 'L:MCM' : 'R:MCM';
  if (slug === 'multiple-choice-single') return skill === 'listening' ? 'L:MCS' : 'R:MCS';
  if (slug === 'fill-in-the-blanks') return skill === 'listening' ? 'FIB' : 'FIB(DD)';
  if (slug === 'reading-writing-fill-in-the-blanks') return track === 'core' ? 'PC:FIB(D)' : 'FIB(D)';
  const task = PRACTICE_SKILL_GROUPS.find((group) => group.skill === skill)?.tasks.find((item) => item.slug === slug);
  const code = task?.code ?? slug.toUpperCase();
  return track === 'core' && ['SWT', 'WEM', 'SST'].includes(code) ? `PC:${code}` : code;
}

function chartTasks(groups, track) {
  return groups.flatMap(({ skill, label, tasks }) => tasks.map(({ slug, title }) => ({
    code: performanceTaskCode(skill, slug, track), label: title, skill: label,
  })));
}

export const performanceChartTasks = (track) => chartTasks(getPracticeSkillGroupsForTrack(track), track);
export const communityPracticeTasks = chartTasks(PRACTICE_SKILL_GROUPS);
