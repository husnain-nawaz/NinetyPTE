export const sharedTasks = {
  'speaking/repeat-sentence': { skills: ['S', 'L'], spoken: { content: 3, mode: 'repeat' } },
  'reading/multiple-choice-multiple': { skills: ['R'] },
  'reading/reorder-paragraphs': { skills: ['R'] },
  'reading/fill-in-the-blanks': { skills: ['R'] },
  'reading/multiple-choice-single': { skills: ['R'] },
  'listening/multiple-choice-multiple': { skills: ['L'] },
  'listening/multiple-choice-single': { skills: ['L'] },
  'listening/select-missing-word': { skills: ['L'] },
  'listening/highlight-incorrect-words': { skills: ['L', 'R'] },
  'listening/write-from-dictation': { skills: ['L', 'W'] },
};

export const summarySkills = { written: ['W', 'R'], spoken: ['L', 'W'] };

export const summarizeRecording = 'Summarize the central idea and essential details accurately in your own words. Use connected prose and leave out minor details or repetition.';
export const summarizePassage = 'Summarize the main argument and essential supporting ideas in your own words. Use connected prose and omit minor examples.';
