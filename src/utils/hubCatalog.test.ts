import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import { getSimilarGames } from './hubCatalog';

test('getSimilarGames recommends same-category titles first and never includes current game', () => {
  const nitro2048 = GAMES_CATALOG.find((g) => g.id === 'nitro-2048');
  assert.ok(nitro2048);

  const recs = getSimilarGames(nitro2048, GAMES_CATALOG, 3);
  assert.equal(recs.length, 3);
  assert.equal(recs.some((g) => g.id === nitro2048.id), false);
  // First two recommendations for 2048 Nitro (Puzzle) should be the other Puzzle titles (Portal 2 & Portal 2: Source)
  assert.equal(recs[0].category, 'Puzzle');
  assert.equal(recs[1].category, 'Puzzle');
  // Third fills from featured titles
  assert.equal(recs[2].featured, true);
});

test('getSimilarGames handles edge counts cleanly', () => {
  const first = GAMES_CATALOG[0];
  assert.deepEqual(getSimilarGames(first, GAMES_CATALOG, 0), []);
  assert.deepEqual(getSimilarGames(first, [first], 3), []);
});
