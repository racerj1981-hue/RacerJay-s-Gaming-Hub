import assert from 'node:assert/strict';
import test from 'node:test';
import { GAMES_CATALOG } from '../data/catalog';
import {
  buildActivityChartData,
  buildGamePerformanceRows,
  buildLast7DaysChartData,
  formatCompactScore,
  formatDurationExact,
  formatMinutesReadable,
  formatPlaytimeClear,
  formatSessionClock,
  MAX_DAILY_ACTIVITY_DAYS,
  mergeDailyActivity,
  recordDailyHighScore,
  recordDailyPlayTime,
  summarize7DayActivity,
  validateDailyActivity,
} from './activityStats';
import {
  createDefaultSave,
  mergeHubSaves,
  recordGameSession,
  recordLiveHighScore,
  recordPlayTime,
  touchRecentPlay,
  validateSaveData,
} from './storage';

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

test('buildActivityChartData supports both 7-day and 14-day rolling windows, short sessions, and distinct weekdays', () => {
  const entries = [
    { date: '2026-12-12', playSeconds: 420, highScore: 5000, sessions: 5, topGameId: 'joker-deck' as const },
    { date: '2026-12-20', playSeconds: 360, highScore: 750, sessions: 2, topGameId: 'drive-mad' as const },
    { date: '2026-12-23', playSeconds: 2, highScore: 0, sessions: 1 },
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

  // A short 2-second session must remain > 0 minutes so chart bars stay visible
  assert.ok(points7[5].minutes >= 0.02);

  const summary7 = summarize7DayActivity(points7);
  assert.equal(summary7.windowDays, 7);
  assert.equal(summary7.totalMinutes, 21);
  assert.equal(summary7.peakScore, 1450);
  assert.equal(summary7.peakScoreGameId, 'nitro-drift');
  assert.equal(summary7.bestDayLabel, 'Today');
  assert.equal(summary7.bestDaySeconds, 900);
  assert.equal(summary7.activeDays, 3);
  assert.equal(summary7.totalSessions, 7);
  assert.equal(summary7.hasAnyData, true);

  const points14 = buildActivityChartData(entries, 14, '2026-12-24');
  assert.equal(points14.length, 14);
  assert.equal(points14[0].date, '2026-12-11');
  // 14-day mode must provide distinct weekday label (e.g. 'Fri') instead of duplicating numeric date
  assert.equal(points14[0].label, '12/11');
  assert.equal(points14[0].weekday, 'Fri');
  assert.notEqual(points14[0].weekday, points14[0].label);

  const summary14 = summarize7DayActivity(points14);
  assert.equal(summary14.peakScore, 5000);
  assert.equal(summary14.peakScoreGameId, 'joker-deck');
  assert.equal(summary14.activeDays, 4);
});

test('duration, session clock, and compact score formatters produce readable guarded strings', () => {
  assert.equal(formatMinutesReadable(0), '0m');
  assert.equal(formatMinutesReadable(45), '45s');
  assert.equal(formatMinutesReadable(3660), '1h 1m');
  assert.equal(formatMinutesReadable(Number.NaN), '0m');

  assert.equal(formatDurationExact(0), '0s');
  assert.equal(formatDurationExact(45), '45s');
  assert.equal(formatDurationExact(195), '3m 15s');
  assert.equal(formatDurationExact(3720), '1h 2m');
  assert.equal(formatDurationExact(-15), '0s');

  assert.equal(formatPlaytimeClear(0), '0 min');
  assert.equal(formatPlaytimeClear(45), '45 sec');
  assert.equal(formatPlaytimeClear(125), '2 min 5 sec');
  assert.equal(formatPlaytimeClear(Number.POSITIVE_INFINITY), '0 min');

  assert.equal(formatSessionClock(0), '00:00');
  assert.equal(formatSessionClock(84), '01:24');
  assert.equal(formatSessionClock(3912), '1:05:12');
  assert.equal(formatSessionClock(Number.NaN), '00:00');

  assert.equal(formatCompactScore(0), '0');
  assert.equal(formatCompactScore(950), '950');
  assert.equal(formatCompactScore(1000), '1k');
  assert.equal(formatCompactScore(1500), '1.5k');
  assert.equal(formatCompactScore(1_200_000), '1.2M');
  assert.equal(formatCompactScore(-50), '0');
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

test('opening a game and finishing 1 run records exactly 1 run everywhere without double-counting', () => {
  let save = createDefaultSave();
  const now = new Date('2026-12-24T12:00:00').getTime();

  // Launch game (does not increment playCount yet)
  save = touchRecentPlay(save, 'nitro-2048', now, false);
  assert.equal(save.recentPlays[0].playCount, 0);
  assert.equal(save.totalGamesPlayed, 0);

  // Finish 1 scored run
  save = recordGameSession(save, 'nitro-2048', 256, 0, now + 5000).updated;
  assert.equal(save.totalGamesPlayed, 1);
  assert.equal(save.recentPlays[0].playCount, 1);
  assert.equal(save.recentPlays[0].bestScore, 256);
  assert.equal(save.highScores['nitro-2048'], 256);
  assert.equal(save.dailyActivity[0].sessions, 1);
  assert.equal(save.dailyActivity[0].highScore, 256);
});

test('unscored games record real sessions when countSession is true without polluting highScores with 0', () => {
  let save = createDefaultSave();
  const now = new Date('2026-12-24T12:00:00').getTime();

  save = touchRecentPlay(save, 'shiesty', now, false);
  save = recordPlayTime(save, 12, 'shiesty', '2026-12-24');
  save = recordGameSession(save, 'shiesty', 0, 0, now + 12000, { countSession: true }).updated;

  assert.equal(save.totalGamesPlayed, 1);
  assert.equal(save.recentPlays[0].playCount, 1);
  assert.equal(save.highScores['shiesty'], undefined);
  assert.equal(save.dailyActivity[0].sessions, 1);
  assert.equal(save.gamePlaySeconds['shiesty'], 12);
});

test('playing more than 8 games retains all per-game run counts and best scores without eviction', () => {
  let save = createDefaultSave();
  const baseTime = new Date('2026-12-24T10:00:00').getTime();
  const twelveGames = GAMES_CATALOG.slice(0, 12);

  twelveGames.forEach((game, idx) => {
    save = touchRecentPlay(save, game.id, baseTime + idx * 1000, false);
    save = recordGameSession(save, game.id, (idx + 1) * 100, 0, baseTime + idx * 1000 + 500).updated;
  });

  assert.equal(save.recentPlays.length, 12);
  const rows = buildGamePerformanceRows(GAMES_CATALOG, save, 'runs');
  const playedRows = rows.filter((r) => r.runs === 1);
  assert.equal(playedRows.length, 12);
});

test('validateSaveData and mergeHubSaves reconcile highScores with recentPlays and strip 0 scores', () => {
  const validated = validateSaveData({
    version: 3,
    highScores: { 'nitro-2048': 0, 'drive-mad': 400 },
    recentPlays: [
      { gameId: 'drive-mad', lastPlayedAt: 1000, playCount: 2, bestScore: 750 },
      { gameId: 'turbo-snake', lastPlayedAt: 2000, playCount: 1, bestScore: 310 },
    ],
  });

  assert.ok(validated);
  assert.equal(validated.highScores['nitro-2048'], undefined);
  assert.equal(validated.highScores['drive-mad'], 750);
  assert.equal(validated.highScores['turbo-snake'], 310);
  assert.equal(validated.recentPlays.find((r) => r.gameId === 'drive-mad')?.bestScore, 750);

  let saveA = createDefaultSave();
  saveA = recordLiveHighScore(saveA, 'joker-deck', 900, '2026-12-24');
  assert.equal(saveA.recentPlays.find((r) => r.gameId === 'joker-deck')?.bestScore, 900);

  let saveB = createDefaultSave();
  saveB = recordGameSession(saveB, 'joker-deck', 1400, 0, Date.now()).updated;

  const merged = mergeHubSaves(saveA, saveB);
  assert.equal(merged.highScores['joker-deck'], 1400);
  assert.equal(merged.recentPlays.find((r) => r.gameId === 'joker-deck')?.bestScore, 1400);
});

