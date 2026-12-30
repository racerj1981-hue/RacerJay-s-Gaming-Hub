import { GameCategory, GameId, GameMeta } from '../types';

export type MysteryWheelFilter = GameCategory | 'Favorites' | 'Unplayed';

/**
 * Returns the exact matching count for a Mystery Wheel filter before fallback.
 */
export function getWheelFilterCount(
  catalog: GameMeta[],
  favorites: GameId[],
  filter: MysteryWheelFilter,
  playedGameIds: Iterable<GameId> = []
): number {
  if (catalog.length === 0) return 0;
  if (filter === 'All') return catalog.length;
  if (filter === 'Favorites') {
    const favSet = new Set(favorites);
    return catalog.filter((g) => favSet.has(g.id)).length;
  }
  if (filter === 'Unplayed') {
    const playedSet = new Set(playedGameIds);
    return catalog.filter((g) => !playedSet.has(g.id)).length;
  }
  return catalog.filter((g) => g.category === filter).length;
}

/**
 * Returns the pool of games eligible for a Mystery Wheel spin under the
 * requested filter. Automatically falls back to the full catalog if a filter
 * (like Favorites or Unplayed) has no matching entries.
 */
export function getEligibleWheelGames(
  catalog: GameMeta[],
  favorites: GameId[],
  filter: MysteryWheelFilter = 'All',
  playedGameIds: Iterable<GameId> = []
): GameMeta[] {
  if (catalog.length === 0) return [];

  if (filter === 'All') return catalog;
  if (filter === 'Favorites') {
    const favSet = new Set(favorites);
    const favPool = catalog.filter((g) => favSet.has(g.id));
    return favPool.length > 0 ? favPool : catalog;
  }
  if (filter === 'Unplayed') {
    const playedSet = new Set(playedGameIds);
    const unplayedPool = catalog.filter((g) => !playedSet.has(g.id));
    return unplayedPool.length > 0 ? unplayedPool : catalog;
  }

  const categoryPool = catalog.filter((g) => g.category === filter);
  return categoryPool.length > 0 ? categoryPool : catalog;
}

/**
 * Picks a random game from `eligible`, avoiding `lastPickedId` whenever 2+ games exist.
 */
export function pickMysteryWheelGame(
  eligible: GameMeta[],
  lastPickedId?: GameId | null,
  rng: () => number = Math.random
): GameMeta | null {
  if (eligible.length === 0) return null;
  const candidates =
    eligible.length > 1 && lastPickedId
      ? eligible.filter((g) => g.id !== lastPickedId)
      : eligible;
  const safePool = candidates.length > 0 ? candidates : eligible;
  const r = Math.max(0, Math.min(0.999999, rng()));
  return safePool[Math.floor(r * safePool.length)];
}

/**
 * Builds an ordered sequence of games for the animated reel strip, guaranteed to
 * land cleanly on `winner` at the final slot.
 */
export function buildSpinReelSequence(
  eligible: GameMeta[],
  winner: GameMeta,
  totalSlots = 16
): GameMeta[] {
  const count = Math.max(4, Math.floor(totalSlots));
  const pool = eligible.length > 0 ? eligible : [winner];
  const result: GameMeta[] = [];
  for (let i = 0; i < count - 1; i += 1) {
    result.push(pool[i % pool.length]);
  }
  result.push(winner);
  return result;
}
