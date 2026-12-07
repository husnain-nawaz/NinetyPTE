export const VOICE_PITCH_SESSION_MS = 30_000;
export const MIN_VOICE_PITCH_HZ = 65;
export const MAX_VOICE_PITCH_HZ = 400;
export const MIN_VOICED_SAMPLES = 4;

export function summarizeVoicePitch(samples) {
  let totalPitch = 0;
  let minHz = Infinity;
  let maxHz = 0;
  let totalPower = 0;
  let supportedConfidence = 0;
  let voicedSamples = 0;
  let clippedSamples = 0;

  for (const { hz, dbfs, clarity, clipped } of samples) {
    totalPower += 10 ** (dbfs / 10);
    if (clipped) clippedSamples++;
    if (!hz) continue;

    voicedSamples++;
    totalPitch += hz;
    minHz = Math.min(minHz, hz);
    maxHz = Math.max(maxHz, hz);
    if (!clipped) supportedConfidence += clarity;
  }

  return {
    averageHz: voicedSamples ? Math.round(totalPitch / voicedSamples) : null,
    minHz: voicedSamples ? minHz : null,
    maxHz: voicedSamples ? maxHz : null,
    averageDbfs: samples.length ? Math.round(10 * Math.log10(totalPower / samples.length)) : null,
    score: voicedSamples >= MIN_VOICED_SAMPLES ? Math.round(supportedConfidence / voicedSamples) : null,
    voicedSamples,
    clippedSamples,
  };
}
