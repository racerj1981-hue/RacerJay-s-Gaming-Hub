import { ACHIEVEMENTS, CLOAK_PRESETS, DEFAULT_HUB_SAVE_VERSION, GAMES_CATALOG } from '../data/catalog';
import { GameCategory, GameId, GameMeta, HubSaveData, HubTheme } from '../types';
import { evaluateNewBounties } from './progression';

export const STORAGE_KEY = 'racerjay_gaming_hub_save_v1';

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
    totalGamesPlayed: 0,
    unlockedAchievements: [],
    completedBounties: [],
    notesText: 'Physics Formulas:\nF = m * a\nv = d / t\nKE = 1/2 m v^2\n',
    bestReactionMs: null,
  };
}

/**
 * Computes player level from total XP.
 * Level 1: 0-99, Level 2: 100-249, Level 3: 250-449, etc. (100 + 50*(lvl-1) per level)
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
  let required = 100;

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = 100 + (level - 1) * 50;
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: required,
    progressPercent: Math.min(100, Math.round((remaining / required) * 100)),
  };
}

/**
 * Awards live XP earned during active gameplay and detects level-ups.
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
 * Computes performance bonus XP from a run's score (capped for balanced progression).
 */
export function computeScoreBonusXp(score: number): number {
  const safeScore = Math.max(0, Math.floor(score));
  return Math.min(60, Math.floor(safeScore / 150) * 5);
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
  check('bridge-master', (save.highScores['drive-mad'] ?? 0) >= 300);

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
  now = Date.now()
): { updated: HubSaveData; newlyUnlocked: string[]; newlyCompletedBounties: string[] } {
  const safeScore = Math.max(0, Math.round(score));
  const prevBest = save.highScores[gameId] ?? 0;
  const newBest = Math.max(prevBest, safeScore);
  const countedAsScoredRun = safeScore > 0;

  const existingRecent = save.recentPlays.find((r) => r.gameId === gameId);
  const filteredRecent = save.recentPlays.filter((r) => r.gameId !== gameId);

  const nextRecent = [
    {
      gameId,
      lastPlayedAt: now,
      playCount: (existingRecent?.playCount ?? 0) + (countedAsScoredRun ? 1 : 0) || 1,
      bestScore: newBest,
    },
    ...filteredRecent,
  ].slice(0, 8);

  const candidate: HubSaveData = {
    ...save,
    xp: save.xp + Math.max(0, Math.round(xpEarned)),
    totalGamesPlayed: save.totalGamesPlayed + (countedAsScoredRun ? 1 : 0),
    highScores: {
      ...save.highScores,
      [gameId]: newBest,
    },
    recentPlays: nextRecent,
  };

  const newlyUnlocked = evaluateNewAchievements(candidate);
  const achievementBonusXp = newlyUnlocked.reduce((sum, id) => sum + getAchievementXpReward(id), 0);

  const newBounties = evaluateNewBounties(candidate);
  const bountyBonusXp = newBounties.reduce((sum, b) => sum + b.xpReward, 0);
  const newlyCompletedBounties = newBounties.map((b) => b.id);

  return {
    updated: {
      ...candidate,
      xp: candidate.xp + achievementBonusXp + bountyBonusXp,
      unlockedAchievements: [...candidate.unlockedAchievements, ...newlyUnlocked],
      completedBounties: [...candidate.completedBounties, ...newlyCompletedBounties],
    },
    newlyUnlocked,
    newlyCompletedBounties,
  };
}

const VALID_GAME_IDS = new Set<string>(GAMES_CATALOG.map((g) => g.id));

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
  const panicKey = typeof obj.panicKey === 'string' && obj.panicKey.length > 0 ? obj.panicKey : '`';

  const favorites = Array.isArray(obj.favorites)
    ? (obj.favorites.filter((id): id is GameId => typeof id === 'string' && VALID_GAME_IDS.has(id)))
    : base.favorites;

  const highScores: Partial<Record<GameId, number>> = {};
  if (obj.highScores && typeof obj.highScores === 'object') {
    for (const [k, v] of Object.entries(obj.highScores as Record<string, unknown>)) {
      if (VALID_GAME_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        highScores[k as GameId] = Math.round(v);
      }
    }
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
        .map((entry) => ({
          gameId: entry.gameId,
          lastPlayedAt: typeof entry.lastPlayedAt === 'number' ? entry.lastPlayedAt : Date.now(),
          playCount: typeof entry.playCount === 'number' ? Math.max(1, Math.round(entry.playCount)) : 1,
          bestScore: typeof entry.bestScore === 'number' ? Math.max(0, Math.round(entry.bestScore)) : 0,
        }))
        .slice(0, 8)
    : [];

  const totalGamesPlayed =
    typeof obj.totalGamesPlayed === 'number' && Number.isFinite(obj.totalGamesPlayed)
      ? Math.max(0, Math.floor(obj.totalGamesPlayed))
      : recentPlays.reduce((acc, r) => acc + r.playCount, 0);

  const unlockedAchievements = Array.isArray(obj.unlockedAchievements)
    ? obj.unlockedAchievements.filter((a): a is string => typeof a === 'string')
    : [];

  const completedBounties = Array.isArray(obj.completedBounties)
    ? obj.completedBounties.filter((b): b is string => typeof b === 'string')
    : [];

  const notesText = typeof obj.notesText === 'string' ? obj.notesText.slice(0, 8000) : base.notesText;
  const bestReactionMs =
    typeof obj.bestReactionMs === 'number' && Number.isFinite(obj.bestReactionMs) && obj.bestReactionMs > 0
      ? Math.round(obj.bestReactionMs)
      : null;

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
    totalGamesPlayed,
    unlockedAchievements,
    completedBounties,
    notesText,
    bestReactionMs,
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

export function persistHubSave(save: HubSaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export const SITE_ICON_URL = './assets/aistudio/unnamed_6dc64acd.png';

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
    link.type = 'image/png';
    link.href = SITE_ICON_URL;
  } else {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${preset.faviconBg}"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="28" fill="#ffffff">${preset.faviconSymbol}</text></svg>`;
    link.type = 'image/svg+xml';
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
}
