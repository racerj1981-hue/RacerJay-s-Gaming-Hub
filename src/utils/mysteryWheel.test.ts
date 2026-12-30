import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import {
  buildSpinReelSequence,
  getEligibleWheelGames,
  getWheelFilterCount,
  pickMysteryWheelGame,
} from './mysteryWheel';

test('getEligibleWheelGames includes all catalog games, Unplayed pool, and falls back gracefully on empty filters', () => {
  const allGames = getEligibleWheelGames(GAMES_CATALOG, [], 'All');
  assert.equal(allGames.length, GAMES_CATALOG.length);

  const racingOnly = getEligibleWheelGames(GAMES_CATALOG, [], 'Racing');
  assert.ok(racingOnly.length > 0);
  assert.ok(racingOnly.every((g) => g.category === 'Racing'));

  // Empty favorites safely falls back to the full catalog instead of returning []
  const emptyFavFallback = getEligibleWheelGames(GAMES_CATALOG, [], 'Favorites');
  assert.equal(emptyFavFallback.length, GAMES_CATALOG.length);
  assert.equal(getWheelFilterCount(GAMES_CATALOG, [], 'Favorites'), 0);

  // Populated favorites filters strictly to favorited games
  const favPool = getEligibleWheelGames(GAMES_CATALOG, ['drive-mad', 'slope'], 'Favorites');
  assert.deepEqual(
    favPool.map((g) => g.id).sort(),
    ['drive-mad', 'slope']
  );

  // Unplayed pool excludes played games and reports exact count
  const unplayedPool = getEligibleWheelGames(GAMES_CATALOG, [], 'Unplayed', ['drive-mad', 'slope']);
  assert.equal(unplayedPool.length, GAMES_CATALOG.length - 2);
  assert.equal(unplayedPool.some((g) => g.id === 'drive-mad'), false);
  assert.equal(getWheelFilterCount(GAMES_CATALOG, [], 'Unplayed', ['drive-mad', 'slope']), GAMES_CATALOG.length - 2);
});

test('pickMysteryWheelGame avoids repeating the previous pick when 2+ games exist', () => {
  const pair = GAMES_CATALOG.slice(0, 2);
  const pick = pickMysteryWheelGame(pair, pair[0].id, () => 0);
  assert.ok(pick);
  assert.equal(pick!.id, pair[1].id);

  // Single-element pool still returns that element cleanly
  const single = pickMysteryWheelGame([pair[0]], pair[0].id, () => 0.5);
  assert.equal(single?.id, pair[0].id);

  // Empty pool returns null
  assert.equal(pickMysteryWheelGame([], null), null);
});

test('buildSpinReelSequence always lands cleanly on the winner in the final slot', () => {
  const pool = GAMES_CATALOG.slice(0, 5);
  const winner = pool[3];
  const reel = buildSpinReelSequence(pool, winner, 15);
  assert.equal(reel.length, 15);
  assert.equal(reel[reel.length - 1].id, winner.id);
});
