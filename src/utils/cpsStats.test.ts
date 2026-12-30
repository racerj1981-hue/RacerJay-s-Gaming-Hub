import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCps,
  computeCpsXpReward,
  formatCps,
  getCpsTier,
} from './cpsStats';

test('computeCps and formatCps calculate accurate click speeds', () => {
  assert.equal(computeCps(47, 5), 9.4);
  assert.equal(computeCps(0, 5), 0);
  assert.equal(computeCps(10, 0), 0);
  assert.equal(formatCps(9.4), '9.4 CPS');
  assert.equal(formatCps(null), '—');
});

test('getCpsTier and computeCpsXpReward classify performance tiers accurately', () => {
  assert.equal(getCpsTier(4.2), 'Warming Up');
  assert.equal(getCpsTier(8.1), 'Track Turbo');
  assert.equal(getCpsTier(12.5), 'Overclocked Legend');

  assert.equal(computeCpsXpReward(5.2), 0);
  assert.equal(computeCpsXpReward(6.5), 10);
  assert.equal(computeCpsXpReward(9.0), 18);
  assert.equal(computeCpsXpReward(11.4), 28);
});
