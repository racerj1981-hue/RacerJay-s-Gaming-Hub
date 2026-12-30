import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import { createDefaultSave } from './storage';
import {
  buildDriverCardSummary,
  computeCatalogMastery,
  pickNextRandomGame,
} from './profileSummary';

test('computeCatalogMastery counts played titles, scores, and overall completion accurately', () => {
  const save = createDefaultSave();
  save.highScores = { 'drive-mad': 420, 'nitro-2048': 2048 };
  save.gamePlaySeconds = { 'drive-mad': 300, slope: 120 };
  save.unlockedAchievements = ['first-launch'];
  save.completedBounties = ['bounty-drive-mad'];

  const summary = computeCatalogMastery(save, GAMES_CATALOG);
  assert.equal(summary.totalGames, GAMES_CATALOG.length);
  assert.equal(summary.exploredCount, 3);
  assert.equal(summary.unplayedCount, GAMES_CATALOG.length - 3);
  assert.equal(summary.scoredCount, 2);
  assert.equal(summary.trophiesUnlocked, 1);
  assert.equal(summary.bountiesCleared, 1);
  assert.ok(summary.exploredPercent > 0 && summary.exploredPercent < 100);
  assert.ok(summary.overallMasteryPercent > 0 && summary.overallMasteryPercent < 100);
});

test('buildDriverCardSummary formats clean plain-text driver card with top scores and reflex PB', () => {
  const save = createDefaultSave();
  save.username = 'TurboAce';
  save.xp = 900;
  save.totalPlaySeconds = 1860;
  save.bestReactionMs = 214;
  save.highScores = {
    'nitro-2048': 4096,
    'drive-mad': 650,
    'nitro-drift': 1200,
    'turbo-snake': 80,
  };

  const card = buildDriverCardSummary(save, GAMES_CATALOG);
  assert.match(card, /Driver: TurboAce/);
  assert.match(card, /F1 Reflex PB: 214ms/);
  assert.match(card, /Top High Scores: 2048 Nitro \(4,096\), Nitro Drift GT \(1,200\), Drive Mad \(650\)/);
  assert.doesNotMatch(card, /Turbo Snake 360/);
});

test('pickNextRandomGame never returns the current game when alternatives exist', () => {
  const current = GAMES_CATALOG[0];
  for (let i = 0; i < 20; i++) {
    const picked = pickNextRandomGame(GAMES_CATALOG, current.id, () => i / 20);
    assert.ok(picked);
    assert.notEqual(picked.id, current.id);
  }
  assert.equal(pickNextRandomGame([], null), null);
  assert.equal(pickNextRandomGame([current], current.id)?.id, current.id);
});
