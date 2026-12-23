import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSave,
  formatGameLevelBadge,
  mergeHubSaves,
  recordGameLevelProgress,
  validateSaveData,
} from './storage';
import { decodeSaveCode, encodeSaveCode } from './saveCode';
import {
  buildFirestoreHubSavePayload,
  computeCloudSaveFingerprint,
  parseFirestoreHubSaveDoc,
} from './cloudSave';

test('recordGameLevelProgress monotonically tracks unlocked levels and completed stages', () => {
  let save = createDefaultSave();
  save = recordGameLevelProgress(save, 'drive-mad', {
    unlockedLevel: 4,
    currentLevel: 4,
    highestLevel: 4,
    completedLevel: 3,
    label: 'Stage',
  });

  assert.equal(save.gameLevels['drive-mad']?.unlockedLevel, 4);
  assert.deepEqual(save.gameLevels['drive-mad']?.completedLevels, [3]);
  assert.equal(formatGameLevelBadge('drive-mad', save.gameLevels['drive-mad']), 'Stage 4/10');

  // Replaying stage 1 must never lower unlockedLevel or highestLevel
  const replayed = recordGameLevelProgress(save, 'drive-mad', {
    currentLevel: 1,
    completedLevel: 1,
  });
  assert.equal(replayed.gameLevels['drive-mad']?.unlockedLevel, 4);
  assert.equal(replayed.gameLevels['drive-mad']?.highestLevel, 4);
  assert.equal(replayed.gameLevels['drive-mad']?.currentLevel, 1);
  assert.deepEqual(replayed.gameLevels['drive-mad']?.completedLevels, [1, 3]);
});

test('formatGameLevelBadge formats Drive Mad, Apex Breaker, Meteor Defense, Joker Deck, and OvO', () => {
  assert.equal(
    formatGameLevelBadge('drive-mad', {
      unlockedLevel: 10,
      currentLevel: 10,
      highestLevel: 10,
      completedLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    }),
    'All 10 Stages'
  );
  assert.equal(
    formatGameLevelBadge('apex-breaker', { unlockedLevel: 3, currentLevel: 3, highestLevel: 3 }),
    'Stage 3'
  );
  assert.equal(
    formatGameLevelBadge('meteor-defense', { unlockedLevel: 5, currentLevel: 5, highestLevel: 5 }),
    'Wave 5'
  );
  assert.equal(
    formatGameLevelBadge('joker-deck', { unlockedLevel: 4, currentLevel: 4, highestLevel: 4 }),
    'Blind 4'
  );
  assert.equal(
    formatGameLevelBadge('ovo', { unlockedLevel: 7, currentLevel: 7, highestLevel: 7 }),
    'Level 7'
  );
});

test('mergeHubSaves keeps highest XP, scores, levels, 2048 board, and OvO snapshot', () => {
  const local = {
    ...createDefaultSave(),
    username: 'RacerJay',
    xp: 240,
    highScores: { 'drive-mad': 300, 'nitro-drift': 900 },
    gameLevels: {
      'drive-mad': { unlockedLevel: 4, currentLevel: 4, highestLevel: 4, completedLevels: [1, 2, 3] },
    },
    saved2048: {
      score: 120,
      grid: [
        [2, 4, 0, 0],
        [0, 8, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
    },
    ovoSaveSnapshot: { ovo_lvl: '3' },
  };

  const cloud = {
    ...createDefaultSave(),
    username: 'TurboJay',
    xp: 680,
    highScores: { 'drive-mad': 200, 'apex-breaker': 1500 },
    gameLevels: {
      'drive-mad': { unlockedLevel: 6, currentLevel: 5, highestLevel: 6, completedLevels: [1, 4, 5] },
      'meteor-defense': { unlockedLevel: 4, currentLevel: 4, highestLevel: 4 },
    },
    saved2048: {
      score: 512,
      grid: [
        [16, 8, 4, 2],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
    },
    ovoSaveSnapshot: { ovo_skin: 'gold' },
  };

  const merged = mergeHubSaves(local, cloud);
  assert.equal(merged.username, 'TurboJay');
  assert.equal(merged.xp, 680);
  assert.equal(merged.highScores['drive-mad'], 300);
  assert.equal(merged.highScores['apex-breaker'], 1500);
  assert.equal(merged.gameLevels['drive-mad']?.unlockedLevel, 6);
  assert.deepEqual(merged.gameLevels['drive-mad']?.completedLevels, [1, 2, 3, 4, 5]);
  assert.equal(merged.gameLevels['meteor-defense']?.highestLevel, 4);
  assert.equal(merged.saved2048?.score, 512);
  assert.deepEqual(merged.ovoSaveSnapshot, { ovo_skin: 'gold', ovo_lvl: '3' });
});

test('encodeSaveCode and decodeSaveCode round-trip levels, scores, and XP cleanly', () => {
  const original = recordGameLevelProgress(
    {
      ...createDefaultSave(),
      username: 'ChromebookAce',
      xp: 455,
      highScores: { 'drive-mad': 400, 'meteor-defense': 1250 },
      totalGamesPlayed: 7,
      unlockedAchievements: ['first-launch', 'bridge-master'],
      completedBounties: ['drive-mad-300'],
      bestReactionMs: 218,
      dailyStreak: {
        currentStreak: 4,
        bestStreak: 7,
        lastClaimDate: '2026-12-23',
        totalDaysClaimed: 12,
      },
    },
    'drive-mad',
    { unlockedLevel: 5, currentLevel: 5, highestLevel: 5, completedLevels: [1, 2, 3, 4] }
  );

  const code = encodeSaveCode(original);
  assert.ok(code.startsWith('RJ1-'));

  const restored = decodeSaveCode(code);
  assert.ok(restored);
  assert.equal(restored.username, 'ChromebookAce');
  assert.equal(restored.xp, 455);
  assert.equal(restored.highScores['drive-mad'], 400);
  assert.equal(restored.gameLevels['drive-mad']?.unlockedLevel, 5);
  assert.deepEqual(restored.gameLevels['drive-mad']?.completedLevels, [1, 2, 3, 4]);
  assert.equal(restored.bestReactionMs, 218);
  assert.equal(restored.dailyStreak.currentStreak, 4);
  assert.equal(restored.dailyStreak.bestStreak, 7);
  assert.equal(restored.dailyStreak.lastClaimDate, '2026-12-23');
  assert.equal(restored.dailyStreak.totalDaysClaimed, 12);

  // Invalid codes must fail closed
  assert.equal(decodeSaveCode('INVALID-CODE'), null);
  assert.equal(decodeSaveCode('RJ1-%%%not-valid-base64%%%'), null);
});

test('validateSaveData migrates legacy Drive Mad high scores into unlocked stages', () => {
  const migrated = validateSaveData({
    username: 'LegacyDriver',
    xp: 200,
    highScores: { 'drive-mad': 350 },
  });
  assert.ok(migrated);
  assert.equal(migrated.gameLevels['drive-mad']?.unlockedLevel, 4);
  assert.deepEqual(migrated.gameLevels['drive-mad']?.completedLevels, [1, 2, 3]);
});

test('Firestore cloudSave payload flattens 2048 grid and enforces security rule bounds', () => {
  const oversized = {
    ...createDefaultSave(),
    username: 'A'.repeat(80),
    xp: 999_999_999,
    theme: 'amber' as const,
    notesText: 'x'.repeat(5000),
    bestReactionMs: 5, // Below minimum valid 10ms
    saved2048: {
      score: 2048,
      grid: [
        [2, 4, 8, 16],
        [32, 64, 128, 256],
        [512, 1024, 0, 0],
        [0, 0, 0, 0],
      ],
    },
    gameLevels: {
      'drive-mad': { unlockedLevel: 5, currentLevel: 5, highestLevel: 5, completedLevels: [1, 2, 3, 4] },
    },
  };

  const payload = buildFirestoreHubSavePayload('uid-123', oversized, {
    createdAt: 'TS_CREATE',
    updatedAt: 'TS_UPDATE',
  });

  assert.equal(payload.ownerId, 'uid-123');
  assert.equal(payload.username.length, 32);
  assert.equal(payload.xp, 100000000);
  assert.equal(payload.notesText.length, 4000);
  assert.equal(payload.bestReactionMs, null);
  assert.equal(payload.saved2048?.cells.length, 16);
  assert.deepEqual(payload.saved2048?.cells.slice(0, 4), [2, 4, 8, 16]);

  const parsed = parseFirestoreHubSaveDoc(payload);
  assert.ok(parsed);
  assert.equal(parsed.saved2048?.score, 2048);
  assert.deepEqual(parsed.saved2048?.grid[0], [2, 4, 8, 16]);
  assert.equal(parsed.gameLevels['drive-mad']?.unlockedLevel, 5);
  assert.equal(payload.dailyStreak.currentStreak, 0);
  assert.equal(parsed.dailyStreak.currentStreak, 0);

  // Fingerprint stays stable for identical saves
  const fp1 = computeCloudSaveFingerprint(parsed);
  const fp2 = computeCloudSaveFingerprint({ ...parsed });
  assert.equal(fp1, fp2);
});
