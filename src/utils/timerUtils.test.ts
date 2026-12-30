import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLapSummary,
  formatCountdownMs,
  formatPanicKeyBadge,
  formatStopwatchMs,
  validatePanicKeyCandidate,
} from './timerUtils';
import { formatTimeUntilLocalMidnight } from './dailyQuests';

test('formatStopwatchMs formats milliseconds cleanly including hours', () => {
  assert.equal(formatStopwatchMs(0), '00:00.00');
  assert.equal(formatStopwatchMs(5_430), '00:05.43');
  assert.equal(formatStopwatchMs(125_090), '02:05.09');
  assert.equal(formatStopwatchMs(3_661_250), '1:01:01.25');
});

test('formatCountdownMs rounds partial seconds up cleanly to MM:SS', () => {
  assert.equal(formatCountdownMs(0), '00:00');
  assert.equal(formatCountdownMs(450), '00:01');
  assert.equal(formatCountdownMs(15 * 60_000), '15:00');
  assert.equal(formatCountdownMs(15 * 60_000 - 1500), '14:59');
});

test('computeLapSummary returns fastest and average split durations', () => {
  assert.deepEqual(computeLapSummary([]), { fastestLapMs: null, averageLapMs: null });
  const summary = computeLapSummary([
    { index: 1, splitMs: 12_000, totalMs: 12_000 },
    { index: 2, splitMs: 9_500, totalMs: 21_500 },
    { index: 3, splitMs: 11_500, totalMs: 33_000 },
  ]);
  assert.equal(summary.fastestLapMs, 9_500);
  assert.equal(summary.averageLapMs, 11_000);
});

test('validatePanicKeyCandidate allows safe keys and blocks modifiers and WASD/Arrow keys', () => {
  assert.equal(validatePanicKeyCandidate('F4').valid, true);
  assert.equal(validatePanicKeyCandidate(';').valid, true);
  assert.equal(validatePanicKeyCandidate('Pause').valid, true);
  assert.equal(validatePanicKeyCandidate('Escape').valid, false);
  assert.equal(validatePanicKeyCandidate('w').valid, false);
  assert.equal(validatePanicKeyCandidate('ArrowUp').valid, false);
  assert.equal(validatePanicKeyCandidate('Shift').valid, false);
  assert.equal(formatPanicKeyBadge('`'), '~ `');
  assert.equal(formatPanicKeyBadge('p'), 'P');
  assert.equal(formatPanicKeyBadge('F4'), 'F4');
});

test('formatTimeUntilLocalMidnight returns clean countdown strings', () => {
  const evening = new Date(2026, 11, 27, 22, 15, 0, 0);
  assert.equal(formatTimeUntilLocalMidnight(evening), '1h 45m');

  const lateNight = new Date(2026, 11, 27, 23, 40, 0, 0);
  assert.equal(formatTimeUntilLocalMidnight(lateNight), '20m');

  const finalSeconds = new Date(2026, 11, 27, 23, 59, 45, 0);
  assert.equal(formatTimeUntilLocalMidnight(finalSeconds), '<1m');
});
