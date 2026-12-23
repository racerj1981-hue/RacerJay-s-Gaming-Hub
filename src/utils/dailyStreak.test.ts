import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimDailyLoginStreak,
  createDefaultDailyStreak,
  diffCalendarDays,
  getDailyStreakStatus,
  getRewardXpForStreakDay,
  isValidDateKey,
  mergeDailyStreaks,
  validateDailyStreak,
} from './dailyStreak';
import { claimDailyLoginBonus, createDefaultSave } from './storage';

test('calendar date validation and day difference handle month/year boundaries cleanly', () => {
  assert.equal(isValidDateKey('2026-12-23'), true);
  assert.equal(isValidDateKey('2026-02-29'), false); // 2026 is not a leap year
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('not-a-date'), false);

  assert.equal(diffCalendarDays('2026-12-23', '2026-12-23'), 0);
  assert.equal(diffCalendarDays('2026-12-23', '2026-12-24'), 1);
  assert.equal(diffCalendarDays('2026-12-31', '2027-01-01'), 1);
  assert.equal(diffCalendarDays('2026-03-07', '2026-03-08'), 1); // DST spring-forward boundary
});

test('daily streak escalates XP across 7 consecutive days and awards weekly veteran bonus', () => {
  assert.equal(getRewardXpForStreakDay(1), 35);
  assert.equal(getRewardXpForStreakDay(2), 50);
  assert.equal(getRewardXpForStreakDay(3), 70);
  assert.equal(getRewardXpForStreakDay(4), 95);
  assert.equal(getRewardXpForStreakDay(5), 125);
  assert.equal(getRewardXpForStreakDay(6), 160);
  assert.equal(getRewardXpForStreakDay(7), 225);
  // Day 8 starts cycle 2 with +15 veteran bonus
  assert.equal(getRewardXpForStreakDay(8), 50);
  assert.equal(getRewardXpForStreakDay(14), 240);
  // Hard cap enforced cleanly
  assert.equal(getRewardXpForStreakDay(200), 300);
});

test('claiming daily login streak advances consecutive days, prevents same-day double claims, and resets after missed day', () => {
  const initial = createDefaultDailyStreak();
  const s0 = getDailyStreakStatus(initial, '2026-12-20');
  assert.equal(s0.canClaimToday, true);
  assert.equal(s0.claimedToday, false);
  assert.equal(s0.todayRewardXp, 35);
  assert.equal(s0.cycleDays[0].state, 'available');

  // Day 1 claim
  const day1 = claimDailyLoginStreak(initial, '2026-12-20');
  assert.equal(day1.claimed, true);
  assert.equal(day1.xpGained, 35);
  assert.equal(day1.newStreakCount, 1);
  assert.equal(day1.updatedStreak.bestStreak, 1);
  assert.equal(day1.updatedStreak.totalDaysClaimed, 1);

  // Double-claim same day is strictly blocked
  const repeat = claimDailyLoginStreak(day1.updatedStreak, '2026-12-20');
  assert.equal(repeat.claimed, false);
  assert.equal(repeat.xpGained, 0);

  // Consecutive Day 2 claim
  const day2 = claimDailyLoginStreak(day1.updatedStreak, '2026-12-21');
  assert.equal(day2.claimed, true);
  assert.equal(day2.xpGained, 50);
  assert.equal(day2.newStreakCount, 2);
  assert.equal(day2.updatedStreak.bestStreak, 2);

  // Consecutive Day 3 claim
  const day3 = claimDailyLoginStreak(day2.updatedStreak, '2026-12-22');
  assert.equal(day3.claimed, true);
  assert.equal(day3.xpGained, 70);
  assert.equal(day3.newStreakCount, 3);
  assert.equal(day3.updatedStreak.bestStreak, 3);

  // Skip Dec 23 -> arrive Dec 24: streak resets to Day 1, bestStreak preserved at 3
  const brokenStatus = getDailyStreakStatus(day3.updatedStreak, '2026-12-24');
  assert.equal(brokenStatus.streakBroken, true);
  assert.equal(brokenStatus.effectiveStreak, 0);
  assert.equal(brokenStatus.todayRewardXp, 35);

  const restarted = claimDailyLoginStreak(day3.updatedStreak, '2026-12-24');
  assert.equal(restarted.claimed, true);
  assert.equal(restarted.newStreakCount, 1);
  assert.equal(restarted.xpGained, 35);
  assert.equal(restarted.updatedStreak.bestStreak, 3);
  assert.equal(restarted.updatedStreak.totalDaysClaimed, 4);
});

test('claimDailyLoginBonus updates HubSaveData XP, streak, and detects level-ups', () => {
  const save = { ...createDefaultSave(), xp: 230 }; // 20 XP shy of Level 2 (250 XP)
  const res = claimDailyLoginBonus(save, '2026-12-23');
  assert.equal(res.claimed, true);
  assert.equal(res.xpGained, 35);
  assert.equal(res.updated.xp, 265);
  assert.equal(res.leveledUp, true);
  assert.equal(res.prevLevel, 1);
  assert.equal(res.newLevel, 2);
  assert.equal(res.updated.dailyStreak.currentStreak, 1);
  assert.equal(res.updated.dailyStreak.lastClaimDate, '2026-12-23');
});

test('validateDailyStreak and mergeDailyStreaks sanitize and preserve best progress', () => {
  const bad = validateDailyStreak({ currentStreak: -5, bestStreak: 999999, lastClaimDate: 'bad' });
  assert.equal(bad.currentStreak, 0);
  assert.equal(bad.lastClaimDate, null);

  const merged = mergeDailyStreaks(
    { currentStreak: 2, bestStreak: 5, lastClaimDate: '2026-12-21', totalDaysClaimed: 8 },
    { currentStreak: 4, bestStreak: 4, lastClaimDate: '2026-12-23', totalDaysClaimed: 10 }
  );
  assert.equal(merged.lastClaimDate, '2026-12-23');
  assert.equal(merged.currentStreak, 4);
  assert.equal(merged.bestStreak, 5);
  assert.equal(merged.totalDaysClaimed, 10);
});
