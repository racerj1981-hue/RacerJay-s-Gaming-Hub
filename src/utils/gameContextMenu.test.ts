import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import {
  computeGameMastery,
  GAME_PROFILES,
  getRelatedGames,
  getUniqueGameProfile,
} from '../data/gameProfiles';
import {
  buildGameStatsClipboardCard,
  clampContextMenuPosition,
  consumeFromPlayQueue,
  MAX_PINNED_GAMES,
  MAX_PLAY_QUEUE,
  prioritizePinnedGames,
  promoteQueuedGameToFront,
  resetSingleGameRecord,
  sanitizeGameGoal,
  togglePinnedGame,
  togglePlayQueueGame,
} from './gameContextMenu';
import { createDefaultSave } from './storage';

test('every catalog game has a complete unique profile with 3 pro tips and valid similar IDs', () => {
  const validIds = new Set(GAMES_CATALOG.map((g) => g.id));
  for (const game of GAMES_CATALOG) {
    const profile = getUniqueGameProfile(game.id);
    assert.ok(profile, `Missing profile for ${game.id}`);
    assert.ok(profile.vibe.length > 3);
    assert.equal(profile.highlights.length, 3);
    assert.equal(profile.proTips.length, 3);
    assert.ok(profile.suggestedGoalScore > 0);
    for (const simId of profile.similarIds) {
      assert.ok(validIds.has(simId), `Invalid similarId ${simId} on ${game.id}`);
      assert.notEqual(simId, game.id, `Self similarId on ${game.id}`);
    }
    const related = getRelatedGames(game, GAMES_CATALOG);
    assert.equal(related.length, 3);
  }
  assert.equal(Object.keys(GAME_PROFILES).length, GAMES_CATALOG.length);
});

test('computeGameMastery progresses from Unranked up to Apex Legend based on real telemetry', () => {
  const fresh = createDefaultSave();
  const initial = computeGameMastery('drive-mad', fresh, 0);
  assert.equal(initial.tier, 'Unranked');
  assert.equal(initial.points, 0);

  const active = {
    ...fresh,
    highScores: { 'drive-mad': 350 },
    gamePlaySeconds: { 'drive-mad': 420 },
    recentPlays: [{ gameId: 'drive-mad' as const, lastPlayedAt: Date.now(), playCount: 6, bestScore: 350 }],
  };
  const mid = computeGameMastery('drive-mad', active, 2);
  assert.ok(mid.points >= 160);
  assert.ok(mid.tier === 'Master' || mid.tier === 'Apex Legend');
});

test('clampContextMenuPosition keeps context menu strictly within viewport margins', () => {
  const bottomRight = clampContextMenuPosition(1420, 880, 280, 420, 1440, 900, 12);
  assert.ok(bottomRight.left + 280 <= 1440 - 12);
  assert.ok(bottomRight.top + 420 <= 900 - 12);
  assert.ok(bottomRight.left >= 12);
  assert.ok(bottomRight.top >= 12);

  const topLeft = clampContextMenuPosition(4, 4, 280, 420, 1440, 900, 12);
  assert.equal(topLeft.left, 12);
  assert.equal(topLeft.top, 12);
});

test('togglePinnedGame enforces MAX_PINNED_GAMES and prioritizes pinned games at top of library', () => {
  let pinned: Array<typeof GAMES_CATALOG[number]['id']> = [];
  for (let i = 0; i < MAX_PINNED_GAMES; i++) {
    const res = togglePinnedGame(pinned, GAMES_CATALOG[i].id);
    assert.equal(res.action, 'pinned');
    pinned = res.pinned;
  }
  const over = togglePinnedGame(pinned, GAMES_CATALOG[MAX_PINNED_GAMES].id);
  assert.equal(over.action, 'limit');
  assert.equal(over.pinned.length, MAX_PINNED_GAMES);

  const ordered = prioritizePinnedGames(GAMES_CATALOG, ['nitro-2048', 'slope']);
  assert.equal(ordered[0].id, 'nitro-2048');
  assert.equal(ordered[1].id, 'slope');
  assert.equal(ordered.length, GAMES_CATALOG.length);
});

test('play queue helpers toggle, cap, promote, and consume games cleanly', () => {
  let queue: Array<typeof GAMES_CATALOG[number]['id']> = [];
  for (let i = 0; i < MAX_PLAY_QUEUE; i++) {
    const res = togglePlayQueueGame(queue, GAMES_CATALOG[i].id);
    assert.equal(res.action, 'added');
    queue = res.queue;
  }
  const capped = togglePlayQueueGame(queue, GAMES_CATALOG[MAX_PLAY_QUEUE].id);
  assert.equal(capped.action, 'limit');

  const promoted = promoteQueuedGameToFront(queue, GAMES_CATALOG[3].id);
  assert.equal(promoted[0], GAMES_CATALOG[3].id);

  const afterConsume = consumeFromPlayQueue(promoted, GAMES_CATALOG[3].id);
  assert.equal(afterConsume.includes(GAMES_CATALOG[3].id), false);
  assert.equal(afterConsume.length, MAX_PLAY_QUEUE - 1);
});

test('sanitizeGameGoal, buildGameStatsClipboardCard, and resetSingleGameRecord work cleanly', () => {
  assert.equal(sanitizeGameGoal('1,500'), 1500);
  assert.equal(sanitizeGameGoal('-50'), null);
  assert.equal(sanitizeGameGoal('abc'), null);

  const save = {
    ...createDefaultSave(),
    username: 'ApexJay',
    highScores: { 'drive-mad': 240, slope: 45 },
    gamePlaySeconds: { 'drive-mad': 180, slope: 90 },
    gameGoals: { 'drive-mad': 300 },
    gameNotes: { 'drive-mad': 'feather gas on stage 4', slope: 'stay centered' },
  };
  const dm = GAMES_CATALOG.find((g) => g.id === 'drive-mad')!;
  const card = buildGameStatsClipboardCard(dm, save, 1);
  assert.match(card, /Drive Mad — ApexJay/);
  assert.match(card, /240 \(Goal: 300\)/);

  const wiped = resetSingleGameRecord(save, 'drive-mad');
  assert.equal(wiped.highScores['drive-mad'], undefined);
  assert.equal(wiped.gameGoals?.['drive-mad'], undefined);
  assert.equal(wiped.gameNotes?.['drive-mad'], undefined);
  // Other games stay 100% untouched!
  assert.equal(wiped.highScores.slope, 45);
  assert.equal(wiped.gameNotes?.slope, 'stay centered');
});
