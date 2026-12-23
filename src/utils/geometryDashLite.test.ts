import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GD_LITE_LEVELS,
  createGdLiteState,
  placePracticeCheckpoint,
  respawnGdLite,
  stepGdLite,
} from './geometryDashLite';

test('GD_LITE_LEVELS contains 4 distinct rhythm levels with valid obstacle coordinates', () => {
  assert.equal(GD_LITE_LEVELS.length, 4);
  for (const lvl of GD_LITE_LEVELS) {
    assert.ok(lvl.lengthTiles >= 150);
    assert.ok(lvl.obstacles.length >= 25);
    assert.ok(lvl.speed > 8);
  }
});

test('cube jump clears floor spike and lands cleanly on ground', () => {
  const st = createGdLiteState(0, false, 0);
  // Advance just before first spike at x=14
  for (let i = 0; i < 65; i++) {
    stepGdLite(st, 0.02, { holdJump: false, justPressed: false });
  }
  assert.equal(st.player.dead, false);
  // Jump over spike
  stepGdLite(st, 0.02, { holdJump: true, justPressed: true });
  assert.equal(st.lastEvent, 'jump');
  assert.ok(st.player.vy > 10);
  for (let i = 0; i < 40; i++) {
    stepGdLite(st, 0.02, { holdJump: false, justPressed: false });
  }
  assert.equal(st.player.dead, false);
  assert.ok(st.player.x > 16);
});

test('running directly into a spike crashes and respawns at checkpoint in practice mode', () => {
  const st = createGdLiteState(0, true, 0);
  for (let i = 0; i < 40; i++) {
    stepGdLite(st, 0.02, { holdJump: false, justPressed: false });
  }
  const cpX = st.player.x;
  placePracticeCheckpoint(st);
  assert.equal(st.checkpoints.length, 1);

  // Keep running into first spike at x=14 without jumping
  for (let i = 0; i < 100 && !st.player.dead; i++) {
    stepGdLite(st, 0.02, { holdJump: false, justPressed: false });
  }
  assert.equal(st.player.dead, true);

  respawnGdLite(st);
  assert.equal(st.player.dead, false);
  assert.equal(st.player.x, cpX);
  assert.equal(st.attempt, 2);
});

test('crossing ship portal switches player mode to ship and responds to thrust', () => {
  const st = createGdLiteState(0, false, 0);
  st.player.x = 91.5;
  stepGdLite(st, 0.04, { holdJump: false, justPressed: false });
  stepGdLite(st, 0.04, { holdJump: false, justPressed: false });
  assert.equal(st.player.mode, 'ship');

  const yBefore = st.player.y;
  for (let i = 0; i < 12; i++) {
    stepGdLite(st, 0.02, { holdJump: true, justPressed: false });
  }
  assert.ok(st.player.y > yBefore + 0.5);
});
