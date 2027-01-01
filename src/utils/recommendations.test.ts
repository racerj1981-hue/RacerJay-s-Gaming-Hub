import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import { createDefaultSave } from './storage';
import { buildSmartPicks, getTopFavoriteCategory } from './recommendations';

test('getTopFavoriteCategory identifies the player strongest category from playtime and favorites', () => {
  const save = createDefaultSave();
  save.favorites = ['drive-mad', 'nitro-drift'];
  save.gamePlaySeconds = { 'drive-mad': 300 };
  assert.equal(getTopFavoriteCategory(GAMES_CATALOG, save), 'Racing');
});

test('buildSmartPicks returns unique picks and prioritizes partial bounty progress in auto mode', () => {
  const save = createDefaultSave();
  save.highScores = { 'drive-mad': 120 }; // 80% toward Bridge Runner (150)
  const picks = buildSmartPicks(GAMES_CATALOG, save, 'auto', 3);

  assert.equal(picks.length, 3);
  const uniqueIds = new Set(picks.map((p) => p.game.id));
  assert.equal(uniqueIds.size, 3);
  assert.equal(picks[0].game.id, 'drive-mad');
  assert.equal(picks[0].tag, 'Almost Complete');
});

test('buildSmartPicks supports quick and unplayed moods cleanly', () => {
  const save = createDefaultSave();
  save.recentPlays = [
    { gameId: 'dirtillion', lastPlayedAt: Date.now(), playCount: 2, bestScore: 0 },
  ];

  const unplayedPicks = buildSmartPicks(GAMES_CATALOG, save, 'unplayed', 3);
  assert.equal(unplayedPicks.length, 3);
  assert.ok(!unplayedPicks.some((p) => p.game.id === 'dirtillion'));

  const quickPicks = buildSmartPicks(GAMES_CATALOG, save, 'quick', 3);
  assert.equal(quickPicks.length, 3);
  assert.equal(quickPicks[0].tag, 'Quick Break');
});
