import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaveEnemyQueue,
  canBuildOnTile,
  computeWaveClearBonus,
  getTowerEffectiveStats,
  getTowerSellRefund,
  getTowerUpgradeCost,
  selectFirstTargetInRange,
  TD_PATH_WAYPOINTS,
} from './bastionTdLogic';

test('canBuildOnTile blocks path waypoints and out-of-bounds cells while allowing build pads', () => {
  const [startX, startY] = TD_PATH_WAYPOINTS[0];
  assert.equal(canBuildOnTile(startX, startY), false);
  assert.equal(canBuildOnTile(-1, 0), false);
  assert.equal(canBuildOnTile(99, 2), false);
  assert.equal(canBuildOnTile(1, 3), true);
});

test('tower upgrades increase stats, cap at Lv 3, and sell refund returns 75%', () => {
  const lv1 = getTowerEffectiveStats('pulse', 1);
  const lv2 = getTowerEffectiveStats('pulse', 2);
  const lv3 = getTowerEffectiveStats('pulse', 3);
  assert.ok(lv2.damage > lv1.damage);
  assert.ok(lv3.damage > lv2.damage);
  assert.ok(lv3.range > lv1.range);

  assert.ok((getTowerUpgradeCost('pulse', 1) ?? 0) > 0);
  assert.ok((getTowerUpgradeCost('pulse', 2) ?? 0) > (getTowerUpgradeCost('pulse', 1) ?? 0));
  assert.equal(getTowerUpgradeCost('pulse', 3), null);
  assert.equal(getTowerSellRefund(100), 75);
});

test('buildWaveEnemyQueue scales waves and spawns a Boss every 5 waves', () => {
  const w1 = buildWaveEnemyQueue(1);
  const w5 = buildWaveEnemyQueue(5);
  assert.ok(w1.length >= 8);
  assert.equal(w1.some((e) => e.kind === 'boss'), false);
  assert.equal(w5.some((e) => e.kind === 'boss'), true);
  assert.ok(computeWaveClearBonus(5) > computeWaveClearBonus(1));
});

test('selectFirstTargetInRange picks furthest alive enemy within radius', () => {
  const enemies = [
    { id: 1, x: 2, y: 2, progress: 0.4, hp: 50 },
    { id: 2, x: 2.5, y: 2.2, progress: 0.75, hp: 40 },
    { id: 3, x: 9, y: 8, progress: 0.95, hp: 40 }, // out of range
    { id: 4, x: 2.1, y: 2.1, progress: 0.9, hp: 0 }, // dead
  ];
  const target = selectFirstTargetInRange(2, 2, 2.5, enemies);
  assert.equal(target?.id, 2);
});
