import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STACK_CANVAS_HEIGHT,
  buildStackGameIframeUrl,
  computeStackGameOverCamera,
  evaluateStackDrop,
  parseStackGameMessage,
} from './stackGameBridge';

test('buildStackGameIframeUrl encodes mute, best score, and reload nonce cleanly', () => {
  const baseUrl = buildStackGameIframeUrl({ soundEnabled: true, bestScore: 0 });
  assert.equal(baseUrl, './games/stack-game/index.html?v=gv24-fixed-1');

  const fullUrl = buildStackGameIframeUrl({ soundEnabled: false, bestScore: 34, reloadNonce: 3 });
  assert.equal(fullUrl, './games/stack-game/index.html?v=gv24-fixed-1&muted=1&best=34&r=3');
});

test('parseStackGameMessage validates gameId, message type, and numeric sanitization', () => {
  assert.equal(parseStackGameMessage(null), null);
  assert.equal(parseStackGameMessage({ gameId: 'block-blast', type: 'score', score: 10 }), null);
  assert.equal(parseStackGameMessage({ gameId: 'stack-game', type: 'invalid' }), null);

  assert.deepEqual(parseStackGameMessage({ gameId: 'stack-game', type: 'ready', score: 0, bestScore: 14 }), {
    type: 'ready',
    score: 0,
    bestScore: 14,
  });

  assert.deepEqual(
    parseStackGameMessage({ gameId: 'stack-game', type: 'score', score: 7.9, bestScore: 14, perfectStreak: 3 }),
    {
      type: 'score',
      score: 7,
      bestScore: 14,
      perfectStreak: 3,
    }
  );

  assert.deepEqual(parseStackGameMessage({ gameId: 'stack-game', type: 'gameover', score: 19, bestScore: 19 }), {
    type: 'gameover',
    score: 19,
    bestScore: 19,
  });
});

test('evaluateStackDrop prevents 0-width ghost block bug when edges barely touch', () => {
  // Touching at exact right edge (0px overlap) must register as a miss
  const edgeTouch = evaluateStackDrop(650, 300, 350, 300);
  assert.equal(edgeTouch.hit, false);
  assert.equal(edgeTouch.nextWidth, 0);

  // Sub-pixel grazing overlap (< 1.5px) must also register as a miss
  const subPixel = evaluateStackDrop(649, 300, 350, 300);
  assert.equal(subPixel.hit, false);
});

test('evaluateStackDrop snaps perfect alignments and trims overhangs with accurate offcut shards', () => {
  // Within 2.5% tolerance (7.5px on a 300px block) -> snaps cleanly without shrinking
  const perfect = evaluateStackDrop(355, 300, 350, 300);
  assert.equal(perfect.hit, true);
  assert.equal(perfect.perfect, true);
  assert.equal(perfect.nextX, 350);
  assert.equal(perfect.nextWidth, 300);
  assert.equal(perfect.offcut, null);

  // Overhang on the right side trims width and emits right offcut shard
  const rightTrim = evaluateStackDrop(410, 300, 350, 300);
  assert.equal(rightTrim.hit, true);
  assert.equal(rightTrim.perfect, false);
  assert.equal(rightTrim.nextX, 410);
  assert.equal(rightTrim.nextWidth, 240);
  assert.deepEqual(rightTrim.offcut, { x: 650, width: 60, side: 1 });

  // Overhang on the left side trims width and emits left offcut shard
  const leftTrim = evaluateStackDrop(300, 300, 350, 300);
  assert.equal(leftTrim.hit, true);
  assert.equal(leftTrim.perfect, false);
  assert.equal(leftTrim.nextX, 350);
  assert.equal(leftTrim.nextWidth, 250);
  assert.deepEqual(leftTrim.offcut, { x: 300, width: 50, side: -1 });
});

test('computeStackGameOverCamera keeps short stacks unscaled and fits tall stacks inside the viewport', () => {
  const shortCam = computeStackGameOverCamera(5, 350, 300);
  assert.deepEqual(shortCam, { scale: 1, translateX: 0, translateY: 0 });

  const tallCam = computeStackGameOverCamera(30, 420, 120);
  assert.ok(tallCam.scale < 1 && tallCam.scale >= 0.14);
  // Base of tower (y = 800) should map to bottom margin (800 - 36 = 764)
  const projectedBaseY = STACK_CANVAS_HEIGHT * tallCam.scale + tallCam.translateY;
  assert.ok(Math.abs(projectedBaseY - (STACK_CANVAS_HEIGHT - 36)) < 0.001);
});
