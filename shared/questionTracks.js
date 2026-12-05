const SINGLE_TRACK_TASKS = new Set([
  'speaking/retell-lecture',
  'speaking/summarize-group-discussion',
  'writing/write-essay',
  'writing/write-email',
  'listening/highlight-correct-summary',
]);

export function supportsBothQuestionTracks(skill, taskSlug) {
  return !SINGLE_TRACK_TASKS.has(`${String(skill).trim()}/${String(taskSlug).trim()}`.toLowerCase());
}
