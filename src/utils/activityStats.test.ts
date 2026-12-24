import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLast7DaysChartData,
  formatMinutesReadable,
  MAX_DAILY_ACTIVITY_DAYS,
  mergeDailyActivity,
  recordDailyHighScore,
  recordDailyPlayTime,
  summarize7DayActivity,
  validateDailyActivity,
} from './activityStats';

test('validateDailyActivity sanitizes invalid entries, deduplicates dates, and caps length', () => {
  const raw = [
    { date: '2026-12-20', playSeconds: 180, highScore: 500, sessions: 2 },
    { date: '2026-12-20', playSeconds: 240, highScore: 420, sessions: 3 },
    { date: 'invalid-date', playSeconds: 999, highScore: 999, sessions: 9 },
    { date: '2026-02-31', playSeconds: 100, highScore: 100, sessions: 1 },
    { date: '2026-12-19', playSeconds: -50, highScore: 999_999_999, sessions: -4 },
  ];

  const clean = validateDailyActivity(raw);
  assert.equal(clean.length, 2);
  assert.deepEqual(clean[0], {
    date: '2026-12-19',
    playSeconds: 0,
    highScore: 100_000_000,
    sessions: 0,
  });
  assert.deepEqual(clean[1], {
    date: '2026-12-20',
    playSeconds: 240,
    highScore: 500,
    sessions: 3,
  });

  // Cap at MAX_DAILY_ACTIVITY_DAYS (most recent 14 days kept)
  const many = Array.from({ length: 20 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    playSeconds: 60,
    highScore: 100,
    sessions: 1,
  }));
  const capped = validateDailyActivity(many);
  assert.equal(capped.length, MAX_DAILY_ACTIVITY_DAYS);
  assert.equal(capped[0].date, '2026-12-07');
  assert.equal(capped[capped.length - 1].date, '2026-12-20');
});

test('recordDailyPlayTime accumulates seconds on the matching day bucket', () => {
  let entries = recordDailyPlayTime([], 30, '2026-12-24');
  entries = recordDailyPlayTime(entries, 45, '2026-12-24');
  entries = recordDailyPlayTime(entries, 0, '2026-12-24');

  assert.equal(entries.length, 1);
  assert.equal(entries[0].playSeconds, 75);
  assert.equal(entries[0].highScore, 0);
});

test('recordDailyHighScore keeps max daily score and increments sessions when requested', () => {
  let entries = recordDailyHighScore([], 320, true, '2026-12-24');
  entries = recordDailyHighScore(entries, 180, true, '2026-12-24');
  entries = recordDailyHighScore(entries, 940, false, '2026-12-24');

  assert.equal(entries.length, 1);
  assert.equal(entries[0].highScore, 940);
  assert.equal(entries[0].sessions, 2);
});

test('mergeDailyActivity merges two devices taking per-date maximums', () => {
  const a = [
    { date: '2026-12-22', playSeconds: 120, highScore: 400, sessions: 1 },
    { date: '2026-12-24', playSeconds: 600, highScore: 900, sessions: 3 },
  ];
  const b = [
    { date: '2026-12-22', playSeconds: 300, highScore: 250, sessions: 2 },
    { date: '2026-12-23', playSeconds: 450, highScore: 1200, sessions: 4 },
  ];

  const merged = mergeDailyActivity(a, b);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0], {
    date: '2026-12-22',
    playSeconds: 300,
    highScore: 400,
    sessions: 2,
  });
  assert.deepEqual(merged[1], {
    date: '2026-12-23',
    playSeconds: 450,
    highScore: 1200,
    sessions: 4,
  });
  assert.deepEqual(merged[2], {
    date: '2026-12-24',
    playSeconds: 600,
    highScore: 900,
    sessions: 3,
  });
});

test('buildLast7DaysChartData returns exact 7-day rolling window with zero-filled gaps', () => {
  const entries = [
    { date: '2026-12-10', playSeconds: 500, highScore: 5000, sessions: 5 }, // Outside 7-day window
    { date: '2026-12-20', playSeconds: 360, highScore: 750, sessions: 2 },
    { date: '2026-12-24', playSeconds: 900, highScore: 1450, sessions: 4 },
  ];

  const points = buildLast7DaysChartData(entries, '2026-12-24');
  assert.equal(points.length, 7);
  assert.equal(points[0].date, '2026-12-18');
  assert.equal(points[6].date, '2026-12-24');
  assert.equal(points[6].label, 'Today');
  assert.equal(points[6].isToday, true);
  assert.equal(points[6].minutes, 15);
  assert.equal(points[6].highScore, 1450);

  const summary = summarize7DayActivity(points);
  assert.equal(summary.totalMinutes, 21);
  assert.equal(summary.peakScore, 1450);
  assert.equal(summary.activeDays, 2);
  assert.equal(summary.totalSessions, 6);
  assert.equal(summary.hasAnyData, true);
  assert.equal(formatMinutesReadable(3660), '1h 1m');
});
