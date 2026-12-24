import assert from 'node:assert/strict';
import test from 'node:test';
import { GAMES_CATALOG } from '../data/catalog';
import {
  buildActivityChartData,
  buildGamePerformanceRows,
  buildLast7DaysChartData,
  formatDurationExact,
  formatMinutesReadable,
  formatSessionClock,
  MAX_DAILY_ACTIVITY_DAYS,
  mergeDailyActivity,
  recordDailyHighScore,
  recordDailyPlayTime,
  summarize7DayActivity,
  validateDailyActivity,
} from './activityStats';
import { createDefaultSave, recordLiveHighScore, recordPlayTime, touchRecentPlay } from './storage';

test('validateDailyActivity sanitizes invalid entries, deduplicates dates, keeps topGameId, and caps length', () => {
  const raw = [
    { date: '2026-12-20', playSeconds: 180, highScore: 500, sessions: 2, topGameId: 'nitro-drift' },
    { date: '2026-12-20', playSeconds: 240, highScore: 420, sessions: 3, topGameId: 'drive-mad' },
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
    topGameId: 'nitro-drift',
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

test('recordDailyHighScore keeps max daily score, attributes winning game, and increments sessions', () => {
  let entries = recordDailyHighScore([], 320, true, '2026-12-24', 'drive-mad');
  entries = recordDailyHighScore(entries, 180, true, '2026-12-24', 'turbo-snake');
  entries = recordDailyHighScore(entries, 940, false, '2026-12-24', 'joker-deck');

  assert.equal(entries.length, 1);
  assert.equal(entries[0].highScore, 940);
  assert.equal(entries[0].sessions, 2);
  assert.equal(entries[0].topGameId, 'joker-deck');
});

test('mergeDailyActivity merges two devices taking per-date maximums and winning game ID', () => {
  const a = [
    { date: '2026-12-22', playSeconds: 120, highScore: 400, sessions: 1, topGameId: 'drive-mad' as const },
    { date: '2026-12-24', playSeconds: 600, highScore: 900, sessions: 3, topGameId: 'nitro-drift' as const },
  ];
  const b = [
    { date: '2026-12-22', playSeconds: 300, highScore: 250, sessions: 2, topGameId: 'turbo-snake' as const },
    { date: '2026-12-23', playSeconds: 450, highScore: 1200, sessions: 4, topGameId: 'joker-deck' as const },
  ];

  const merged = mergeDailyActivity(a, b);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0], {
    date: '2026-12-22',
    playSeconds: 300,
    highScore: 400,
    sessions: 2,
    topGameId: 'drive-mad',
  });
  assert.deepEqual(merged[1], {
    date: '2026-12-23',
    playSeconds: 450,
    highScore: 1200,
    sessions: 4,
    topGameId: 'joker-deck',
  });
  assert.deepEqual(merged[2], {
    date: '2026-12-24',
    playSeconds: 600,
    highScore: 900,
    sessions: 3,
    topGameId: 'nitro-drift',
  });
});

test('buildActivityChartData supports both 7-day and 14-day rolling windows with rich summaries', () => {
  const entries = [
    { date: '2026-12-12', playSeconds: 420, highScore: 5000, sessions: 5, topGameId: 'joker-deck' as const },
    { date: '2026-12-20', playSeconds: 360, highScore: 750, sessions: 2, topGameId: 'drive-mad' as const },
    { date: '2026-12-24', playSeconds: 900, highScore: 1450, sessions: 4, topGameId: 'nitro-drift' as const },
  ];

  const points7 = buildLast7DaysChartData(entries, '2026-12-24');
  assert.equal(points7.length, 7);
  assert.equal(points7[0].date, '2026-12-18');
  assert.equal(points7[6].date, '2026-12-24');
  assert.equal(points7[6].label, 'Today');
  assert.equal(points7[6].isToday, true);
  assert.equal(points7[6].minutes, 15);
  assert.equal(points7[6].highScore, 1450);

  const summary7 = summarize7DayActivity(points7);
  assert.equal(summary7.windowDays, 7);
  assert.equal(summary7.totalMinutes, 21);
  assert.equal(summary7.peakScore, 1450);
  assert.equal(summary7.peakScoreGameId, 'nitro-drift');
  assert.equal(summary7.bestDayLabel, 'Today');
  assert.equal(summary7.bestDaySeconds, 900);
  assert.equal(summary7.activeDays, 2);
  assert.equal(summary7.totalSessions, 6);
  assert.equal(summary7.hasAnyData, true);

  const points14 = buildActivityChartData(entries, 14, '2026-12-24');
  assert.equal(points14.length, 14);
  assert.equal(points14[0].date, '2026-12-11');
  const summary14 = summarize7DayActivity(points14);
  assert.equal(summary14.peakScore, 5000);
  assert.equal(summary14.peakScoreGameId, 'joker-deck');
  assert.equal(summary14.activeDays, 3);
});

test('duration and session clock formatters produce readable tabular strings', () => {
  assert.equal(formatMinutesReadable(0), '0m');
  assert.equal(formatMinutesReadable(45), '45s');
  assert.equal(formatMinutesReadable(3660), '1h 1m');

  assert.equal(formatDurationExact(0), '0s');
  assert.equal(formatDurationExact(45), '45s');
  assert.equal(formatDurationExact(195), '3m 15s');
  assert.equal(formatDurationExact(3720), '1h 2m');

  assert.equal(formatSessionClock(0), '00:00');
  assert.equal(formatSessionClock(84), '01:24');
  assert.equal(formatSessionClock(3912), '1:05:12');
});

test('buildGamePerformanceRows ranks games by score, playtime, and runs with accurate share percentages', () => {
  let save = createDefaultSave();
  save = recordPlayTime(save, 600, 'shiesty', '2026-12-24');
  save = recordPlayTime(save, 300, 'nitro-drift', '2026-12-24');
  save = recordLiveHighScore(save, 'nitro-drift', 2400, '2026-12-24');
  save = recordLiveHighScore(save, 'joker-deck', 1200, '2026-12-24');
  save = touchRecentPlay(save, 'shiesty', 1000, true);
  save = touchRecentPlay(save, 'shiesty', 2000, true);
  save = touchRecentPlay(save, 'nitro-drift', 3000, true);

  const byScore = buildGamePerformanceRows(GAMES_CATALOG, save, 'score');
  assert.equal(byScore[0].game.id, 'nitro-drift');
  assert.equal(byScore[0].scoreBarPercent, 100);
  assert.equal(byScore[1].game.id, 'joker-deck');
  assert.equal(byScore[1].scoreBarPercent, 50);

  const byPlaytime = buildGamePerformanceRows(GAMES_CATALOG, save, 'playtime');
  assert.equal(byPlaytime[0].game.id, 'shiesty');
  assert.equal(byPlaytime[0].playSharePercent, 67);
  assert.equal(byPlaytime[1].game.id, 'nitro-drift');
  assert.equal(byPlaytime[1].playSharePercent, 33);

  const byRuns = buildGamePerformanceRows(GAMES_CATALOG, save, 'runs');
  assert.equal(byRuns[0].game.id, 'shiesty');
  assert.equal(byRuns[0].runs, 2);
});
