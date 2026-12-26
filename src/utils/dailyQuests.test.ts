import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimDailyQuestReward,
  claimDailySweepChest,
  createDefaultDailyQuests,
  DAILY_SWEEP_XP_REWARD,
  ensureDailyQuestsForDate,
  evaluateDailyQuests,
  getDailyQuestsForDate,
  mergeDailyQuests,
  recordQuestGameActivity,
  recordQuestPlayTime,
  validateDailyQuests,
} from './dailyQuests';
import {
  claimHubDailyQuest,
  claimHubDailySweep,
  createDefaultSave,
  recordGameSession,
  recordPlayTime,
} from './storage';
import { decodeSaveCode, encodeSaveCode } from './saveCode';

test('getDailyQuestsForDate deterministically returns 3 distinct slot quests per day', () => {
  const dayA = getDailyQuestsForDate('2026-12-24');
  const dayARepeat = getDailyQuestsForDate('2026-12-24');
  assert.equal(dayA.length, 3);
  assert.deepEqual(dayA, dayARepeat);
  assert.deepEqual(
    dayA.map((q) => q.slot),
    [1, 2, 3]
  );
});

test('daily quests track playtime, unique games, sessions, peak score, and rollover on new day', () => {
  const day = '2026-12-24';
  let state = createDefaultDailyQuests(day);
  state = recordQuestPlayTime(state, 300, 'drive-mad', day);
  state = recordQuestGameActivity(state, 'slope', 120, true, day);
  state = recordQuestGameActivity(state, 'ovo', 600, true, day);
  state = recordQuestGameActivity(state, 'nitro-drift', 550, true, day);

  const evalRes = evaluateDailyQuests(state, day);
  assert.equal(evalRes.completedCount, 3);
  assert.equal(evalRes.claimableCount, 3);
  assert.equal(evalRes.sweepClaimable, false);

  // Claim all 3 quests — prevent double-claim on any quest
  for (const item of evalRes.quests) {
    const first = claimDailyQuestReward(state, item.quest.id, day);
    assert.equal(first.claimed, true);
    assert.ok(first.xpReward > 0);
    state = first.updated;

    const duplicate = claimDailyQuestReward(state, item.quest.id, day);
    assert.equal(duplicate.claimed, false);
    assert.equal(duplicate.xpReward, 0);
  }

  // Now Sweep Chest becomes claimable
  const readyForSweep = evaluateDailyQuests(state, day);
  assert.equal(readyForSweep.allQuestsClaimed, true);
  assert.equal(readyForSweep.sweepClaimable, true);
  assert.equal(readyForSweep.totalClaimableActions, 1);

  const sweep = claimDailySweepChest(state, day);
  assert.equal(sweep.claimed, true);
  assert.equal(sweep.xpReward, DAILY_SWEEP_XP_REWARD);
  state = sweep.updated;

  // Cannot double-claim Sweep Chest
  assert.equal(claimDailySweepChest(state, day).claimed, false);

  // Next day resets cleanly
  const nextDay = ensureDailyQuestsForDate(state, '2026-12-25');
  assert.equal(nextDay.date, '2026-12-25');
  assert.equal(nextDay.playSecondsToday, 0);
  assert.equal(nextDay.claimedQuestIds.length, 0);
  assert.equal(nextDay.sweepClaimed, false);
});

test('mergeDailyQuests and validateDailyQuests preserve highest progress safely', () => {
  const day = '2026-12-24';
  const a = {
    ...createDefaultDailyQuests(day),
    playSecondsToday: 95,
    gamesPlayedToday: ['slope' as const],
    peakScoreToday: 200,
    claimedQuestIds: ['dq-play-90s'],
  };
  const b = {
    ...createDefaultDailyQuests(day),
    playSecondsToday: 40,
    gamesPlayedToday: ['ovo' as const, 'slope' as const],
    sessionsToday: 2,
    peakScoreToday: 450,
    sweepClaimed: true,
  };
  const merged = mergeDailyQuests(a, b);
  assert.equal(merged.playSecondsToday, 95);
  assert.deepEqual(merged.gamesPlayedToday, ['slope', 'ovo']);
  assert.equal(merged.sessionsToday, 2);
  assert.equal(merged.peakScoreToday, 450);
  assert.equal(merged.sweepClaimed, true);

  const validated = validateDailyQuests(merged, day);
  assert.equal(validated.peakScoreToday, 450);

  const stale = validateDailyQuests(merged, '2026-12-25');
  assert.equal(stale.date, '2026-12-25');
  assert.equal(stale.peakScoreToday, 0);
});

test('Hub storage integration awards XP and persists Daily Quests in RJ1 Save Codes', () => {
  const day = '2026-12-24';
  let save = createDefaultSave();
  save = { ...save, dailyQuests: createDefaultDailyQuests(day) };
  save = recordPlayTime(save, 300, 'drive-mad', day);
  save = recordGameSession(save, 'nitro-drift', 750, 20, new Date('2026-12-24T12:00:00').getTime()).updated;
  save = recordGameSession(save, 'turbo-snake', 400, 15, new Date('2026-12-24T12:05:00').getTime()).updated;
  save = recordGameSession(save, 'ovo', 100, 10, new Date('2026-12-24T12:10:00').getTime()).updated;

  const defs = getDailyQuestsForDate(day);
  const beforeXp = save.xp;

  for (const def of defs) {
    const res = claimHubDailyQuest(save, def.id, day);
    assert.equal(res.claimed, true);
    save = res.updated;
  }

  assert.ok(save.xp > beforeXp);

  const sweep = claimHubDailySweep(save, day);
  assert.equal(sweep.claimed, true);
  assert.equal(sweep.xpGained, DAILY_SWEEP_XP_REWARD);
  save = sweep.updated;

  // Save code round-trip preserves dailyQuests when decoded on the same day
  const todaySave = createDefaultSave();
  const withTodayProgress = recordPlayTime(todaySave, 75, 'slope');
  const code = encodeSaveCode(withTodayProgress);
  const decoded = decodeSaveCode(code);
  assert.ok(decoded);
  assert.equal(decoded!.dailyQuests.playSecondsToday, 75);
  assert.ok(decoded!.dailyQuests.gamesPlayedToday.includes('slope'));
});
