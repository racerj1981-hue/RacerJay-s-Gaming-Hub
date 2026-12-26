import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLoadingProgress,
  clampMonotonicProgress,
  computeGeometryDashCombinedProgress,
  computeScritchyProgress,
  formatElapsedLoadTime,
  formatLoadingPercentLabel,
  getProgressBarFillPercent,
  isLoadingStalled,
  sanitizeLoadingStatus,
} from './loadingProgress';

test('clampMonotonicProgress clamps bounds and never regresses backwards', () => {
  assert.equal(clampMonotonicProgress(null, null), null);
  assert.equal(clampMonotonicProgress(null, 24.6), 25);
  assert.equal(clampMonotonicProgress(42, 18), 42);
  assert.equal(clampMonotonicProgress(42, null), 42);
  assert.equal(clampMonotonicProgress(42, 130), 100);
  assert.equal(clampMonotonicProgress(null, -15), 0);
});

test('advanceLoadingProgress stays monotonic within a session and resets cleanly on new sessionKey', () => {
  let state = advanceLoadingProgress({ sessionKey: 'slope-0', progress: null }, 35, 'slope-0');
  assert.equal(state.progress, 35);
  assert.equal(state.sessionKey, 'slope-0');

  // Same session: lower value cannot regress
  state = advanceLoadingProgress(state, 12, 'slope-0');
  assert.equal(state.progress, 35);

  // Same session: null keeps high-water mark
  state = advanceLoadingProgress(state, null, 'slope-0');
  assert.equal(state.progress, 35);

  // Same session: advances cleanly
  state = advanceLoadingProgress(state, 82, 'slope-0');
  assert.equal(state.progress, 82);

  // New sessionKey (Retry / Switch Server): resets immediately instead of freezing at 82%
  state = advanceLoadingProgress(state, 8, 'slope-1');
  assert.equal(state.sessionKey, 'slope-1');
  assert.equal(state.progress, 8);

  // New sessionKey with indeterminate null starts fresh at null
  state = advanceLoadingProgress(state, null, 'slope-2');
  assert.equal(state.sessionKey, 'slope-2');
  assert.equal(state.progress, null);
});

test('sanitizeLoadingStatus strips duplicate embedded percentages when readout is displayed', () => {
  assert.equal(
    sanitizeLoadingStatus('Initializing game (20%)...', 90),
    'Initializing game...'
  );
  assert.equal(
    sanitizeLoadingStatus('Downloading WebGL runtime 64%', 64),
    'Downloading WebGL runtime'
  );
  assert.equal(
    sanitizeLoadingStatus('Preparing Drive Mad…', 45),
    'Preparing Drive Mad…'
  );
  // When indeterminate (null), keeps status intact
  assert.equal(
    sanitizeLoadingStatus('Initializing game (20%)...', null),
    'Initializing game (20%)...'
  );
});

test('isLoadingStalled, formatElapsedLoadTime, and getProgressBarFillPercent behave cleanly', () => {
  assert.equal(isLoadingStalled(0, 12), false);
  assert.equal(isLoadingStalled(11.9, 12), false);
  assert.equal(isLoadingStalled(12, 12), true);
  assert.equal(isLoadingStalled(25, 12), true);

  assert.equal(formatElapsedLoadTime(3), '3s');
  assert.equal(formatElapsedLoadTime(59.9), '59s');
  assert.equal(formatElapsedLoadTime(60), '1m 00s');
  assert.equal(formatElapsedLoadTime(74), '1m 14s');

  assert.equal(getProgressBarFillPercent(0), 3);
  assert.equal(getProgressBarFillPercent(1), 4);
  assert.equal(getProgressBarFillPercent(50), 50);
  assert.equal(getProgressBarFillPercent(100), 100);
  assert.equal(getProgressBarFillPercent(140), 100);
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
