import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySurvivorUpgrade,
  computeSurvivorScore,
  computeWaveDifficulty,
  createInitialLoadout,
  getEnemyStats,
  pickEnemyArchetype,
  rollUpgradeChoices,
  xpRequiredForRunLevel,
} from './apexSurvivorEngine';

test('createInitialLoadout and applySurvivorUpgrade scale weapons and cap ranks cleanly', () => {
  let loadout = createInitialLoadout();
  assert.equal(loadout.boltCount, 1);
  assert.equal(loadout.bladeCount, 0);

  loadout = applySurvivorUpgrade(loadout, 'twin-blaster');
  assert.equal(loadout.boltCount, 2);
  assert.ok(loadout.boltDamage > 24);

  loadout = applySurvivorUpgrade(loadout, 'orbit-blades');
  assert.equal(loadout.bladeCount, 2);

  loadout = applySurvivorUpgrade(loadout, 'hull-plating');
  assert.equal(loadout.maxHp, 125);
  assert.equal(loadout.hp, 125);
});

test('rollUpgradeChoices returns unique non-maxed upgrades', () => {
  const loadout = createInitialLoadout();
  const picks = rollUpgradeChoices(loadout, 3, () => 0.25);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map((p) => p.id)).size, 3);
});

test('computeWaveDifficulty ramps gently at opening then introduces sniper & juggernaut', () => {
  const early = computeWaveDifficulty(4);
  assert.equal(early.wave, 1);
  assert.ok(early.spawnIntervalSec >= 0.95);
  assert.equal(early.archetypeWeights.sniper, 0);
  assert.equal(early.archetypeWeights.juggernaut, 0);

  const late = computeWaveDifficulty(75);
  assert.ok(late.wave >= 4);
  assert.ok(late.spawnIntervalSec < early.spawnIntervalSec);
  assert.ok(late.archetypeWeights.sniper > 0);
  assert.ok(late.archetypeWeights.juggernaut > 0);

  assert.equal(pickEnemyArchetype(late, 0.05), 'swarmer');
  assert.equal(pickEnemyArchetype(late, 0.99), 'juggernaut');

  const boss = getEnemyStats('boss', late);
  const swarmer = getEnemyStats('swarmer', late);
  assert.ok(boss.hp > swarmer.hp * 8);
});

test('xpRequiredForRunLevel and computeSurvivorScore scale monotonically', () => {
  assert.ok(xpRequiredForRunLevel(3) > xpRequiredForRunLevel(2));
  assert.ok(xpRequiredForRunLevel(2) > xpRequiredForRunLevel(1));
  assert.equal(computeSurvivorScore(10, 30, 3), 10 * 20 + 30 * 3 + 2 * 50);
});
