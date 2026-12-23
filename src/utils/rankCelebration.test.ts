import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createConfettiBurst,
  detectRankUpEvent,
  getNextRankTier,
  getRankTitle,
  stepConfettiParticles,
} from './rankCelebration.ts';

test('getRankTitle and getNextRankTier map levels across all hub rank tiers', () => {
  assert.equal(getRankTitle(1), 'Rookie Driver');
  assert.equal(getRankTitle(2), 'Street Runner');
  assert.equal(getRankTitle(3), 'Street Runner');
  assert.equal(getRankTitle(4), 'Track Specialist');
  assert.equal(getRankTitle(6), 'Apex Contender');
  assert.equal(getRankTitle(10), 'Pro Circuit Driver');
  assert.equal(getRankTitle(15), 'Grand Prix Legend');
  assert.equal(getRankTitle(25), 'Grand Prix Legend');

  assert.equal(getNextRankTier(1)?.title, 'Street Runner');
  assert.equal(getNextRankTier(2)?.title, 'Track Specialist');
  assert.equal(getNextRankTier(15), null);
});

test('detectRankUpEvent returns null when XP stays in the same level and detects single + multi-level jumps', () => {
  assert.equal(detectRankUpEvent(0, 249, 'Drive Mad'), null);
  assert.equal(detectRankUpEvent(250, 250, 'Drive Mad'), null);

  const lvl2 = detectRankUpEvent(230, 265, 'Drive Mad · Score Milestone', 12345);
  assert.ok(lvl2);
  assert.equal(lvl2.prevLevel, 1);
  assert.equal(lvl2.newLevel, 2);
  assert.equal(lvl2.levelsGained, 1);
  assert.equal(lvl2.prevRankTitle, 'Rookie Driver');
  assert.equal(lvl2.newRankTitle, 'Street Runner');
  assert.equal(lvl2.promotedRankTier, true);
  assert.equal(lvl2.currentLevelXp, 15);
  assert.equal(lvl2.nextLevelXp, 425);
  assert.equal(lvl2.source, 'Drive Mad · Score Milestone');

  // Level 2 -> 3 stays in Street Runner tier (threshold 675 XP)
  const lvl3 = detectRankUpEvent(600, 690, 'Skill Bounty');
  assert.ok(lvl3);
  assert.equal(lvl3.prevLevel, 2);
  assert.equal(lvl3.newLevel, 3);
  assert.equal(lvl3.promotedRankTier, false);
  assert.equal(lvl3.newRankTitle, 'Street Runner');

  // Multi-level jump (Level 1 -> Level 4 Track Specialist at 1,325 XP)
  const jump = detectRankUpEvent(0, 1340, 'Big Trophy');
  assert.ok(jump);
  assert.equal(jump.prevLevel, 1);
  assert.equal(jump.newLevel, 4);
  assert.equal(jump.levelsGained, 3);
  assert.equal(jump.promotedRankTier, true);
  assert.equal(jump.newRankTitle, 'Track Specialist');
});

test('confetti burst generator and physics step produce smooth gravity, sway, and lifetime expiry', () => {
  let seed = 42;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const particles = createConfettiBurst(60, 1440, 900, 'cannons', deterministicRng);
  assert.equal(particles.length, 60);
  assert.ok(particles.every((p) => p.vy < 0 && p.opacity === 1));

  // Step forward 1 second (60 frames)
  let current = particles;
  for (let i = 0; i < 60; i++) {
    current = stepConfettiParticles(current, 1 / 60, 900);
  }
  assert.ok(current.length > 0, 'particles should still be alive after 1s');

  // Step forward another 6 seconds — all particles must expire cleanly
  for (let i = 0; i < 360; i++) {
    current = stepConfettiParticles(current, 1 / 60, 900);
  }
  assert.equal(current.length, 0, 'all confetti particles should settle/expire cleanly');
});
