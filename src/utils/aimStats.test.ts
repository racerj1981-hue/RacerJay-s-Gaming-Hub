import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAimAccuracy,
  computeAimScore,
  computeAimXpReward,
  computeAverageHitMs,
  generateNextTargetPosition,
  getAimTier,
} from './aimStats';

test('generateNextTargetPosition stays within safe bounds and separates from previous target', () => {
  const prev = { xPct: 50, yPct: 50 };
  let seed = 0.17;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  for (let i = 0; i < 20; i += 1) {
    const next = generateNextTargetPosition(prev, 18, deterministicRng);
    assert.ok(next.xPct >= 11 && next.xPct <= 89);
    assert.ok(next.yPct >= 15 && next.yPct <= 85);
    assert.ok(Math.hypot(next.xPct - prev.xPct, next.yPct - prev.yPct) >= 18);
  }
});

test('computeAimAccuracy and computeAverageHitMs handle normal and edge inputs', () => {
  assert.equal(computeAimAccuracy(0, 0), 0);
  assert.equal(computeAimAccuracy(15, 0), 100);
  assert.equal(computeAimAccuracy(15, 5), 75);
  assert.equal(computeAverageHitMs([]), null);
  assert.equal(computeAverageHitMs([300, 400, 500]), 400);
});

test('computeAimScore rewards faster hits, higher accuracy, and precision mode', () => {
  const steady = computeAimScore({
    hits: 15,
    misses: 4,
    avgHitMs: 650,
    bestStreak: 6,
    difficulty: 'standard',
  });
  const sharp = computeAimScore({
    hits: 15,
    misses: 0,
    avgHitMs: 360,
    bestStreak: 15,
    difficulty: 'standard',
  });
  const precision = computeAimScore({
    hits: 15,
    misses: 0,
    avgHitMs: 360,
    bestStreak: 15,
    difficulty: 'precision',
  });

  assert.ok(sharp > steady);
  assert.ok(precision > sharp);
});

test('computeAimXpReward and getAimTier classify scores accurately', () => {
  assert.equal(computeAimXpReward(500, 50, 15), 0);
  assert.equal(computeAimXpReward(1500, 75, 15), 10);
  assert.equal(computeAimXpReward(2600, 82, 15), 18);
  assert.equal(computeAimXpReward(4300, 94, 30), 28);

  assert.equal(getAimTier(4500), 'Apex Marksman');
  assert.equal(getAimTier(3100), 'Deadeye Pro');
  assert.equal(getAimTier(2100), 'Sharpshooter');
  assert.equal(getAimTier(1300), 'Steady Aim');
  assert.equal(getAimTier(600), 'Warming Up');
});
