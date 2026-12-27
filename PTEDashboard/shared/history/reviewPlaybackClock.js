const MAX_DRIFT_SECONDS = 0.12;

// The player reports the audio clock. Interpolation only fills gaps between its
// readings and never changes playback or seeks the media element.
export function readReviewPlaybackClock(previous, mediaTime, frameTime, rate) {
  let displayTime = mediaTime;
  if (previous && previous.rate === rate && mediaTime >= previous.mediaTime) {
    const elapsed = Math.max(0, (frameTime - previous.frameTime) / 1000);
    const predicted = previous.displayTime + elapsed * rate;
    const corrected = predicted + (mediaTime - predicted) * Math.min(1, elapsed * 5);
    const drift = MAX_DRIFT_SECONDS * rate;
    displayTime = Math.max(previous.displayTime, mediaTime - drift, Math.min(mediaTime + drift, corrected));
  }
  return { mediaTime, frameTime, rate, displayTime };
}
