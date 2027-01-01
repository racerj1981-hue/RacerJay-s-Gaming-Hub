import { GameMeta, HubAccentId, HubSaveData, SkillBounty } from '../types';
import { SKILL_BOUNTIES } from './progression';

export type GameSortMode = 'featured' | 'most-played' | 'top-score' | 'alphabetical';

export interface ActiveBountySummary {
  bounty: SkillBounty;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  isReactionBounty: boolean;
  isPlaytimeBounty: boolean;
}

const BOUNTY_TIER_ORDER: Record<SkillBounty['tier'], number> = {
  Bronze: 0,
  Silver: 1,
  Gold: 2,
};

/**
 * Returns a new sorted array of games based on the active sort mode without mutating the input.
 */
export function sortGames(
  games: GameMeta[],
  sortMode: GameSortMode,
  save: Pick<HubSaveData, 'recentPlays' | 'highScores'>
): GameMeta[] {
  if (sortMode === 'featured') {
    return [...games];
  }

  const playCountByGame = new Map<string, number>();
  for (const entry of save.recentPlays) {
    playCountByGame.set(entry.gameId, entry.playCount);
  }

  return [...games].sort((a, b) => {
    if (sortMode === 'alphabetical') {
      return a.title.localeCompare(b.title);
    }

    if (sortMode === 'most-played') {
      const countDiff = (playCountByGame.get(b.id) ?? 0) - (playCountByGame.get(a.id) ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.title.localeCompare(b.title);
    }

    // top-score
    const scoreDiff = (save.highScores[b.id] ?? 0) - (save.highScores[a.id] ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Finds the next actionable uncompleted Skill Bounty (Bronze -> Silver -> Gold),
 * along with real progress calculated from the player's saved high scores or reflex best.
 */
export function getNextActiveBounty(save: HubSaveData): ActiveBountySummary | null {
  const completed = new Set(save.completedBounties);
  const remaining = SKILL_BOUNTIES.filter((b) => !completed.has(b.id));
  if (remaining.length === 0) return null;

  const sorted = [...remaining].sort((a, b) => {
    const tierDiff = BOUNTY_TIER_ORDER[a.tier] - BOUNTY_TIER_ORDER[b.tier];
    if (tierDiff !== 0) return tierDiff;
    return a.xpReward - b.xpReward;
  });

  const next = sorted[0];

  if (next.targetMs !== undefined) {
    const currentMs = save.bestReactionMs ?? 0;
    const progressPercent =
      save.bestReactionMs !== null
        ? Math.max(0, Math.min(99, Math.round((next.targetMs / Math.max(next.targetMs, save.bestReactionMs)) * 100)))
        : 0;
    return {
      bounty: next,
      currentValue: currentMs,
      targetValue: next.targetMs,
      progressPercent,
      isReactionBounty: true,
      isPlaytimeBounty: false,
    };
  }

  if (next.targetPlaySeconds !== undefined) {
    const currentSeconds = next.gameId ? save.gamePlaySeconds?.[next.gameId] ?? 0 : 0;
    const targetSeconds = Math.max(1, next.targetPlaySeconds);
    const progressPercent = Math.max(0, Math.min(99, Math.round((currentSeconds / targetSeconds) * 100)));
    return {
      bounty: next,
      currentValue: currentSeconds,
      targetValue: targetSeconds,
      progressPercent,
      isReactionBounty: false,
      isPlaytimeBounty: true,
    };
  }

  const currentScore = next.gameId ? save.highScores[next.gameId] ?? 0 : 0;
  const targetScore = Math.max(1, next.targetScore ?? 100);
  const progressPercent = Math.max(0, Math.min(99, Math.round((currentScore / targetScore) * 100)));

  return {
    bounty: next,
    currentValue: currentScore,
    targetValue: targetScore,
    progressPercent,
    isReactionBounty: false,
    isPlaytimeBounty: false,
  };
}

export interface RecentGameSummary {
  game: GameMeta;
  entry: HubSaveData['recentPlays'][number];
}

/**
 * Deduplicates recent play records by gameId, filters out unknown IDs,
 * and returns up to `maxItems` entries ordered strictly by most recent play first.
 */
export function getRecentlyPlayedGames(
  catalog: GameMeta[],
  recentPlays: HubSaveData['recentPlays'],
  maxItems = 4
): RecentGameSummary[] {
  if (!Array.isArray(recentPlays) || recentPlays.length === 0 || maxItems <= 0) {
    return [];
  }

  const catalogById = new Map<string, GameMeta>();
  for (const game of catalog) {
    catalogById.set(game.id, game);
  }

  const deduped = new Map<string, HubSaveData['recentPlays'][number]>();
  for (const entry of recentPlays) {
    if (!entry || !catalogById.has(entry.gameId)) continue;
    const existing = deduped.get(entry.gameId);
    if (!existing) {
      deduped.set(entry.gameId, entry);
      continue;
    }
    deduped.set(entry.gameId, {
      gameId: entry.gameId,
      lastPlayedAt: Math.max(existing.lastPlayedAt || 0, entry.lastPlayedAt || 0),
      playCount: Math.max(existing.playCount || 0, entry.playCount || 0),
      bestScore: Math.max(existing.bestScore || 0, entry.bestScore || 0),
    });
  }

  return Array.from(deduped.values())
    .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
    .slice(0, maxItems)
    .map((entry) => ({
      game: catalogById.get(entry.gameId)!,
      entry,
    }));
}

/**
 * Matches a Command Palette quick action against a normalized search query
 * across its display label, hint text, and alias keywords.
 */
export function matchesCommandQuery(
  label: string,
  hint: string,
  keywords: string[],
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (label.toLowerCase().includes(q)) return true;
  if (hint.toLowerCase().includes(q)) return true;
  return keywords.some((kw) => kw.toLowerCase().includes(q));
}

export interface TheaterSwitcherEntry {
  game: GameMeta;
  isCurrent: boolean;
  isRecent: boolean;
}

/**
 * Filters and orders games for the in-Theater Quick Switcher:
 * - Empty query: current game first, then recently played games (newest first), then catalog order.
 * - Non-empty query: matches title, category, tagline, or id, ranking prefix title matches first.
 */
export function filterAndOrderTheaterGames(
  allGames: GameMeta[],
  recentPlays: HubSaveData['recentPlays'],
  rawQuery: string,
  currentGameId: GameMeta['id']
): TheaterSwitcherEntry[] {
  const q = rawQuery.trim().toLowerCase();
  const recentOrder = new Map<string, number>();

  for (const entry of recentPlays) {
    if (!entry) continue;
    const prev = recentOrder.get(entry.gameId) ?? 0;
    if ((entry.lastPlayedAt || 0) > prev) {
      recentOrder.set(entry.gameId, entry.lastPlayedAt || 0);
    }
  }

  const matches = q
    ? allGames.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.tagline.toLowerCase().includes(q) ||
          g.id.toLowerCase().includes(q)
      )
    : [...allGames];

  const catalogIndex = new Map<string, number>();
  allGames.forEach((g, idx) => catalogIndex.set(g.id, idx));

  matches.sort((a, b) => {
    if (!q) {
      if (a.id === currentGameId) return -1;
      if (b.id === currentGameId) return 1;
      const aRecent = recentOrder.get(a.id) ?? 0;
      const bRecent = recentOrder.get(b.id) ?? 0;
      if (aRecent !== bRecent) return bRecent - aRecent;
      return (catalogIndex.get(a.id) ?? 0) - (catalogIndex.get(b.id) ?? 0);
    }

    const aPrefix = a.title.toLowerCase().startsWith(q) ? 1 : 0;
    const bPrefix = b.title.toLowerCase().startsWith(q) ? 1 : 0;
    if (aPrefix !== bPrefix) return bPrefix - aPrefix;

    const aRecent = recentOrder.get(a.id) ?? 0;
    const bRecent = recentOrder.get(b.id) ?? 0;
    if (aRecent !== bRecent) return bRecent - aRecent;

    return (catalogIndex.get(a.id) ?? 0) - (catalogIndex.get(b.id) ?? 0);
  });

  return matches.map((game) => ({
    game,
    isCurrent: game.id === currentGameId,
    isRecent: game.id !== currentGameId && (recentOrder.get(game.id) ?? 0) > 0,
  }));
}

export type LibraryPlayStatusFilter = 'all' | 'played' | 'unplayed';

/**
 * Determines whether a game has recorded player activity (high score, playtime, recent run, or level progress).
 */
export function hasPlayedGame(
  gameId: GameMeta['id'],
  save: Pick<HubSaveData, 'highScores' | 'gamePlaySeconds' | 'recentPlays' | 'gameLevels'>
): boolean {
  if ((save.highScores[gameId] ?? 0) > 0) return true;
  if ((save.gamePlaySeconds?.[gameId] ?? 0) > 0) return true;
  if (save.recentPlays.some((r) => r.gameId === gameId && (r.playCount > 0 || r.lastPlayedAt > 0))) {
    return true;
  }
  const lvl = save.gameLevels?.[gameId];
  if (lvl && (lvl.highestLevel > 1 || (lvl.completedLevels?.length ?? 0) > 0)) {
    return true;
  }
  return false;
}

/**
 * Filters a list of games by play status ('all' | 'played' | 'unplayed') without mutating input.
 */
export function filterGamesByPlayStatus(
  games: GameMeta[],
  status: LibraryPlayStatusFilter,
  save: Pick<HubSaveData, 'highScores' | 'gamePlaySeconds' | 'recentPlays' | 'gameLevels'>
): GameMeta[] {
  if (status === 'all') return [...games];
  const wantPlayed = status === 'played';
  return games.filter((g) => hasPlayedGame(g.id, save) === wantPlayed);
}

/**
 * Counts total, played, and unplayed games for the current game list.
 */
export function getPlayStatusCounts(
  games: GameMeta[],
  save: Pick<HubSaveData, 'highScores' | 'gamePlaySeconds' | 'recentPlays' | 'gameLevels'>
): { all: number; played: number; unplayed: number } {
  let played = 0;
  for (const g of games) {
    if (hasPlayedGame(g.id, save)) {
      played += 1;
    }
  }
  return {
    all: games.length,
    played,
    unplayed: Math.max(0, games.length - played),
  };
}

/**
 * Formats a past timestamp as a concise human-readable recency label (e.g. "Just now", "5m ago", "2h ago").
 */
export function formatRelativePlayedTime(lastPlayedAt: number, now: number = Date.now()): string {
  if (!Number.isFinite(lastPlayedAt) || lastPlayedAt <= 0) return '';
  const diffSec = Math.max(0, Math.floor((now - lastPlayedAt) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

/**
 * Ranks catalog games for search across title, category, tagline, controls, and id.
 * Title prefix matches rank first, then title substring, then metadata matches, breaking ties by recent plays.
 */
export function searchCatalogGames(
  catalog: GameMeta[],
  rawQuery: string,
  recentPlays: HubSaveData['recentPlays'] = []
): GameMeta[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [...catalog];

  const recentTimestamp = new Map<string, number>();
  for (const entry of recentPlays) {
    if (!entry) continue;
    const prev = recentTimestamp.get(entry.gameId) ?? 0;
    if ((entry.lastPlayedAt || 0) > prev) {
      recentTimestamp.set(entry.gameId, entry.lastPlayedAt || 0);
    }
  }

  const scored: Array<{ game: GameMeta; rank: number; recent: number; index: number }> = [];
  catalog.forEach((game, index) => {
    const title = game.title.toLowerCase();
    const category = game.category.toLowerCase();
    const tagline = game.tagline.toLowerCase();
    const controls = game.controls.toLowerCase();
    const id = game.id.toLowerCase();

    let rank = 0;
    if (title.startsWith(q)) {
      rank = 4;
    } else if (title.includes(q)) {
      rank = 3;
    } else if (category.includes(q) || id.includes(q)) {
      rank = 2;
    } else if (tagline.includes(q) || controls.includes(q)) {
      rank = 1;
    }

    if (rank > 0) {
      scored.push({
        game,
        rank,
        recent: recentTimestamp.get(game.id) ?? 0,
        index,
      });
    }
  });

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return b.rank - a.rank;
    if (a.recent !== b.recent) return b.recent - a.recent;
    return a.index - b.index;
  });

  return scored.map((entry) => entry.game);
}

export const HUB_ACCENT_ORDER: HubAccentId[] = ['ember', 'gold', 'cobalt', 'emerald', 'crimson'];

export const ALL_HUB_ACCENT_ORDER: HubAccentId[] = [
  'ember',
  'gold',
  'cobalt',
  'emerald',
  'crimson',
  'neon-violet',
  'arctic-cyan',
  'toxic-lime',
  'obsidian-rose',
];

export const HUB_ACCENT_LABELS: Record<HubAccentId, string> = {
  ember: 'Ember',
  gold: 'Gold',
  cobalt: 'Cobalt',
  emerald: 'Emerald',
  crimson: 'Crimson',
  'neon-violet': 'Cyber Violet',
  'arctic-cyan': 'Arctic Ice',
  'toxic-lime': 'Hyper Lime',
  'obsidian-rose': 'Midnight Sakura',
};

/**
 * Cycles cleanly to the next hub accent preset (defaults to base 5 presets for backwards compatibility,
 * or accepts an explicit unlocked pool).
 */
export function getNextAccentId(
  current: HubAccentId,
  pool: readonly HubAccentId[] = HUB_ACCENT_ORDER
): HubAccentId {
  const safePool = pool.length > 0 ? pool : HUB_ACCENT_ORDER;
  const idx = safePool.indexOf(current);
  if (idx < 0) return safePool[0];
  return safePool[(idx + 1) % safePool.length];
}

/**
 * Recommends up to `count` next games to jump into from Game Theater Pit-Stop:
 * prioritizes same-category titles first, then featured titles, then remaining catalog entries,
 * always excluding the currently active game.
 */
export function getSimilarGames(
  currentGame: GameMeta,
  catalog: GameMeta[],
  count = 3
): GameMeta[] {
  if (!Array.isArray(catalog) || count <= 0) return [];
  const others = catalog.filter((g) => g.id !== currentGame.id);
  const sameCategory = others.filter((g) => g.category === currentGame.category);
  const featuredRest = others.filter((g) => g.category !== currentGame.category && g.featured);
  const remaining = others.filter((g) => g.category !== currentGame.category && !g.featured);
  return [...sameCategory, ...featuredRest, ...remaining].slice(0, count);
}




