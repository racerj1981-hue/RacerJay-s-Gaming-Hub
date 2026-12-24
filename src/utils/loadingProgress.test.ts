import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMonotonicProgress,
  computeGeometryDashCombinedProgress,
  computeScritchyProgress,
  formatLoadingPercentLabel,
} from './loadingProgress';

test('clampMonotonicProgress clamps bounds and never regresses backwards', () => {
  assert.equal(clampMonotonicProgress(null, null), null);
  assert.equal(clampMonotonicProgress(null, 24.6), 25);
  assert.equal(clampMonotonicProgress(42, 18), 42);
  assert.equal(clampMonotonicProgress(42, null), 42);
  assert.equal(clampMonotonicProgress(42, 130), 100);
  assert.equal(clampMonotonicProgress(null, -15), 0);
});

test('formatLoadingPercentLabel omits redundant label when indeterminate', () => {
  assert.equal(formatLoadingPercentLabel(null), null);
  assert.equal(formatLoadingPercentLabel(0), '0%');
  assert.equal(formatLoadingPercentLabel(87.4), '87%');
  assert.equal(formatLoadingPercentLabel(104), '100%');
});

test('computeGeometryDashCombinedProgress never jumps backwards from download to booting', () => {
  assert.equal(
    computeGeometryDashCombinedProgress({
      checking: true,
      phase: 'checking',
      wasmPct: 0,
      dataPct: 0,
      bootPct: 0,
    }),
    null
  );

  const endOfDownload = computeGeometryDashCombinedProgress({
    checking: false,
    phase: 'loading',
    wasmPct: 100,
    dataPct: 100,
    bootPct: 0,
  });
  const startOfBoot = computeGeometryDashCombinedProgress({
    checking: false,
    phase: 'booting',
    wasmPct: 100,
    dataPct: 100,
    bootPct: 0,
  });
  const endOfBoot = computeGeometryDashCombinedProgress({
    checking: false,
    phase: 'booting',
    wasmPct: 100,
    dataPct: 100,
    bootPct: 100,
  });

  assert.equal(endOfDownload, 88);
  assert.equal(startOfBoot, 88);
  assert.ok(startOfBoot! >= endOfDownload!);
  assert.equal(endOfBoot, 99);
});

test('computeScritchyProgress maps download, Unity init, and ready smoothly without regression', () => {
  assert.equal(computeScritchyProgress({ downloadedBytes: 0, totalBytes: 200 }), 0);
  assert.equal(computeScritchyProgress({ downloadedBytes: 100, totalBytes: 200 }), 43);
  assert.equal(computeScritchyProgress({ downloadedBytes: 200, totalBytes: 200 }), 86);
  assert.equal(
    computeScritchyProgress({ downloadedBytes: 200, totalBytes: 200, unityProgress: 0 }),
    86
  );
  assert.equal(
    computeScritchyProgress({ downloadedBytes: 200, totalBytes: 200, unityProgress: 0.9 }),
    98
  );
  assert.equal(
    computeScritchyProgress({ downloadedBytes: 200, totalBytes: 200, ready: true }),
    100
  );
});
