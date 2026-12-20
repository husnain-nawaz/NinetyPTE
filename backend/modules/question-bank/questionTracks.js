const REQUIRED_TRACKS = new Map([
  ['speaking/retell-lecture', 'academic'],
  ['speaking/summarize-group-discussion', 'academic'],
  ['writing/write-essay', 'academic'],
  ['writing/write-email', 'core'],
  ['listening/highlight-correct-summary', 'academic'],
]);

function questionTaskKey(skill, taskSlug) {
  return `${String(skill).trim()}/${String(taskSlug).trim()}`.toLowerCase();
}

export function supportsBothQuestionTracks(skill, taskSlug) {
  return !getRequiredQuestionTrack(skill, taskSlug);
}

export function getRequiredQuestionTrack(skill, taskSlug) {
  return REQUIRED_TRACKS.get(questionTaskKey(skill, taskSlug)) ?? null;
}

export function getUnavailableQuestionTaskKeys(track, { sharedOnly = false } = {}) {
  return [...REQUIRED_TRACKS].filter(([, requiredTrack]) => sharedOnly || requiredTrack !== track).map(([key]) => key);
}
