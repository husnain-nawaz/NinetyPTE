import { sharedTasks, summarizePassage, summarizeRecording, summarySkills } from '../common.js';

export const coreRules = {
  ...sharedTasks,
  'speaking/read-aloud': { skills: ['S', 'R'], spoken: { mode: 'read' } },
  'speaking/answer-short-question': { skills: ['L', 'S'], spoken: { content: 1, mode: 'short', label: 'Vocabulary' } },
  'speaking/describe-image': {
    skills: ['S'], spoken: { content: 5, mode: 'extended' },
    rubric: 'Describe the key elements of the image and explain their relationships and what they show. Base comparisons and conclusions on visible evidence.',
    sample: { seconds: 40 },
  },
  'speaking/respond-to-a-situation': {
    skills: ['S'], spoken: { content: 3, mode: 'extended', label: 'Appropriacy' },
    rubric: 'Assess appropriacy. Use clear, polite language to perform the requested social function. Match the formal or informal register to the relationship and include the details the situation requires.',
    sample: { seconds: 40 },
  },
  'writing/summarize-written-text': {
    skills: summarySkills.written, content: 2, form: { min: 5, fullMin: 25, fullMax: 50, max: 60, points: 2 },
    rubric: summarizePassage, sample: {},
  },
  'listening/summarize-spoken-text': {
    skills: summarySkills.spoken, content: 2, form: { min: 5, fullMin: 20, fullMax: 30, max: 40, points: 2 },
    spelling: { fullErrors: 1, partialErrors: 3 }, rubric: summarizeRecording, sample: {},
  },
  'writing/write-email': {
    skills: ['W'], content: 3, form: { min: 30, fullMin: 50, fullMax: 120, max: 140, points: 2 },
    rubric: 'Address every requirement in the scenario with a clear, organized email. Use an appropriate greeting, closing and register. Assess spelling with full credit through two errors and partial credit for three or four.',
    writingTraits: [['content', 'Content', 3], ['conventions', 'Email conventions', 2], ['form', 'Form', 2], ['organization', 'Organization', 2], ['vocabulary', 'Vocabulary', 2], ['grammar', 'Grammar', 2], ['spelling', 'Spelling', 2]],
    sample: {},
  },
  'reading/reading-writing-fill-in-the-blanks': { skills: ['R', 'W'] },
  'listening/fill-in-the-blanks': { skills: ['L', 'W'] },
};
