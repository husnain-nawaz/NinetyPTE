import { sharedTasks, summarizePassage, summarizeRecording, summarySkills } from '../common.js';

export const academicRules = {
  ...sharedTasks,
  'speaking/read-aloud': { skills: ['S'], spoken: { mode: 'read' } },
  'speaking/answer-short-question': { skills: ['L'], spoken: { content: 1, mode: 'short', label: 'Vocabulary' } },
  'speaking/describe-image': {
    skills: ['S'], spoken: { content: 6, mode: 'extended' },
    rubric: 'Describe the main visual features accurately, explain relationships and give a clear, nuanced interpretation supported by the image. Use precise language that gives a listener a clear mental picture.',
    sample: { seconds: 40 },
  },
  'speaking/retell-lecture': {
    skills: ['L', 'S'], spoken: { content: 6, mode: 'extended' },
    rubric: 'Retell the central idea and important supporting details accurately in your own words. Organize and connect the ideas coherently.',
    sample: { seconds: 40 },
  },
  'speaking/summarize-group-discussion': {
    skills: ['L', 'S'], spoken: { content: 6, mode: 'extended' },
    rubric: 'Synthesize the main discussion and each identifiable speaker’s contribution. Explain where perspectives align or differ and include any outcome supported by the discussion.',
    sample: { seconds: 120 },
  },
  'speaking/respond-to-a-situation': {
    skills: ['S'], spoken: { content: 6, mode: 'extended' },
    rubric: 'Assess whether the response achieves the main communication goal and addresses the specific details of the situation clearly and effectively. Use language and register suited to the listener.',
    sample: { seconds: 40 },
  },
  'writing/summarize-written-text': {
    skills: summarySkills.written, content: 4, form: { min: 5, fullMin: 5, fullMax: 75, max: 75, points: 1, sentences: 1 },
    rubric: summarizePassage, sample: {},
  },
  'listening/summarize-spoken-text': {
    skills: summarySkills.spoken, content: 4, form: { min: 40, fullMin: 50, fullMax: 70, max: 100, points: 2 },
    spelling: { fullErrors: 0, partialErrors: 1 }, rubric: summarizeRecording, sample: {},
  },
  'writing/write-essay': {
    skills: ['W'], content: 6, form: { min: 120, fullMin: 200, fullMax: 300, max: 380, points: 2 },
    rubric: 'Develop a relevant argument with a clear position, well-supported ideas, coherent paragraphs and an effective conclusion.',
    writingTraits: [['content', 'Content', 6], ['form', 'Form', 2], ['development', 'Development, structure and coherence', 6], ['grammar', 'Grammar', 2], ['range', 'General linguistic range', 6], ['vocabulary', 'Vocabulary', 2], ['spelling', 'Spelling', 2]],
    sample: {},
  },
  'reading/reading-writing-fill-in-the-blanks': { skills: ['R'] },
  'listening/fill-in-the-blanks': { skills: ['L'] },
  'listening/highlight-correct-summary': { skills: ['L', 'R'] },
};
