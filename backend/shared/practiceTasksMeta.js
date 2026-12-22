import { getRequiredQuestionTrack } from '../modules/question-bank/questionTracks.js';

export const QUESTION_TRACK_LABELS = { academic: 'PTE Academic', core: 'PTE Core' };

export const PRACTICE_SKILL_GROUPS = [
  {
    skill: 'speaking',
    label: 'Speaking',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
    tasks: [
      { slug: 'read-aloud', code: 'RA', title: 'Read Aloud', editorMode: 'prompt-only' },
      { slug: 'repeat-sentence', code: 'RS', title: 'Repeat Sentence', supportsAudio: true, editorMode: 'audio' },
      { slug: 'describe-image', code: 'DI', title: 'Describe Image', supportsImage: true, supportsAiSample: true, editorMode: 'image' },
      { slug: 'retell-lecture', code: 'RL', title: 'Retell Lecture', supportsAudio: true, supportsAiSample: true, editorMode: 'audio' },
      { slug: 'answer-short-question', code: 'ASQ', title: 'Answer Short Question', supportsAudio: true, editorMode: 'short-answer' },
      { slug: 'summarize-group-discussion', code: 'SGD', title: 'Summarize Group Discussion', supportsAudio: true, supportsAiSample: true, editorMode: 'audio' },
      { slug: 'respond-to-a-situation', code: 'RTS', title: 'Respond to a Situation', supportsAudio: true, supportsAiSample: true, editorMode: 'audio' },
    ],
  },
  {
    skill: 'writing',
    label: 'Writing',
    badgeClass: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
    tasks: [
      { slug: 'summarize-written-text', code: 'SWT', title: 'Summarize Written Text', editorMode: 'prompt-only' },
      { slug: 'write-essay', code: 'WE', title: 'Write Essay', editorMode: 'prompt-only' },
      { slug: 'write-email', code: 'WEM', title: 'Write Email', editorMode: 'prompt-only' },
    ],
  },
  {
    skill: 'reading',
    label: 'Reading',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    tasks: [
      { slug: 'reading-writing-fill-in-the-blanks', code: 'RWB', title: 'Fill in the Blanks (Dropdown)', editorMode: 'blanks-dropdown' },
      { slug: 'multiple-choice-multiple', code: 'MCM', title: 'Multiple Choice (Multiple)', editorMode: 'mcq-multi' },
      { slug: 'reorder-paragraphs', code: 'RO', title: 'Re-order Paragraphs', editorMode: 'reorder' },
      { slug: 'fill-in-the-blanks', code: 'RB', title: 'Fill in the Blanks (Drag & Drop)', editorMode: 'blanks-dragdrop' },
      { slug: 'multiple-choice-single', code: 'MCS', title: 'Multiple Choice (Single)', editorMode: 'mcq-single' },
    ],
  },
  {
    skill: 'listening',
    label: 'Listening',
    badgeClass: 'bg-violet-500/15 text-violet-500 border-violet-500/30',
    tasks: [
      { slug: 'summarize-spoken-text', code: 'SST', title: 'Summarize Spoken Text', supportsAudio: true, editorMode: 'audio' },
      { slug: 'multiple-choice-multiple', code: 'MCM', title: 'Multiple Choice (Multiple)', supportsAudio: true, editorMode: 'mcq-multi' },
      { slug: 'fill-in-the-blanks', code: 'FIB', title: 'Fill in the Blanks (Typed)', supportsAudio: true, editorMode: 'blanks-typed' },
      { slug: 'highlight-correct-summary', code: 'HCS', title: 'Highlight Correct Summary', supportsAudio: true, editorMode: 'mcq-single' },
      { slug: 'multiple-choice-single', code: 'MCS', title: 'Multiple Choice (Single)', supportsAudio: true, editorMode: 'mcq-single' },
      { slug: 'select-missing-word', code: 'SMW', title: 'Select Missing Word', supportsAudio: true, editorMode: 'mcq-single' },
      { slug: 'highlight-incorrect-words', code: 'HIW', title: 'Highlight Incorrect Words', supportsAudio: true, editorMode: 'highlight-incorrect' },
      { slug: 'write-from-dictation', code: 'WFD', title: 'Write from Dictation', supportsAudio: true, editorMode: 'audio' },
    ],
  },
];

export function findPracticeTaskMeta(skill, slug) {
  const group = PRACTICE_SKILL_GROUPS.find((g) => g.skill === skill);
  const task = group?.tasks.find((t) => t.slug === slug);
  if (task) return { ...task, skill: group.skill, skillLabel: group.label };
  const firstGroup = PRACTICE_SKILL_GROUPS[0];
  return { ...firstGroup.tasks[0], skill: firstGroup.skill, skillLabel: firstGroup.label };
}

export function getPracticeSkillGroupsForTrack(track) {
  return PRACTICE_SKILL_GROUPS.map((group) => ({
    ...group,
    tasks: group.tasks.filter(({ slug }) => {
      const requiredTrack = getRequiredQuestionTrack(group.skill, slug);
      return !requiredTrack || requiredTrack === track;
    }),
  })).filter(({ tasks }) => tasks.length);
}
