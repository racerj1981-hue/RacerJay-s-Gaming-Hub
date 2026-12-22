import { GameMeta, HubSaveData, SkillBounty } from '../types';
import { SKILL_BOUNTIES } from './progression';

export type GameSortMode = 'featured' | 'most-played' | 'top-score' | 'alphabetical';

export interface ActiveBountySummary {
  bounty: SkillBounty;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  isReactionBounty: boolean;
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
  };
}
