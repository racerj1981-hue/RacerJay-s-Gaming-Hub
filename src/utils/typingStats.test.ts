import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTypingMetrics,
  computeTypingSkillReward,
  getTypingTier,
  pickNextPassageIndex,
  TYPING_PASSAGES,
} from './typingStats';

test('computeTypingMetrics calculates WPM, accuracy, and completion accurately', () => {
  const target = 'hello world nitro';
  const metrics = computeTypingMetrics(target, target, 10_000);
  assert.equal(metrics.correctChars, target.length);
  assert.equal(metrics.incorrectChars, 0);
  assert.equal(metrics.accuracy, 100);
  assert.equal(metrics.completed, true);
  assert.ok(metrics.netWpm > 15);

  const partial = computeTypingMetrics(target, 'hxllo', 5_000);
  assert.equal(partial.correctChars, 4);
  assert.equal(partial.incorrectChars, 1);
  assert.equal(partial.accuracy, 80);
  assert.equal(partial.completed, false);
});

test('computeTypingSkillReward rejects sloppy mashing and rewards clean fast sprints', () => {
  assert.deepEqual(computeTypingSkillReward(80, 60), { xp: 0 });
  assert.deepEqual(computeTypingSkillReward(10, 100), { xp: 0 });
  const good = computeTypingSkillReward(70, 98);
  assert.ok(good.xp >= 30);
});

test('getTypingTier and pickNextPassageIndex work deterministically', () => {
  assert.equal(getTypingTier(100).label, 'Apex Typist');
  assert.equal(getTypingTier(60).label, 'Track Pro');
  assert.equal(pickNextPassageIndex(0), 1);
  assert.equal(pickNextPassageIndex(TYPING_PASSAGES.length - 1), 0);
});
