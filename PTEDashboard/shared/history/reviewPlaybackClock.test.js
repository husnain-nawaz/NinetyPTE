import assert from 'node:assert/strict';
import test from 'node:test';
import { readReviewPlaybackClock } from './reviewPlaybackClock.js';

test('review playhead moves smoothly between coarse media timestamps', () => {
  let clock = readReviewPlaybackClock(null, 0, 0, 1);
  for (let frameTime = 16; frameTime <= 1600; frameTime += 16) {
    const mediaTime = (Math.floor(frameTime / 80) * 80) / 1000;
    const next = readReviewPlaybackClock(clock, mediaTime, frameTime, 1);
    assert(next.displayTime > clock.displayTime);
    assert(next.displayTime - clock.displayTime < 0.035);
    assert(Math.abs(next.displayTime - mediaTime) <= 0.12);
    clock = next;
  }
});

test('interpolation cannot run ahead of a stalled audio clock', () => {
  let clock = readReviewPlaybackClock(null, 4, 0, 1.5);
  for (let frameTime = 16; frameTime <= 6000; frameTime += 16) {
    clock = readReviewPlaybackClock(clock, 4, frameTime, 1.5);
  }
  assert(clock.displayTime <= 4.18);
});

test('a seek or playback-rate change anchors the display to the new media clock', () => {
  const previous = readReviewPlaybackClock(null, 4, 0, 1);
  assert.equal(readReviewPlaybackClock(previous, 1, 16, 1).displayTime, 1);
  assert.equal(readReviewPlaybackClock(previous, 4.02, 16, 2).displayTime, 4.02);
});
