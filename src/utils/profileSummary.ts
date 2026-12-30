import { ACHIEVEMENTS } from '../data/catalog';
import { GameId, GameMeta, HubSaveData } from '../types';
import { formatPlaytimeClear } from './activityStats';
import { hasPlayedGame } from './hubCatalog';
import { SKILL_BOUNTIES } from './progression';
import { getRankTier } from './rankCelebration';
import { computeLevelFromXp } from './storage';

export interface CatalogMasterySummary {
  totalGames: number;
  exploredCount: number;
  unplayedCount: number;
  exploredPercent: number;
  scoredCount: number;
  favoriteCount: number;
  bountiesCleared: number;
  totalBounties: number;
  trophiesUnlocked: number;
  totalTrophies: number;
  overallMasteryPercent: number;
}

/**
 * Computes real hub exploration and mastery progress purely from saved player stats.
 */
export function computeCatalogMastery(
  save: HubSaveData,
  catalog: readonly GameMeta[]
): CatalogMasterySummary {
  const totalGames = catalog.length;
  let exploredCount = 0;
  let scoredCount = 0;

  for (const game of catalog) {
    if (hasPlayedGame(game.id, save)) {
      exploredCount += 1;
    }
    if ((save.highScores[game.id] ?? 0) > 0) {
      scoredCount += 1;
    }
  }

  const unplayedCount = Math.max(0, totalGames - exploredCount);
  const exploredPercent =
    totalGames > 0 ? Math.min(100, Math.round((exploredCount / totalGames) * 100)) : 0;

  const totalBounties = SKILL_BOUNTIES.length;
  const totalTrophies = ACHIEVEMENTS.length;
  const bountiesCleared = save.completedBounties.length;
  const trophiesUnlocked = save.unlockedAchievements.length;

  const totalUnits = totalGames + totalBounties + totalTrophies;
  const completedUnits = exploredCount + bountiesCleared + trophiesUnlocked;
  const overallMasteryPercent =
    totalUnits > 0 ? Math.min(100, Math.round((completedUnits / totalUnits) * 100)) : 0;

  return {
    totalGames,
    exploredCount,
    unplayedCount,
    exploredPercent,
    scoredCount,
    favoriteCount: save.favorites.length,
    bountiesCleared,
    totalBounties,
    trophiesUnlocked,
    totalTrophies,
    overallMasteryPercent,
  };
}

/**
 * Formats a clean, shareable plain-text Driver License summary of the player's hub stats.
 */
export function buildDriverCardSummary(
  save: HubSaveData,
  catalog: readonly GameMeta[]
): string {
  const levelInfo = computeLevelFromXp(save.xp);
  const rankTier = getRankTier(levelInfo.level);
  const mastery = computeCatalogMastery(save, catalog);
  const playtime = save.totalPlaySeconds > 0 ? formatPlaytimeClear(save.totalPlaySeconds) : '0 min';

  const topScores = catalog
    .map((g) => ({ title: g.title, score: save.highScores[g.id] ?? 0 }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const lines = [
    `RacerJay's Gaming Hub — Driver Card`,
    `Driver: ${save.username} · ${rankTier.title} (LVL ${levelInfo.level} · ${save.xp.toLocaleString()} XP)`,
    `Playtime: ${playtime} · Games Explored: ${mastery.exploredCount}/${mastery.totalGames} (${mastery.exploredPercent}%)`,
    `Trophies: ${mastery.trophiesUnlocked}/${mastery.totalTrophies} · Bounties: ${mastery.bountiesCleared}/${mastery.totalBounties}`,
  ];

  if (save.bestReactionMs !== null) {
    lines.push(`F1 Reflex PB: ${save.bestReactionMs}ms`);
  }

  if (topScores.length > 0) {
    lines.push(
      `Top High Scores: ${topScores.map((s) => `${s.title} (${s.score.toLocaleString()})`).join(', ')}`
    );
  }

  return lines.join('\n');
}

/**
 * Picks a random game from the catalog while avoiding immediate repetition of the current game.
 */
export function pickNextRandomGame(
  catalog: readonly GameMeta[],
  currentGameId: GameId | null,
  rng: () => number = Math.random
): GameMeta | null {
  if (catalog.length === 0) return null;
  if (catalog.length === 1) return catalog[0];

  const pool = currentGameId ? catalog.filter((g) => g.id !== currentGameId) : catalog;
  const source = pool.length > 0 ? pool : catalog;
  const idx = Math.min(source.length - 1, Math.max(0, Math.floor(rng() * source.length)));
  return source[idx];
}
