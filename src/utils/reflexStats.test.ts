import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReflexSessionStats,
  getReflexTier,
  MAX_REFLEX_HISTORY,
  recordReflexRun,
} from './reflexStats';

test('getReflexTier classifies reaction times into accurate driver tiers', () => {
  assert.equal(getReflexTier(null), null);
  assert.equal(getReflexTier(0), null);
  assert.equal(getReflexTier(185), 'F1 Apex Pro');
  assert.equal(getReflexTier(199), 'F1 Apex Pro');
  assert.equal(getReflexTier(200), 'Podium Reflex');
  assert.equal(getReflexTier(259), 'Podium Reflex');
  assert.equal(getReflexTier(260), 'Track Ready');
  assert.equal(getReflexTier(349), 'Track Ready');
  assert.equal(getReflexTier(350), 'Warmup Lap');
});

test('recordReflexRun keeps only the most recent MAX_REFLEX_HISTORY valid runs', () => {
  let runs: number[] = [];
  for (const ms of [310, 265, 240, 225, 215, 198, 205]) {
    runs = recordReflexRun(runs, ms);
  }
  assert.equal(runs.length, MAX_REFLEX_HISTORY);
  assert.deepEqual(runs, [240, 225, 215, 198, 205]);

  // Ignores invalid values without mutating history
  assert.deepEqual(recordReflexRun(runs, -10), runs);
  assert.deepEqual(recordReflexRun(runs, Number.NaN), runs);
});

test('computeReflexSessionStats computes average, best, spread, and PB delta accurately', () => {
  const empty = computeReflexSessionStats([], 210);
  assert.equal(empty.count, 0);
  assert.equal(empty.averageMs, null);
  assert.equal(empty.spreadMs, null);
  assert.equal(empty.latestDeltaVsPb, null);

  const single = computeReflexSessionStats([242], 210);
  assert.equal(single.count, 1);
  assert.equal(single.averageMs, 242);
  assert.equal(single.bestMs, 242);
  assert.equal(single.spreadMs, null);
  assert.equal(single.latestDeltaVsPb, 32);

  const multi = computeReflexSessionStats([260, 230, 210, 220], 210);
  assert.equal(multi.count, 4);
  assert.equal(multi.averageMs, 230);
  assert.equal(multi.bestMs, 210);
  assert.equal(multi.worstMs, 260);
  assert.equal(multi.spreadMs, 50);
  assert.equal(multi.latestMs, 220);
  assert.equal(multi.latestDeltaVsPb, 10);
});
