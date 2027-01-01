import { ACHIEVEMENTS, CLOAK_PRESETS, DEFAULT_HUB_SAVE_VERSION, GAMES_CATALOG } from '../data/catalog';
import {
  GameCategory,
  GameId,
  GameLevelProgress,
  GameMeta,
  HubSaveData,
  HubTheme,
  Saved2048State,
} from '../types';
import { evaluateNewBounties } from './progression';
import { createDefaultPreferences, validatePreferences } from './preferences';
import {
  claimDailyLoginStreak,
  createDefaultDailyStreak,
  getLocalDateKey,
  mergeDailyStreaks,
  validateDailyStreak,
} from './dailyStreak';
import {
  getLocalActivityDateKey,
  mergeDailyActivity,
  recordDailyHighScore,
  recordDailyPlayTime,
  validateDailyActivity,
} from './activityStats';
import {
  claimDailyQuestReward,
  claimDailySweepChest,
  createDefaultDailyQuests,
  mergeDailyQuests,
  recordQuestGameActivity,
  recordQuestPlayTime,
  validateDailyQuests,
} from './dailyQuests';
import { saveHubToIndexedDb } from './saveCode';
import { broadcastSaveUpdate } from './localAutoSave';
import { mergeCollections, validateCollections } from './collections';

export const STORAGE_KEY = 'racerjay_gaming_hub_save_v1';
export const MAX_RECENT_PLAYS = 24;
export const MAX_PINNED_GAMES = 8;
export const MAX_PLAY_QUEUE = 16;

export function createDefaultSave(): HubSaveData {
  return {
    version: DEFAULT_HUB_SAVE_VERSION,
    username: 'RacerJay',
    xp: 0,
    theme: 'amber',
    soundEnabled: true,
    cloakPresetId: 'none',
    panicKey: '`',
    favorites: ['drive-mad', 'nitro-drift', 'joker-deck'],
    recentPlays: [],
    highScores: {},
    gameLevels: {},
    gamePlaySeconds: {},
    totalPlaySeconds: 0,
    totalGamesPlayed: 0,
    unlockedAchievements: [],
    completedBounties: [],
    notesText: 'Physics Formulas:\nF = m * a\nv = d / t\nKE = 1/2 m v^2\n',
    bestReactionMs: null,
    bestCps: null,
    bestAimScore: null,
    bestWpm: null,
    collections: [],
    gameNotes: {},
    pinnedGames: [],
    playQueue: [],
    gameGoals: {},
    saved2048: null,
    ovoSaveSnapshot: null,
    dailyStreak: createDefaultDailyStreak(),
    dailyActivity: [],
    dailyQuests: createDefaultDailyQuests(),
    lastSavedAt: null,
    quietLeveling: false,
    preferences: createDefaultPreferences(),
  };
}

/**
 * Returns the XP required to advance from `level` to `level + 1`.
 * Progressive quadratic curve makes higher ranks genuinely rewarding to earn:
 * Lvl 1->2: 250 XP, Lvl 2->3: 425 XP, Lvl 3->4: 650 XP, Lvl 4->5: 925 XP, Lvl 5->6: 1,250 XP...
 */
export function getXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  const step = safeLevel - 1;
  return 250 + step * 150 + step * step * 25;
}

/**
 * Computes player level from total XP using the progressive quadratic curve.
 */
export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let remaining = safeXp;
  let required = getXpRequiredForLevel(level);

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = getXpRequiredForLevel(level);
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: required,
    progressPercent: Math.min(100, Math.round((remaining / required) * 100)),
  };
}

/**
 * Claims today's consecutive daily login streak bonus XP and detects level-ups.
 */
export function claimDailyLoginBonus(
  save: HubSaveData,
  todayKey: string = getLocalDateKey()
): {
  updated: HubSaveData;
  claimed: boolean;
  xpGained: number;
  newStreakCount: number;
  leveledUp: boolean;
  prevLevel: number;
  newLevel: number;
} {
  const prevInfo = computeLevelFromXp(save.xp);
  const res = claimDailyLoginStreak(save.dailyStreak, todayKey);
  if (!res.claimed) {
    return {
      updated: save,
      claimed: false,
      xpGained: 0,
      newStreakCount: res.newStreakCount,
      leveledUp: false,
      prevLevel: prevInfo.level,
      newLevel: prevInfo.level,
    };
  }

  const totalXpGained = res.xpGained;
  const nextXp = save.xp + totalXpGained;
  const nextInfo = computeLevelFromXp(nextXp);

  return {
    updated: {
      ...save,
      xp: nextXp,
      dailyStreak: res.updatedStreak,
    },
    claimed: true,
    xpGained: totalXpGained,
    newStreakCount: res.newStreakCount,
    leveledUp: nextInfo.level > prevInfo.level,
    prevLevel: prevInfo.level,
    newLevel: nextInfo.level,
  };
}

/**
 * Claims a completed Daily Quest reward, granting bonus XP and detecting rank-ups.
 */
export function claimHubDailyQuest(
  save: HubSaveData,
  questId: string,
  todayKey: string = getLocalDateKey()
): {
  updated: HubSaveData;
  claimed: boolean;
  xpGained: number;
  questTitle: string;
  leveledUp: boolean;
  prevLevel: number;
  newLevel: number;
} {
  const prevInfo = computeLevelFromXp(save.xp);
  const res = claimDailyQuestReward(save.dailyQuests, questId, todayKey);
  if (!res.claimed) {
    return {
      updated: save,
      claimed: false,
      xpGained: 0,
      questTitle: res.questTitle,
      leveledUp: false,
      prevLevel: prevInfo.level,
      newLevel: prevInfo.level,
    };
  }

  const totalXpGained = res.xpReward;
  const nextXp = save.xp + totalXpGained;
  const nextInfo = computeLevelFromXp(nextXp);

  return {
    updated: {
      ...save,
      xp: nextXp,
      dailyQuests: res.updated,
    },
    claimed: true,
    xpGained: totalXpGained,
    questTitle: res.questTitle,
    leveledUp: nextInfo.level > prevInfo.level,
    prevLevel: prevInfo.level,
    newLevel: nextInfo.level,
  };
}

/**
 * Claims the All-3 Daily Sweep Chest once all three daily quests are claimed.
 */
export function claimHubDailySweep(
  save: HubSaveData,
  todayKey: string = getLocalDateKey()
): {
  updated: HubSaveData;
  claimed: boolean;
  xpGained: number;
  leveledUp: boolean;
  prevLevel: number;
  newLevel: number;
} {
  const prevInfo = computeLevelFromXp(save.xp);
  const res = claimDailySweepChest(save.dailyQuests, todayKey);
  if (!res.claimed) {
    return {
      updated: save,
      claimed: false,
      xpGained: 0,
      leveledUp: false,
      prevLevel: prevInfo.level,
      newLevel: prevInfo.level,
    };
  }

  const totalXpGained = res.xpReward;
  const nextXp = save.xp + totalXpGained;
  const nextInfo = computeLevelFromXp(nextXp);

  return {
    updated: {
      ...save,
      xp: nextXp,
      dailyQuests: res.updated,
    },
    claimed: true,
    xpGained: totalXpGained,
    leveledUp: nextInfo.level > prevInfo.level,
    prevLevel: prevInfo.level,
    newLevel: nextInfo.level,
  };
}

/**
 * Awards live XP earned during active gameplay and detects level-ups reliably.
 */
export function awardLiveXp(
  save: HubSaveData,
  xpDelta: number
): {
  updated: HubSaveData;
  leveledUp: boolean;
  prevLevel: number;
  newLevel: number;
} {
  const safeDelta = Math.max(0, Math.round(xpDelta));
  const prevInfo = computeLevelFromXp(save.xp);
  const nextXp = save.xp + safeDelta;
  const nextInfo = computeLevelFromXp(nextXp);

  return {
    updated: {
      ...save,
      xp: nextXp,
    },
    leveledUp: nextInfo.level > prevInfo.level,
    prevLevel: prevInfo.level,
    newLevel: nextInfo.level,
  };
}

/**
 * Records active gameplay seconds into today's activity bucket, lifetime total,
 * and per-game playtime map.
 */
export function recordPlayTime(
  save: HubSaveData,
  deltaSeconds: number,
  gameId?: GameId,
  todayKey: string = getLocalActivityDateKey()
): HubSaveData {
  const safeDelta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.round(deltaSeconds)) : 0;
  if (safeDelta <= 0) return save;
  const nextGamePlaySeconds = { ...(save.gamePlaySeconds ?? {}) };
  if (gameId) {
    const prevGameSecs = nextGamePlaySeconds[gameId] ?? 0;
    nextGamePlaySeconds[gameId] = Math.min(100_000_000, prevGameSecs + safeDelta);
  }
  const baseTotal = Math.max(
    save.totalPlaySeconds ?? 0,
    Object.values(save.gamePlaySeconds ?? {}).reduce((sum, s) => sum + (s ?? 0), 0)
  );
  return {
    ...save,
    gamePlaySeconds: nextGamePlaySeconds,
    totalPlaySeconds: Math.min(100_000_000, baseTotal + safeDelta),
    dailyActivity: recordDailyPlayTime(save.dailyActivity, safeDelta, todayKey),
    dailyQuests: recordQuestPlayTime(save.dailyQuests, safeDelta, gameId, todayKey),
  };
}

/**
 * Immediately saves any new personal best high score mid-run and records today's
 * daily peak score with game attribution so progress is never lost on refresh.
 */
export function recordLiveHighScore(
  save: HubSaveData,
  gameId: GameId,
  liveScore: number,
  todayKey: string = getLocalActivityDateKey()
): HubSaveData {
  const roundedScore = Number.isFinite(liveScore) ? Math.max(0, Math.round(liveScore)) : 0;
  if (roundedScore <= 0) return save;

  const prevBest = save.highScores[gameId] ?? 0;
  const beatPersonalBest = roundedScore > prevBest;
  const nextDaily = recordDailyHighScore(save.dailyActivity, roundedScore, false, todayKey, gameId);
  const dailyChanged =
    nextDaily.length !== save.dailyActivity.length ||
    nextDaily.some(
      (entry, i) =>
        entry.date !== save.dailyActivity[i]?.date ||
        entry.highScore !== save.dailyActivity[i]?.highScore ||
        entry.topGameId !== save.dailyActivity[i]?.topGameId
    );

  const nextDailyQuests = recordQuestGameActivity(
    save.dailyQuests,
    gameId,
    roundedScore,
    false,
    todayKey
  );
  const questsChanged = nextDailyQuests !== save.dailyQuests;

  if (!beatPersonalBest && !dailyChanged && !questsChanged) {
    return save;
  }

  const hasRecentEntry = save.recentPlays.some((entry) => entry.gameId === gameId);
  const nextRecent = beatPersonalBest
    ? hasRecentEntry
      ? save.recentPlays.map((entry) =>
          entry.gameId === gameId
            ? { ...entry, bestScore: Math.max(entry.bestScore, roundedScore) }
            : entry
        )
      : [
          {
            gameId,
            lastPlayedAt: Date.now(),
            playCount: 0,
            bestScore: roundedScore,
          },
          ...save.recentPlays,
        ].slice(0, MAX_RECENT_PLAYS)
    : save.recentPlays;

  return {
    ...save,
    highScores: beatPersonalBest
      ? {
          ...save.highScores,
          [gameId]: roundedScore,
        }
      : save.highScores,
    recentPlays: nextRecent,
    dailyActivity: nextDaily,
    dailyQuests: nextDailyQuests,
  };
}

/**
 * Marks a game as recently played so even unscored / embedded WebGL games
 * appear immediately in Continue Playing without prematurely inflating run counts.
 */
export function touchRecentPlay(
  save: HubSaveData,
  gameId: GameId,
  now = Date.now(),
  incrementPlayCount = false
): HubSaveData {
  const existing = save.recentPlays.find((r) => r.gameId === gameId);
  const filtered = save.recentPlays.filter((r) => r.gameId !== gameId);
  const bestScore = Math.max(save.highScores[gameId] ?? 0, existing?.bestScore ?? 0);
  const nextCount = existing
    ? existing.playCount + (incrementPlayCount ? 1 : 0)
    : incrementPlayCount
    ? 1
    : 0;

  const todayKey = getLocalDateKey(new Date(now));

  return {
    ...save,
    recentPlays: [
      {
        gameId,
        lastPlayedAt: now,
        playCount: nextCount,
        bestScore,
      },
      ...filtered,
    ].slice(0, MAX_RECENT_PLAYS),
    dailyQuests: recordQuestGameActivity(save.dailyQuests, gameId, 0, false, todayKey),
  };
}

/**
 * Computes performance bonus XP from a run's score (capped for balanced progression).
 */
export function computeScoreBonusXp(score: number): number {
  const safeScore = Math.max(0, Math.floor(score));
  return Math.min(60, Math.floor(safeScore / 150) * 5);
}

/**
 * Monotonically saves per-game level / stage / wave / blind progression so players
 * never lose unlocked stages or checkpoints across reloads or devices.
 */
export function recordGameLevelProgress(
  save: HubSaveData,
  gameId: GameId,
  patch: Partial<GameLevelProgress> & { completedLevel?: number }
): HubSaveData {
  const prev = save.gameLevels[gameId];
  const prevUnlocked = prev?.unlockedLevel ?? 1;
  const prevHighest = prev?.highestLevel ?? 1;
  const prevCurrent = prev?.currentLevel ?? 1;
  const prevCompleted = prev?.completedLevels ?? [];

  const nextCompletedSet = new Set<number>(prevCompleted);
  if (Array.isArray(patch.completedLevels)) {
    for (const lvl of patch.completedLevels) {
      if (Number.isFinite(lvl) && lvl >= 1) {
        nextCompletedSet.add(Math.floor(lvl));
      }
    }
  }
  if (typeof patch.completedLevel === 'number' && Number.isFinite(patch.completedLevel) && patch.completedLevel >= 1) {
    nextCompletedSet.add(Math.floor(patch.completedLevel));
  }

  const nextCompleted = Array.from(nextCompletedSet)
    .sort((a, b) => a - b)
    .slice(0, 60);

  const unlockedLevel = Math.max(
    prevUnlocked,
    typeof patch.unlockedLevel === 'number' && Number.isFinite(patch.unlockedLevel)
      ? Math.max(1, Math.floor(patch.unlockedLevel))
      : 1
  );

  const highestLevel = Math.max(
    prevHighest,
    unlockedLevel,
    typeof patch.highestLevel === 'number' && Number.isFinite(patch.highestLevel)
      ? Math.max(1, Math.floor(patch.highestLevel))
      : 1
  );

  const currentLevel =
    typeof patch.currentLevel === 'number' && Number.isFinite(patch.currentLevel)
      ? Math.max(1, Math.floor(patch.currentLevel))
      : prevCurrent;

  const label = patch.label ?? prev?.label;

  const nextEntry: GameLevelProgress = {
    unlockedLevel,
    currentLevel,
    highestLevel,
    ...(nextCompleted.length > 0 ? { completedLevels: nextCompleted } : {}),
    ...(label ? { label } : {}),
  };

  // Avoid unnecessary reference churn when nothing actually changed
  if (
    prev &&
    prev.unlockedLevel === nextEntry.unlockedLevel &&
    prev.currentLevel === nextEntry.currentLevel &&
    prev.highestLevel === nextEntry.highestLevel &&
    prev.label === nextEntry.label &&
    (prev.completedLevels?.length ?? 0) === (nextEntry.completedLevels?.length ?? 0) &&
    (prev.completedLevels ?? []).every((v, idx) => v === nextEntry.completedLevels?.[idx])
  ) {
    return save;
  }

  return {
    ...save,
    gameLevels: {
      ...save.gameLevels,
      [gameId]: nextEntry,
    },
  };
}

export function formatGameLevelBadge(
  gameId: GameId,
  progress?: GameLevelProgress | null
): string | null {
  if (!progress) return null;
  if (gameId === 'drive-mad') {
    const cleared = progress.completedLevels?.length ?? 0;
    if (cleared >= 10) return 'All 10 Stages';
    if (progress.unlockedLevel > 1 || cleared > 0) {
      return `Stage ${Math.min(10, progress.unlockedLevel)}/10`;
    }
    return null;
  }
  if (gameId === 'apex-breaker') {
    return progress.unlockedLevel > 1 ? `Stage ${progress.unlockedLevel}` : null;
  }
  if (gameId === 'meteor-defense') {
    return progress.highestLevel > 1 ? `Wave ${progress.highestLevel}` : null;
  }
  if (gameId === 'joker-deck') {
    return progress.highestLevel > 1 ? `Blind ${progress.highestLevel}` : null;
  }
  if (gameId === 'ovo') {
    return progress.highestLevel > 1 ? `Level ${progress.highestLevel}` : null;
  }
  if (gameId === 'portal-2') {
    const cleared = progress.completedLevels?.length ?? 0;
    if (cleared >= 8) return 'All 8 Chambers';
    if (progress.unlockedLevel > 1 || cleared > 0) {
      return `Chamber ${Math.min(8, progress.unlockedLevel)}/8`;
    }
    return null;
  }
  if (gameId === 'portal-2-source') {
    const cleared = progress.completedLevels?.length ?? 0;
    if (cleared >= 6) return 'All 6 Chambers';
    if (progress.unlockedLevel > 1 || cleared > 0) {
      return `Chamber ${Math.min(6, progress.unlockedLevel)}/6`;
    }
    return null;
  }
  if (gameId === 'scritchy-scratchy') {
    return progress.highestLevel > 1 ? `Loan ${progress.highestLevel}` : null;
  }
  if (gameId === 'apex-survivor') {
    return progress.highestLevel > 1 ? `Wave ${progress.highestLevel}` : null;
  }
  if (gameId === 'stack-rush') {
    return progress.highestLevel > 1 ? `Level ${progress.highestLevel}` : null;
  }
  if (gameId === 'bastion-td') {
    return progress.highestLevel > 1 ? `Wave ${progress.highestLevel}/15` : null;
  }
  if (gameId === 'block-blast') {
    return progress.unlockedLevel > 1 ? `Level ${progress.unlockedLevel}` : null;
  }
  const label = progress.label || 'Level';
  return progress.highestLevel > 1 ? `${label} ${progress.highestLevel}` : null;
}

/**
 * Non-destructively merges two HubSaveData objects (e.g., local Chromebook save + Firebase Cloud Save)
 * by preserving the highest XP, best scores, highest unlocked levels, and union of badges.
 */
export function mergeHubSaves(primary: HubSaveData, secondary: HubSaveData): HubSaveData {
  const highScores: Partial<Record<GameId, number>> = {};
  for (const [gameId, score] of Object.entries(primary.highScores) as [GameId, number][]) {
    if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
      highScores[gameId] = Math.round(score);
    }
  }
  for (const [gameId, score] of Object.entries(secondary.highScores) as [GameId, number][]) {
    if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
      highScores[gameId] = Math.max(highScores[gameId] ?? 0, Math.round(score));
    }
  }

  const gameLevels: Partial<Record<GameId, GameLevelProgress>> = { ...primary.gameLevels };
  for (const [gameId, secProg] of Object.entries(secondary.gameLevels) as [GameId, GameLevelProgress][]) {
    if (!secProg) continue;
    const priProg = gameLevels[gameId];
    if (!priProg) {
      gameLevels[gameId] = { ...secProg };
      continue;
    }
    const mergedCompleted = Array.from(
      new Set([...(priProg.completedLevels ?? []), ...(secProg.completedLevels ?? [])])
    )
      .sort((a, b) => a - b)
      .slice(0, 60);
    gameLevels[gameId] = {
      unlockedLevel: Math.max(priProg.unlockedLevel, secProg.unlockedLevel),
      highestLevel: Math.max(priProg.highestLevel, secProg.highestLevel),
      currentLevel: Math.max(priProg.currentLevel, secProg.currentLevel),
      ...(mergedCompleted.length > 0 ? { completedLevels: mergedCompleted } : {}),
      ...(priProg.label || secProg.label ? { label: priProg.label ?? secProg.label } : {}),
    };
  }

  const recentMap = new Map<GameId, HubSaveData['recentPlays'][number]>();
  for (const entry of [...primary.recentPlays, ...secondary.recentPlays]) {
    const existing = recentMap.get(entry.gameId);
    const reconciledBest = Math.max(
      existing?.bestScore ?? 0,
      entry.bestScore,
      highScores[entry.gameId] ?? 0
    );
    if (reconciledBest > 0) {
      highScores[entry.gameId] = reconciledBest;
    }
    if (!existing) {
      recentMap.set(entry.gameId, { ...entry, bestScore: reconciledBest });
    } else {
      recentMap.set(entry.gameId, {
        gameId: entry.gameId,
        lastPlayedAt: Math.max(existing.lastPlayedAt, entry.lastPlayedAt),
        playCount: Math.max(existing.playCount, entry.playCount),
        bestScore: reconciledBest,
      });
    }
  }
  const recentPlays = Array.from(recentMap.values())
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, MAX_RECENT_PLAYS);

  const favorites = Array.from(new Set([...primary.favorites, ...secondary.favorites])).slice(0, 12);
  const unlockedAchievements = Array.from(
    new Set([...primary.unlockedAchievements, ...secondary.unlockedAchievements])
  ).slice(0, 40);
  const completedBounties = Array.from(
    new Set([...primary.completedBounties, ...secondary.completedBounties])
  ).slice(0, 40);

  const bestReactionMs =
    primary.bestReactionMs !== null && secondary.bestReactionMs !== null
      ? Math.min(primary.bestReactionMs, secondary.bestReactionMs)
      : primary.bestReactionMs ?? secondary.bestReactionMs;

  const saved2048 =
    primary.saved2048 && secondary.saved2048
      ? primary.saved2048.score >= secondary.saved2048.score
        ? primary.saved2048
        : secondary.saved2048
      : primary.saved2048 ?? secondary.saved2048 ?? null;

  const ovoSaveSnapshot =
    primary.ovoSaveSnapshot || secondary.ovoSaveSnapshot
      ? {
          ...(secondary.ovoSaveSnapshot ?? {}),
          ...(primary.ovoSaveSnapshot ?? {}),
        }
      : null;

  const useSecondaryUsername = primary.username === 'RacerJay' && secondary.username !== 'RacerJay';

  const gamePlaySeconds: Partial<Record<GameId, number>> = { ...(primary.gamePlaySeconds ?? {}) };
  for (const [gameId, sec] of Object.entries(secondary.gamePlaySeconds ?? {}) as [GameId, number][]) {
    if (typeof sec === 'number' && Number.isFinite(sec) && sec > 0) {
      gamePlaySeconds[gameId] = Math.max(gamePlaySeconds[gameId] ?? 0, Math.round(sec));
    }
  }

  const mergedDailyActivity = mergeDailyActivity(primary.dailyActivity, secondary.dailyActivity);
  const sumPerGameSeconds = Object.values(gamePlaySeconds).reduce((sum, s) => sum + (s ?? 0), 0);
  const sumDailySeconds = mergedDailyActivity.reduce((sum, d) => sum + d.playSeconds, 0);
  const totalPlaySeconds = Math.max(
    primary.totalPlaySeconds ?? 0,
    secondary.totalPlaySeconds ?? 0,
    sumPerGameSeconds,
    sumDailySeconds
  );

  const lastSavedAt =
    primary.lastSavedAt !== null && secondary.lastSavedAt !== null
      ? Math.max(primary.lastSavedAt, secondary.lastSavedAt)
      : primary.lastSavedAt ?? secondary.lastSavedAt ?? null;

  const bestCps =
    typeof primary.bestCps === 'number' && typeof secondary.bestCps === 'number'
      ? Math.max(primary.bestCps, secondary.bestCps)
      : primary.bestCps ?? secondary.bestCps ?? null;

  const bestAimScore =
    typeof primary.bestAimScore === 'number' && typeof secondary.bestAimScore === 'number'
      ? Math.max(primary.bestAimScore, secondary.bestAimScore)
      : primary.bestAimScore ?? secondary.bestAimScore ?? null;

  const bestWpm =
    typeof primary.bestWpm === 'number' && typeof secondary.bestWpm === 'number'
      ? Math.max(primary.bestWpm, secondary.bestWpm)
      : primary.bestWpm ?? secondary.bestWpm ?? null;

  const gameNotes: Partial<Record<GameId, string>> = { ...(secondary.gameNotes ?? {}) };
  for (const [gid, note] of Object.entries(primary.gameNotes ?? {}) as [GameId, string][]) {
    if (typeof note === 'string') {
      const prev = gameNotes[gid] ?? '';
      gameNotes[gid] = note.length >= prev.length ? note : prev;
    }
  }

  const pinnedGames = Array.from(
    new Set([...(primary.pinnedGames ?? []), ...(secondary.pinnedGames ?? [])])
  ).slice(0, MAX_PINNED_GAMES);

  const playQueue = Array.from(
    new Set([...(primary.playQueue ?? []), ...(secondary.playQueue ?? [])])
  ).slice(0, MAX_PLAY_QUEUE);

  const gameGoals: Partial<Record<GameId, number>> = { ...(secondary.gameGoals ?? {}) };
  for (const [gid, goal] of Object.entries(primary.gameGoals ?? {}) as [GameId, number][]) {
    if (typeof goal === 'number' && Number.isFinite(goal) && goal > 0) {
      gameGoals[gid] = Math.round(goal);
    }
  }

  return {
    ...primary,
    username: useSecondaryUsername ? secondary.username : primary.username,
    xp: Math.max(primary.xp, secondary.xp),
    totalGamesPlayed: Math.max(primary.totalGamesPlayed, secondary.totalGamesPlayed),
    favorites,
    recentPlays,
    highScores,
    gameLevels,
    gamePlaySeconds,
    totalPlaySeconds,
    unlockedAchievements,
    completedBounties,
    bestReactionMs,
    bestCps,
    bestAimScore,
    bestWpm,
    collections: mergeCollections(primary.collections, secondary.collections),
    gameNotes,
    pinnedGames,
    playQueue,
    gameGoals,
    notesText: primary.notesText.length >= secondary.notesText.length ? primary.notesText : secondary.notesText,
    saved2048,
    ovoSaveSnapshot,
    dailyStreak: mergeDailyStreaks(primary.dailyStreak, secondary.dailyStreak),
    dailyActivity: mergedDailyActivity,
    dailyQuests: mergeDailyQuests(
      primary.dailyQuests ?? createDefaultDailyQuests(),
      secondary.dailyQuests ?? createDefaultDailyQuests()
    ),
    lastSavedAt,
  };
}

export function filterGames(
  games: GameMeta[],
  query: string,
  category: GameCategory,
  favoritesOnly = false,
  favoriteIds: GameId[] = []
): GameMeta[] {
  const normalizedQuery = query.trim().toLowerCase();
  const favSet = new Set(favoriteIds);

  return games.filter((game) => {
    if (favoritesOnly && !favSet.has(game.id)) {
      return false;
    }
    if (category !== 'All' && game.category !== category) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = `${game.title} ${game.tagline} ${game.category} ${game.description}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function evaluateNewAchievements(save: HubSaveData): string[] {
  const already = new Set(save.unlockedAchievements);
  const newlyUnlocked: string[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !already.has(id)) {
      newlyUnlocked.push(id);
    }
  };

  const scoredGamesCount = Object.values(save.highScores).filter((v) => (v ?? 0) >= 50).length;
  const maxScore = Math.max(0, ...Object.values(save.highScores).map((v) => v ?? 0));

  check('first-launch', maxScore >= 50);
  check('explorer-3', scoredGamesCount >= 3);
  check('collector-fav', save.favorites.length >= 2 && save.totalGamesPlayed >= 1);
  check('high-roller', maxScore >= 500);
  check('speed-demon', save.bestReactionMs !== null && save.bestReactionMs < 300);
  check('veteran-5', save.totalGamesPlayed >= 5);
  check(
    'bridge-master',
    (save.highScores['drive-mad'] ?? 0) >= 300 ||
      (save.gameLevels['drive-mad']?.completedLevels?.length ?? 0) >= 3
  );
  check('apex-survivor-500', (save.highScores['apex-survivor'] ?? 0) >= 500);
  check('stack-rush-1500', (save.highScores['stack-rush'] ?? 0) >= 1500);
  check(
    'bastion-wave-5',
    (save.highScores['bastion-td'] ?? 0) >= 800 ||
      (save.gameLevels['bastion-td']?.highestLevel ?? 0) >= 5
  );
  check('block-blast-1200', (save.highScores['block-blast'] ?? 0) >= 1200);
  check('stack-game-20', (save.highScores['stack-game'] ?? 0) >= 20);

  return newlyUnlocked;
}

export function getAchievementXpReward(achievementId: string): number {
  return ACHIEVEMENTS.find((a) => a.id === achievementId)?.xpReward ?? 25;
}

export function recordGameSession(
  save: HubSaveData,
  gameId: GameId,
  score: number,
  xpEarned: number,
  now = Date.now(),
  options?: { countSession?: boolean }
): {
  updated: HubSaveData;
  newlyUnlocked: string[];
  newlyCompletedBounties: string[];
} {
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  const safeBaseXp = Number.isFinite(xpEarned) ? Math.max(0, Math.round(xpEarned)) : 0;
  const safeXp = safeBaseXp;
  const prevBest = save.highScores[gameId] ?? 0;
  const existingRecent = save.recentPlays.find((r) => r.gameId === gameId);
  const newBest = Math.max(prevBest, existingRecent?.bestScore ?? 0, safeScore);
  const countedAsRun = safeScore > 0 || safeBaseXp > 0 || Boolean(options?.countSession);

  const filteredRecent = save.recentPlays.filter((r) => r.gameId !== gameId);

  const nextRecent = [
    {
      gameId,
      lastPlayedAt: now,
      playCount: (existingRecent?.playCount ?? 0) + (countedAsRun ? 1 : 0),
      bestScore: newBest,
    },
    ...filteredRecent,
  ].slice(0, MAX_RECENT_PLAYS);

  const todayKey = getLocalActivityDateKey(new Date(now));
  const nextDailyActivity =
    safeScore > 0 || countedAsRun
      ? recordDailyHighScore(save.dailyActivity, safeScore, countedAsRun, todayKey, gameId)
      : save.dailyActivity;

  const nextDailyQuests = recordQuestGameActivity(
    save.dailyQuests,
    gameId,
    safeScore,
    countedAsRun,
    todayKey
  );

  const nextHighScores: Partial<Record<GameId, number>> = { ...save.highScores };
  if (newBest > 0) {
    nextHighScores[gameId] = newBest;
  } else {
    delete nextHighScores[gameId];
  }

  const candidate: HubSaveData = {
    ...save,
    xp: save.xp + safeXp,
    totalGamesPlayed: save.totalGamesPlayed + (countedAsRun ? 1 : 0),
    highScores: nextHighScores,
    recentPlays: nextRecent,
    dailyActivity: nextDailyActivity,
    dailyQuests: nextDailyQuests,
  };

  const newlyUnlocked = evaluateNewAchievements(candidate);
  const achievementBonusXp = newlyUnlocked.reduce((sum, id) => sum + getAchievementXpReward(id), 0);

  const newBounties = evaluateNewBounties(candidate);
  const bountyBonusXp = newBounties.reduce((sum, b) => sum + b.xpReward, 0);
  const newlyCompletedBounties = newBounties.map((b) => b.id);

  const finalXp = candidate.xp + achievementBonusXp + bountyBonusXp;

  return {
    updated: {
      ...candidate,
      xp: finalXp,
      unlockedAchievements: [...candidate.unlockedAchievements, ...newlyUnlocked],
      completedBounties: [...candidate.completedBounties, ...newlyCompletedBounties],
    },
    newlyUnlocked,
    newlyCompletedBounties,
  };
}

const VALID_GAME_IDS = new Set<string>(GAMES_CATALOG.map((g) => g.id));

function validateSaved2048(raw: unknown): Saved2048State | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.score !== 'number' || !Number.isFinite(obj.score) || obj.score < 0) return null;

  let grid: number[][] | null = null;
  if (Array.isArray(obj.grid) && obj.grid.length === 4) {
    const validRows = obj.grid.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 4 &&
        row.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    );
    if (validRows) {
      grid = (obj.grid as number[][]).map((row) => row.map((v) => Math.floor(v)));
    }
  } else if (Array.isArray(obj.cells) && obj.cells.length === 16) {
    const validCells = obj.cells.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    if (validCells) {
      const flat = (obj.cells as number[]).map((v) => Math.floor(v));
      grid = [flat.slice(0, 4), flat.slice(4, 8), flat.slice(8, 12), flat.slice(12, 16)];
    }
  }

  if (!grid) return null;
  return {
    score: Math.floor(obj.score),
    grid,
  };
}

function validateOvoSnapshot(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 40);
  const result: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of entries) {
    if (typeof k === 'string' && k.length > 0 && k.length <= 96 && typeof v === 'string' && v.length <= 2400) {
      result[k] = v;
      count += 1;
    }
  }
  return count > 0 ? result : null;
}

export function validateSaveData(raw: unknown): HubSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const base = createDefaultSave();

  const username =
    typeof obj.username === 'string' && obj.username.trim().length > 0
      ? obj.username.trim().slice(0, 24)
      : base.username;

  const xp = typeof obj.xp === 'number' && Number.isFinite(obj.xp) && obj.xp >= 0 ? Math.floor(obj.xp) : base.xp;
  const theme: HubTheme = obj.theme === 'midnight' ? 'midnight' : 'amber';
  const soundEnabled = typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : base.soundEnabled;
  const cloakPresetId =
    typeof obj.cloakPresetId === 'string' && CLOAK_PRESETS.some((p) => p.id === obj.cloakPresetId)
      ? obj.cloakPresetId
      : 'none';
  const panicKey = typeof obj.panicKey === 'string' && obj.panicKey.length > 0 ? obj.panicKey.slice(0, 16) : '`';

  const favorites = Array.isArray(obj.favorites)
    ? obj.favorites.filter((id): id is GameId => typeof id === 'string' && VALID_GAME_IDS.has(id)).slice(0, 20)
    : base.favorites;

  const highScores: Partial<Record<GameId, number>> = {};
  if (obj.highScores && typeof obj.highScores === 'object') {
    for (const [k, v] of Object.entries(obj.highScores as Record<string, unknown>)) {
      if (VALID_GAME_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        highScores[k as GameId] = Math.round(v);
      }
    }
  }

  const gameLevels: Partial<Record<GameId, GameLevelProgress>> = {};
  if (obj.gameLevels && typeof obj.gameLevels === 'object') {
    for (const [k, v] of Object.entries(obj.gameLevels as Record<string, unknown>)) {
      if (!VALID_GAME_IDS.has(k) || !v || typeof v !== 'object') continue;
      const entry = v as Record<string, unknown>;
      const unlockedLevel =
        typeof entry.unlockedLevel === 'number' && Number.isFinite(entry.unlockedLevel)
          ? Math.max(1, Math.min(999, Math.floor(entry.unlockedLevel)))
          : 1;
      const highestLevel =
        typeof entry.highestLevel === 'number' && Number.isFinite(entry.highestLevel)
          ? Math.max(unlockedLevel, Math.min(999, Math.floor(entry.highestLevel)))
          : unlockedLevel;
      const currentLevel =
        typeof entry.currentLevel === 'number' && Number.isFinite(entry.currentLevel)
          ? Math.max(1, Math.min(999, Math.floor(entry.currentLevel)))
          : unlockedLevel;
      const completedLevels = Array.isArray(entry.completedLevels)
        ? Array.from(
            new Set(
              entry.completedLevels
                .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 999)
                .map((n) => Math.floor(n))
            )
          )
            .sort((a, b) => a - b)
            .slice(0, 60)
        : undefined;
      const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim().slice(0, 20) : undefined;
      gameLevels[k as GameId] = {
        unlockedLevel,
        currentLevel,
        highestLevel,
        ...(completedLevels && completedLevels.length > 0 ? { completedLevels } : {}),
        ...(label ? { label } : {}),
      };
    }
  }

  // Legacy migration: if Drive Mad had a high score before gameLevels existed, seed unlocked stages!
  if (!gameLevels['drive-mad'] && (highScores['drive-mad'] ?? 0) >= 100) {
    const legacyStages = Math.min(10, Math.floor((highScores['drive-mad'] ?? 0) / 100) + 1);
    const cleared = Array.from({ length: Math.min(10, legacyStages - 1) }, (_, idx) => idx + 1);
    gameLevels['drive-mad'] = {
      unlockedLevel: legacyStages,
      currentLevel: legacyStages,
      highestLevel: legacyStages,
      completedLevels: cleared,
      label: 'Stage',
    };
  }

  const recentPlays = Array.isArray(obj.recentPlays)
    ? obj.recentPlays
        .filter(
          (entry): entry is HubSaveData['recentPlays'][number] =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as Record<string, unknown>).gameId === 'string' &&
            VALID_GAME_IDS.has((entry as Record<string, unknown>).gameId as string)
        )
        .map((entry) => {
          const entryBest =
            typeof entry.bestScore === 'number' && Number.isFinite(entry.bestScore)
              ? Math.max(0, Math.round(entry.bestScore))
              : 0;
          const reconciledBest = Math.max(highScores[entry.gameId] ?? 0, entryBest);
          if (reconciledBest > 0) {
            highScores[entry.gameId] = reconciledBest;
          }
          return {
            gameId: entry.gameId,
            lastPlayedAt:
              typeof entry.lastPlayedAt === 'number' && Number.isFinite(entry.lastPlayedAt)
                ? entry.lastPlayedAt
                : Date.now(),
            playCount:
              typeof entry.playCount === 'number' && Number.isFinite(entry.playCount)
                ? Math.max(0, Math.round(entry.playCount))
                : 0,
            bestScore: reconciledBest,
          };
        })
        .slice(0, MAX_RECENT_PLAYS)
    : [];

  const totalGamesPlayed =
    typeof obj.totalGamesPlayed === 'number' && Number.isFinite(obj.totalGamesPlayed)
      ? Math.max(0, Math.floor(obj.totalGamesPlayed))
      : recentPlays.reduce((acc, r) => acc + r.playCount, 0);

  const unlockedAchievements = Array.isArray(obj.unlockedAchievements)
    ? obj.unlockedAchievements.filter((a): a is string => typeof a === 'string').slice(0, 40)
    : [];

  const completedBounties = Array.isArray(obj.completedBounties)
    ? obj.completedBounties.filter((b): b is string => typeof b === 'string').slice(0, 40)
    : [];

  const notesText = typeof obj.notesText === 'string' ? obj.notesText.slice(0, 4000) : base.notesText;
  const bestReactionMs =
    typeof obj.bestReactionMs === 'number' && Number.isFinite(obj.bestReactionMs) && obj.bestReactionMs > 0
      ? Math.round(obj.bestReactionMs)
      : null;
  const bestCps =
    typeof obj.bestCps === 'number' && Number.isFinite(obj.bestCps) && obj.bestCps > 0 && obj.bestCps <= 50
      ? Math.round(obj.bestCps * 10) / 10
      : null;
  const bestAimScore =
    typeof obj.bestAimScore === 'number' &&
    Number.isFinite(obj.bestAimScore) &&
    obj.bestAimScore > 0 &&
    obj.bestAimScore <= 100000
      ? Math.round(obj.bestAimScore)
      : null;
  const bestWpm =
    typeof obj.bestWpm === 'number' &&
    Number.isFinite(obj.bestWpm) &&
    obj.bestWpm > 0 &&
    obj.bestWpm <= 400
      ? Math.round(obj.bestWpm)
      : null;
  const collections = validateCollections(obj.collections, VALID_GAME_IDS);
  const gameNotes: Partial<Record<GameId, string>> = {};
  if (obj.gameNotes && typeof obj.gameNotes === 'object' && !Array.isArray(obj.gameNotes)) {
    for (const [k, v] of Object.entries(obj.gameNotes as Record<string, unknown>)) {
      if (VALID_GAME_IDS.has(k) && typeof v === 'string' && v.trim().length > 0) {
        gameNotes[k as GameId] = v.slice(0, 1200);
      }
    }
  }

  const pinnedGames = Array.isArray(obj.pinnedGames)
    ? Array.from(
        new Set(
          obj.pinnedGames.filter(
            (id): id is GameId => typeof id === 'string' && VALID_GAME_IDS.has(id)
          )
        )
      ).slice(0, MAX_PINNED_GAMES)
    : [];

  const playQueue = Array.isArray(obj.playQueue)
    ? Array.from(
        new Set(
          obj.playQueue.filter(
            (id): id is GameId => typeof id === 'string' && VALID_GAME_IDS.has(id)
          )
        )
      ).slice(0, MAX_PLAY_QUEUE)
    : [];

  const gameGoals: Partial<Record<GameId, number>> = {};
  if (obj.gameGoals && typeof obj.gameGoals === 'object' && !Array.isArray(obj.gameGoals)) {
    for (const [k, v] of Object.entries(obj.gameGoals as Record<string, unknown>)) {
      if (VALID_GAME_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 9_999_999) {
        gameGoals[k as GameId] = Math.round(v);
      }
    }
  }

  const gamePlaySeconds: Partial<Record<GameId, number>> = {};
  if (obj.gamePlaySeconds && typeof obj.gamePlaySeconds === 'object') {
    for (const [k, v] of Object.entries(obj.gamePlaySeconds as Record<string, unknown>)) {
      if (VALID_GAME_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        gamePlaySeconds[k as GameId] = Math.min(100_000_000, Math.round(v));
      }
    }
  }

  const saved2048 = validateSaved2048(obj.saved2048);
  const ovoSaveSnapshot = validateOvoSnapshot(obj.ovoSaveSnapshot);
  const dailyStreak = validateDailyStreak(obj.dailyStreak);
  const dailyActivity = validateDailyActivity(obj.dailyActivity);
  const dailyQuests = validateDailyQuests(obj.dailyQuests);

  const sumPerGameSeconds = Object.values(gamePlaySeconds).reduce((sum, s) => sum + (s ?? 0), 0);
  const sumDailySeconds = dailyActivity.reduce((sum, entry) => sum + entry.playSeconds, 0);
  const totalPlaySeconds = Math.max(
    typeof obj.totalPlaySeconds === 'number' && Number.isFinite(obj.totalPlaySeconds) && obj.totalPlaySeconds >= 0
      ? Math.min(100_000_000, Math.round(obj.totalPlaySeconds))
      : 0,
    sumPerGameSeconds,
    sumDailySeconds
  );
  const lastSavedAt =
    typeof obj.lastSavedAt === 'number' && Number.isFinite(obj.lastSavedAt) && obj.lastSavedAt > 0
      ? Math.floor(obj.lastSavedAt)
      : null;

  const quietLeveling = typeof obj.quietLeveling === 'boolean' ? obj.quietLeveling : false;
  const preferences = validatePreferences(obj.preferences);

  return {
    version: DEFAULT_HUB_SAVE_VERSION,
    username,
    xp,
    theme,
    soundEnabled,
    cloakPresetId,
    panicKey,
    favorites,
    recentPlays,
    highScores,
    gameLevels,
    gamePlaySeconds,
    totalPlaySeconds,
    totalGamesPlayed,
    unlockedAchievements,
    completedBounties,
    notesText,
    bestReactionMs,
    bestCps,
    bestAimScore,
    bestWpm,
    collections,
    gameNotes,
    pinnedGames,
    playQueue,
    gameGoals,
    saved2048,
    ovoSaveSnapshot,
    dailyStreak,
    dailyActivity,
    dailyQuests,
    lastSavedAt,
    quietLeveling,
    preferences,
  };
}

export function loadHubSave(): HubSaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw);
    return validateSaveData(parsed) ?? createDefaultSave();
  } catch {
    return createDefaultSave();
  }
}

export function persistHubSave(save: HubSaveData, options?: { broadcast?: boolean }): void {
  const stamped: HubSaveData = {
    ...save,
    lastSavedAt: save.lastSavedAt ?? Date.now(),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
  } catch {
    // Ignore storage quota errors in restricted school browsing modes
  }
  if (typeof window !== 'undefined') {
    void saveHubToIndexedDb(stamped);
    if (options?.broadcast !== false) {
      broadcastSaveUpdate(stamped);
    }
  }
}

export const SITE_ICON_URL = './assets/aistudio/unnamed_6dc64acd.png';
export const SITE_FAVICON_URL = './favicon.svg?v=2';

export function applyTabCloak(presetId: string, stealthActive: boolean): void {
  if (typeof document === 'undefined') return;
  const effectiveId = stealthActive && presetId === 'none' ? 'desmos' : presetId;
  const preset = CLOAK_PRESETS.find((p) => p.id === effectiveId) ?? CLOAK_PRESETS[0];

  document.title = preset.tabTitle;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }

  if (effectiveId === 'none') {
    link.type = 'image/svg+xml';
    link.href = SITE_FAVICON_URL;
  } else {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${preset.faviconBg}"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="28" fill="#ffffff">${preset.faviconSymbol}</text></svg>`;
    link.type = 'image/svg+xml';
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
}
