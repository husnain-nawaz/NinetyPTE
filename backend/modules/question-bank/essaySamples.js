export const MAX_ESSAY_SAMPLES = 3;

export function getEssaySamples(samples) {
  if (!Array.isArray(samples)) return [];
  return samples.slice(0, MAX_ESSAY_SAMPLES)
    .filter((sample) => typeof sample === 'string')
    .map((sample) => sample.trim())
    .filter(Boolean);
}
