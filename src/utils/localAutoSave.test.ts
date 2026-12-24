import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultSave,
  mergeHubSaves,
  recordLiveHighScore,
  recordPlayTime,
  touchRecentPlay,
  validateSaveData,
} from './storage';
import { decodeSaveCode, encodeSaveCode } from './saveCode';
import { computeLocalSaveFingerprint, formatLastSavedLabel } from './localAutoSave';

test('recordPlayTime tracks per-game seconds, lifetime total, and daily activity automatically', () => {
  let save = createDefaultSave();
  save = recordPlayTime(save, 45, 'drive-mad', '2026-12-24');
  save = recordPlayTime(save, 120, 'drive-mad', '2026-12-24');
  save = recordPlayTime(save, 90, 'scritchy-scratchy', '2026-12-24');

  assert.equal(save.gamePlaySeconds['drive-mad'], 165);
  assert.equal(save.gamePlaySeconds['scritchy-scratchy'], 90);
  assert.equal(save.totalPlaySeconds, 255);
  assert.equal(save.dailyActivity.length, 1);
  assert.equal(save.dailyActivity[0].playSeconds, 255);
});

test('recordLiveHighScore persists new personal best mid-run immediately with topGameId attribution', () => {
  let save = createDefaultSave();
  save = touchRecentPlay(save, 'nitro-drift', 1000);
  save = recordLiveHighScore(save, 'nitro-drift', 840, '2026-12-24');

  assert.equal(save.highScores['nitro-drift'], 840);
  assert.equal(save.recentPlays[0].bestScore, 840);
  assert.equal(save.dailyActivity[0].highScore, 840);
  assert.equal(save.dailyActivity[0].topGameId, 'nitro-drift');

  // Lower live score must not overwrite personal best or trigger needless copy
  const unchanged = recordLiveHighScore(save, 'nitro-drift', 500, '2026-12-24');
  assert.equal(unchanged, save);
});

test('encodeSaveCode and mergeHubSaves preserve per-game playtime and totalPlaySeconds with zero sign-in', () => {
  let saveA = createDefaultSave();
  saveA = recordPlayTime(saveA, 320, 'geometry-dash', '2026-12-24');
  saveA = recordLiveHighScore(saveA, 'nitro-2048', 4096, '2026-12-24');

  const code = encodeSaveCode(saveA);
  const decoded = decodeSaveCode(code);
  assert.ok(decoded);
  assert.equal(decoded.gamePlaySeconds['geometry-dash'], 320);
  assert.equal(decoded.totalPlaySeconds, 320);
  assert.equal(decoded.dailyActivity[0].topGameId, 'nitro-2048');

  let saveB = createDefaultSave();
  saveB = recordPlayTime(saveB, 600, 'shiesty', '2026-12-24');
  const merged = mergeHubSaves(saveA, saveB);
  assert.equal(merged.gamePlaySeconds['geometry-dash'], 320);
  assert.equal(merged.gamePlaySeconds['shiesty'], 600);
  assert.equal(merged.totalPlaySeconds, 920);
});

test('validateSaveData backfills totalPlaySeconds from legacy dailyActivity automatically', () => {
  const legacy = validateSaveData({
    username: 'DesktopRacer',
    xp: 500,
    dailyActivity: [
      { date: '2026-12-22', playSeconds: 180, highScore: 300, sessions: 2 },
      { date: '2026-12-24', playSeconds: 420, highScore: 900, sessions: 3 },
    ],
  });
  assert.ok(legacy);
  assert.equal(legacy.totalPlaySeconds, 600);
});

test('formatLastSavedLabel and computeLocalSaveFingerprint behave deterministically', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatLastSavedLabel(null, now), 'Auto-save ready');
  assert.equal(formatLastSavedLabel(now - 5_000, now), 'Auto-saved just now');
  assert.equal(formatLastSavedLabel(now - 35_000, now), 'Auto-saved 35s ago');
  assert.equal(formatLastSavedLabel(now - 180_000, now), 'Auto-saved 3m ago');

  const a = createDefaultSave();
  const b = recordPlayTime(a, 30, 'slope', '2026-12-24');
  assert.notEqual(computeLocalSaveFingerprint(a), computeLocalSaveFingerprint(b));
});
