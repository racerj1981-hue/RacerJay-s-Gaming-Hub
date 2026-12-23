import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampUiVolume,
  createDefaultPreferences,
  getAccentPreset,
  getCornerDockTimings,
  getLibraryGridClasses,
  getLibraryGridColumnCount,
  validatePreferences,
} from './preferences';
import { createDefaultSave, validateSaveData } from './storage';

test('createDefaultPreferences returns sane experience defaults', () => {
  const prefs = createDefaultPreferences();
  assert.equal(prefs.accent, 'ember');
  assert.equal(prefs.gridDensity, 'comfortable');
  assert.equal(prefs.showSpotlight, true);
  assert.equal(prefs.autoCycleSpotlight, true);
  assert.equal(prefs.cardTiltEnabled, true);
  assert.equal(prefs.ambientEffects, true);
  assert.equal(prefs.reducedMotion, false);
  assert.equal(prefs.uiVolume, 80);
  assert.equal(prefs.hoverSounds, true);
  assert.equal(prefs.cornerDockAutoHide, 'normal');
  assert.equal(prefs.defaultSortMode, 'featured');
});

test('validatePreferences sanitizes invalid inputs and clamps volume', () => {
  const cleaned = validatePreferences({
    accent: 'cobalt',
    gridDensity: 'compact',
    showSpotlight: false,
    autoCycleSpotlight: false,
    cardTiltEnabled: false,
    ambientEffects: false,
    reducedMotion: true,
    uiVolume: 145,
    hoverSounds: false,
    cornerDockAutoHide: 'hover-only',
    defaultSortMode: 'top-score',
  });

  assert.equal(cleaned.accent, 'cobalt');
  assert.equal(cleaned.gridDensity, 'compact');
  assert.equal(cleaned.showSpotlight, false);
  assert.equal(cleaned.autoCycleSpotlight, false);
  assert.equal(cleaned.cardTiltEnabled, false);
  assert.equal(cleaned.ambientEffects, false);
  assert.equal(cleaned.reducedMotion, true);
  assert.equal(cleaned.uiVolume, 100);
  assert.equal(cleaned.hoverSounds, false);
  assert.equal(cleaned.cornerDockAutoHide, 'hover-only');
  assert.equal(cleaned.defaultSortMode, 'top-score');

  const fallback = validatePreferences({
    accent: 'invalid-color',
    gridDensity: 'huge',
    uiVolume: -20,
    cornerDockAutoHide: 'never',
    defaultSortMode: 'bogus',
  });
  assert.equal(fallback.accent, 'ember');
  assert.equal(fallback.gridDensity, 'comfortable');
  assert.equal(fallback.uiVolume, 0);
  assert.equal(fallback.cornerDockAutoHide, 'normal');
  assert.equal(fallback.defaultSortMode, 'featured');
});

test('clampUiVolume handles NaN, bounds, and rounding', () => {
  assert.equal(clampUiVolume(Number.NaN), 80);
  assert.equal(clampUiVolume(-5), 0);
  assert.equal(clampUiVolume(120), 100);
  assert.equal(clampUiVolume(42.6), 43);
});

test('getCornerDockTimings maps every mode accurately', () => {
  assert.deepEqual(getCornerDockTimings('fast'), {
    initialDelayMs: 1500,
    leaveDelayMs: 400,
    startHidden: false,
  });
  assert.deepEqual(getCornerDockTimings('normal'), {
    initialDelayMs: 3000,
    leaveDelayMs: 600,
    startHidden: false,
  });
  assert.deepEqual(getCornerDockTimings('relaxed'), {
    initialDelayMs: 5000,
    leaveDelayMs: 900,
    startHidden: false,
  });
  assert.deepEqual(getCornerDockTimings('hover-only'), {
    initialDelayMs: 0,
    leaveDelayMs: 350,
    startHidden: true,
  });
});

test('grid density helpers return distinct responsive columns and counts', () => {
  assert.equal(getLibraryGridColumnCount('large'), 3);
  assert.equal(getLibraryGridColumnCount('comfortable'), 4);
  assert.equal(getLibraryGridColumnCount('compact'), 5);

  assert.match(getLibraryGridClasses('large', 'console'), /lg:grid-cols-3/);
  assert.match(getLibraryGridClasses('comfortable', 'console'), /lg:grid-cols-4/);
  assert.match(getLibraryGridClasses('compact', 'console'), /lg:grid-cols-5/);
  assert.equal(getAccentPreset('emerald').id, 'emerald');
});

test('validateSaveData preserves and validates nested preferences cleanly', () => {
  const base = createDefaultSave();
  assert.equal(base.preferences.accent, 'ember');

  const parsed = validateSaveData({
    username: 'Tester',
    preferences: {
      accent: 'gold',
      gridDensity: 'large',
      uiVolume: 55,
      hoverSounds: false,
      cornerDockAutoHide: 'fast',
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.preferences.accent, 'gold');
  assert.equal(parsed.preferences.gridDensity, 'large');
  assert.equal(parsed.preferences.uiVolume, 55);
  assert.equal(parsed.preferences.hoverSounds, false);
  assert.equal(parsed.preferences.cornerDockAutoHide, 'fast');
});
