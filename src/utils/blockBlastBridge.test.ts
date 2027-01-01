import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlockBlastIframeUrl, parseBlockBlastMessage } from './blockBlastBridge';

test('buildBlockBlastIframeUrl encodes mute, best score, and reload nonce cleanly', () => {
  const unmuted = buildBlockBlastIframeUrl({ soundEnabled: true, bestScore: 0 });
  assert.equal(unmuted, './games/block-blast/index.html?v=aayanaqdas-1');

  const mutedWithBest = buildBlockBlastIframeUrl({
    soundEnabled: false,
    bestScore: 1450.9,
    reloadNonce: 2,
  });
  assert.equal(
    mutedWithBest,
    './games/block-blast/index.html?v=aayanaqdas-1&muted=1&best=1450&r=2'
  );
});

test('parseBlockBlastMessage ignores unrelated messages and normalizes valid bridge events', () => {
  assert.equal(parseBlockBlastMessage(null), null);
  assert.equal(parseBlockBlastMessage({ gameId: 'other-game', type: 'blockblast:score', score: 50 }), null);
  assert.equal(parseBlockBlastMessage({ gameId: 'block-blast', type: 'unknown' }), null);

  assert.deepEqual(
    parseBlockBlastMessage({
      gameId: 'block-blast',
      type: 'hub:game-ready',
      score: 0,
      bestScore: 420,
    }),
    { type: 'ready', score: 0, bestScore: 420 }
  );

  assert.deepEqual(
    parseBlockBlastMessage({
      gameId: 'block-blast',
      type: 'blockblast:score',
      score: 215.7,
      bestScore: 500,
      streak: 3,
      state: 'PLAYING',
    }),
    { type: 'score', score: 215, bestScore: 500, streak: 3, state: 'PLAYING' }
  );

  assert.deepEqual(
    parseBlockBlastMessage({
      gameId: 'block-blast',
      type: 'blockblast:gameover',
      score: 880,
      bestScore: 880,
    }),
    { type: 'gameover', score: 880, bestScore: 880 }
  );

  assert.deepEqual(
    parseBlockBlastMessage({
      gameId: 'block-blast',
      type: 'blockblast:reset',
      bestScore: -10,
    }),
    { type: 'reset', bestScore: 0 }
  );
});
