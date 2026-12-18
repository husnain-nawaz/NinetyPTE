const WRITE_EMAIL_TASK = 'writing/write-email';

const SINGLE_TRACK_TASKS = new Set([
  'speaking/retell-lecture',
  'speaking/summarize-group-discussion',
  'writing/write-essay',
  WRITE_EMAIL_TASK,
  'listening/highlight-correct-summary',
]);

function questionTaskKey(skill, taskSlug) {
  return `${String(skill).trim()}/${String(taskSlug).trim()}`.toLowerCase();
}

export function supportsBothQuestionTracks(skill, taskSlug) {
  return !SINGLE_TRACK_TASKS.has(questionTaskKey(skill, taskSlug));
}

export function getRequiredQuestionTrack(skill, taskSlug) {
  return questionTaskKey(skill, taskSlug) === WRITE_EMAIL_TASK ? 'core' : null;
}
