const REQUIRED_TRACKS = new Map([
  ['speaking/retell-lecture', 'academic'],
  ['speaking/summarize-group-discussion', 'academic'],
  ['writing/write-essay', 'academic'],
  ['writing/write-email', 'core'],
  ['listening/highlight-correct-summary', 'academic'],
]);

const TRACK_SAMPLE_TASKS = new Set([
  'speaking/describe-image',
  'speaking/respond-to-a-situation',
  'writing/summarize-written-text',
  'listening/summarize-spoken-text',
]);

function questionTaskKey(skill, taskSlug) {
  return `${String(skill).trim()}/${String(taskSlug).trim()}`.toLowerCase();
}

export function supportsBothQuestionTracks(skill, taskSlug) {
  return !getRequiredQuestionTrack(skill, taskSlug);
}

export function supportsTrackSampleAnswers(skill, taskSlug) {
  return TRACK_SAMPLE_TASKS.has(questionTaskKey(skill, taskSlug));
}

export function getRequiredQuestionTrack(skill, taskSlug) {
  return REQUIRED_TRACKS.get(questionTaskKey(skill, taskSlug)) ?? null;
}

export function getUnavailableQuestionTaskKeys(track, { sharedOnly = false } = {}) {
  return [...REQUIRED_TRACKS].filter(([, requiredTrack]) => sharedOnly || requiredTrack !== track).map(([key]) => key);
}
