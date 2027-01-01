import { GameCategory, GameId, GameMeta, HubSaveData } from '../types';
import { SKILL_BOUNTIES } from './progression';

export type SmartPickMood = 'auto' | 'quick' | 'unplayed' | 'bounty';

export interface SmartPickItem {
  game: GameMeta;
  tag: string;
  reason: string;
  xpHint?: string;
}

function parseMinMinutes(estimatedSession: string): number {
  const match = estimatedSession.match(/(\d+)/);
  return match ? Number(match[1]) : 5;
}

function getPlayedIdSet(save: HubSaveData): Set<GameId> {
  const played = new Set<GameId>();
  for (const entry of save.recentPlays) {
    if (entry.playCount > 0) played.add(entry.gameId);
  }
  for (const [id, secs] of Object.entries(save.gamePlaySeconds ?? {})) {
    if (typeof secs === 'number' && secs > 0) played.add(id as GameId);
  }
  for (const [id, score] of Object.entries(save.highScores ?? {})) {
    if (typeof score === 'number' && score > 0) played.add(id as GameId);
  }
  return played;
}

export function getTopFavoriteCategory(
  catalog: GameMeta[],
  save: HubSaveData
): Exclude<GameCategory, 'All'> | null {
  const weights = new Map<Exclude<GameCategory, 'All'>, number>();
  const byId = new Map(catalog.map((g) => [g.id, g]));

  for (const favId of save.favorites) {
    const game = byId.get(favId);
    if (game) {
      weights.set(game.category, (weights.get(game.category) ?? 0) + 3);
    }
  }

  for (const [id, secs] of Object.entries(save.gamePlaySeconds ?? {})) {
    const game = byId.get(id as GameId);
    if (game && typeof secs === 'number' && secs > 0) {
      weights.set(game.category, (weights.get(game.category) ?? 0) + Math.min(12, Math.ceil(secs / 60)));
    }
  }

  let bestCat: Exclude<GameCategory, 'All'> | null = null;
  let bestScore = 0;
  for (const [cat, score] of weights.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }
  return bestCat;
}

/**
 * Computes up to `limit` non-duplicate personalized game picks based on active bounties,
 * favorite genres, quick session lengths, and unplayed discovery.
 */
export function buildSmartPicks(
  catalog: GameMeta[],
  save: HubSaveData,
  mood: SmartPickMood = 'auto',
  limit = 3
): SmartPickItem[] {
  if (catalog.length === 0 || limit <= 0) return [];

  const byId = new Map(catalog.map((g) => [g.id, g]));
  const playedIds = getPlayedIdSet(save);
  const completedSet = new Set(save.completedBounties);
  const picks: SmartPickItem[] = [];
  const usedIds = new Set<GameId>();

  const tryPush = (item: SmartPickItem) => {
    if (picks.length >= limit || usedIds.has(item.game.id)) return;
    usedIds.add(item.game.id);
    picks.push(item);
  };

  if (mood === 'bounty' || mood === 'auto') {
    const openBounties = SKILL_BOUNTIES.filter((b) => b.gameId && !completedSet.has(b.id));
    // Rank bounties with partial progress first, then lower-tier approachable bounties
    const scoredBounties = openBounties
      .map((bounty) => {
        const game = bounty.gameId ? byId.get(bounty.gameId) : undefined;
        if (!game) return null;
        let ratio = 0;
        if (bounty.targetScore && bounty.targetScore > 0) {
          const best = save.highScores[game.id] ?? 0;
          ratio = Math.min(0.99, best / bounty.targetScore);
        } else if (bounty.targetPlaySeconds && bounty.targetPlaySeconds > 0) {
          const secs = save.gamePlaySeconds?.[game.id] ?? 0;
          ratio = Math.min(0.99, secs / bounty.targetPlaySeconds);
        }
        return { bounty, game, ratio };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.ratio - a.ratio || a.bounty.xpReward - b.bounty.xpReward);

    const maxBountyPicks = mood === 'bounty' ? limit : 1;
    for (const entry of scoredBounties) {
      if (picks.length >= maxBountyPicks) break;
      tryPush({
        game: entry.game,
        tag: entry.ratio >= 0.3 ? 'Almost Complete' : 'Open Bounty',
        reason: entry.bounty.description,
        xpHint: `+${entry.bounty.xpReward} XP`,
      });
    }
  }

  if (mood === 'quick') {
    const quickGames = [...catalog].sort(
      (a, b) =>
        parseMinMinutes(a.estimatedSession) - parseMinMinutes(b.estimatedSession) ||
        Number(save.favorites.includes(b.id)) - Number(save.favorites.includes(a.id))
    );
    for (const game of quickGames) {
      tryPush({
        game,
        tag: 'Quick Break',
        reason: `${game.estimatedSession} · ${game.tagline}`,
        xpHint: `+${game.xpPerRun} XP/run`,
      });
    }
    return picks;
  }

  if (mood === 'unplayed') {
    const unplayed = catalog.filter((g) => !playedIds.has(g.id));
    for (const game of unplayed) {
      tryPush({
        game,
        tag: 'New Discovery',
        reason: game.tagline,
        xpHint: `+${game.xpPerRun} XP/run`,
      });
    }
    // Fall back to least-played titles if the player has tried everything!
    if (picks.length < limit) {
      const leastPlayed = [...catalog].sort(
        (a, b) => (save.gamePlaySeconds?.[a.id] ?? 0) - (save.gamePlaySeconds?.[b.id] ?? 0)
      );
      for (const game of leastPlayed) {
        tryPush({
          game,
          tag: 'Revisit Gem',
          reason: game.tagline,
          xpHint: `+${game.xpPerRun} XP/run`,
        });
      }
    }
    return picks;
  }

  // Auto mode slot 2: top genre discovery
  const topGenre = getTopFavoriteCategory(catalog, save);
  if (topGenre) {
    const genreMatch =
      catalog.find((g) => g.category === topGenre && !usedIds.has(g.id) && !playedIds.has(g.id)) ??
      catalog.find((g) => g.category === topGenre && !usedIds.has(g.id));
    if (genreMatch) {
      tryPush({
        game: genreMatch,
        tag: `Top Genre · ${topGenre}`,
        reason: playedIds.has(genreMatch.id)
          ? `Matches your favorite ${topGenre.toLowerCase()} style.`
          : `Unplayed ${topGenre.toLowerCase()} pick tailored to your garage.`,
        xpHint: `+${genreMatch.xpPerRun} XP/run`,
      });
    }
  }

  // Auto mode slot 3: quick-hit unplayed gem or daily pick
  const quickUnplayed = catalog.find(
    (g) => !usedIds.has(g.id) && !playedIds.has(g.id) && parseMinMinutes(g.estimatedSession) <= 3
  );
  if (quickUnplayed) {
    tryPush({
      game: quickUnplayed,
      tag: 'Quick Hit',
      reason: `Jump in for ${quickUnplayed.estimatedSession} · ${quickUnplayed.tagline}`,
      xpHint: `+${quickUnplayed.xpPerRun} XP/run`,
    });
  }

  // Fill remaining slots cleanly from featured catalog
  for (const game of catalog) {
    tryPush({
      game,
      tag: game.featured ? 'Featured Pick' : 'Arcade Pick',
      reason: game.tagline,
      xpHint: `+${game.xpPerRun} XP/run`,
    });
  }

  return picks;
}
