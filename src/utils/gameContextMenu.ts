import { GameId, GameMeta, HubSaveData } from '../types';
import { computeGameMastery, getUniqueGameProfile } from '../data/gameProfiles';
import { formatDurationExact } from './activityStats';

export const MAX_PINNED_GAMES = 4;
export const MAX_PLAY_QUEUE = 8;

export interface MenuPosition {
  left: number;
  top: number;
}

/**
 * Clamps a right-click context menu coordinate cleanly inside the viewport
 * with consistent padding so the menu never clips off-screen on any edge.
 */
export function clampContextMenuPosition(
  clientX: number,
  clientY: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 12
): MenuPosition {
  const safeWidth = Math.max(160, menuWidth);
  const safeHeight = Math.max(120, menuHeight);

  let left = clientX;
  if (left + safeWidth + margin > viewportWidth) {
    left = clientX - safeWidth;
  }
  left = Math.max(margin, Math.min(left, Math.max(margin, viewportWidth - safeWidth - margin)));

  let top = clientY;
  if (top + safeHeight + margin > viewportHeight) {
    top = clientY - safeHeight;
  }
  top = Math.max(margin, Math.min(top, Math.max(margin, viewportHeight - safeHeight - margin)));

  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Toggles a game in the pinned games list (max MAX_PINNED_GAMES).
 */
export function togglePinnedGame(
  pinned: GameId[],
  gameId: GameId,
  maxPins: number = MAX_PINNED_GAMES
): { pinned: GameId[]; action: 'pinned' | 'unpinned' | 'limit' } {
  if (pinned.includes(gameId)) {
    return {
      pinned: pinned.filter((id) => id !== gameId),
      action: 'unpinned',
    };
  }
  if (pinned.length >= maxPins) {
    return { pinned, action: 'limit' };
  }
  return {
    pinned: [gameId, ...pinned],
    action: 'pinned',
  };
}

/**
 * Adds or removes a game from the Up Next play queue (max MAX_PLAY_QUEUE).
 */
export function togglePlayQueueGame(
  queue: GameId[],
  gameId: GameId,
  maxQueue: number = MAX_PLAY_QUEUE
): { queue: GameId[]; action: 'added' | 'removed' | 'limit' } {
  if (queue.includes(gameId)) {
    return {
      queue: queue.filter((id) => id !== gameId),
      action: 'removed',
    };
  }
  if (queue.length >= maxQueue) {
    return { queue, action: 'limit' };
  }
  return {
    queue: [...queue, gameId],
    action: 'added',
  };
}

/**
 * Removes a game from the play queue when launched from the queue or directly.
 */
export function consumeFromPlayQueue(queue: GameId[], gameId: GameId): GameId[] {
  if (!queue.includes(gameId)) return queue;
  return queue.filter((id) => id !== gameId);
}

/**
 * Moves a queued game up/down (or to front) cleanly without mutating the source array.
 */
export function promoteQueuedGameToFront(queue: GameId[], gameId: GameId): GameId[] {
  if (!queue.includes(gameId)) return queue;
  return [gameId, ...queue.filter((id) => id !== gameId)];
}

/**
 * Moves pinned games to the top of a sorted game list while preserving relative order.
 */
export function prioritizePinnedGames(games: GameMeta[], pinnedIds: GameId[]): GameMeta[] {
  if (!pinnedIds || pinnedIds.length === 0) return games;
  const pinnedOrder = new Map(pinnedIds.map((id, idx) => [id, idx]));
  const pinned: GameMeta[] = [];
  const rest: GameMeta[] = [];
  for (const g of games) {
    if (pinnedOrder.has(g.id)) {
      pinned.push(g);
    } else {
      rest.push(g);
    }
  }
  pinned.sort((a, b) => (pinnedOrder.get(a.id) ?? 0) - (pinnedOrder.get(b.id) ?? 0));
  return [...pinned, ...rest];
}

/**
 * Sanitizes a user-entered personal score goal (or clears it when empty/invalid).
 */
export function sanitizeGameGoal(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const numeric = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return Math.min(9_999_999, Math.round(numeric));
}

/**
 * Formats a crisp plain-text per-game stats card for 1-click clipboard sharing.
 */
export function buildGameStatsClipboardCard(
  game: GameMeta,
  save: HubSaveData,
  clearedBountyCount = 0
): string {
  const profile = getUniqueGameProfile(game.id);
  const mastery = computeGameMastery(game.id, save, clearedBountyCount);
  const bestScore = save.highScores[game.id] ?? 0;
  const playSecs = save.gamePlaySeconds?.[game.id] ?? 0;
  const goal = save.gameGoals?.[game.id] ?? null;

  const lines = [
    `${game.title} — ${save.username} (${mastery.tier})`,
    `Style: ${profile.vibe} · ${game.category}`,
    `Best Score: ${bestScore > 0 ? bestScore.toLocaleString() : 'No record yet'}${
      goal ? ` (Goal: ${goal.toLocaleString()})` : ''
    }`,
    `Playtime: ${playSecs > 0 ? formatDurationExact(playSecs) : 'Unplayed'}`,
  ];
  return lines.join('\n');
}

/**
 * Clears saved records (best score, level progress, playtime, goal, note) for a single game
 * without touching the player's hub rank, XP, or other games.
 */
export function resetSingleGameRecord(save: HubSaveData, gameId: GameId): HubSaveData {
  const nextHighScores = { ...save.highScores };
  delete nextHighScores[gameId];

  const nextLevels = { ...save.gameLevels };
  delete nextLevels[gameId];

  const nextPlaySeconds = { ...save.gamePlaySeconds };
  delete nextPlaySeconds[gameId];

  const nextNotes = { ...(save.gameNotes ?? {}) };
  delete nextNotes[gameId];

  const nextGoals = { ...(save.gameGoals ?? {}) };
  delete nextGoals[gameId];

  return {
    ...save,
    highScores: nextHighScores,
    gameLevels: nextLevels,
    gamePlaySeconds: nextPlaySeconds,
    recentPlays: save.recentPlays.filter((r) => r.gameId !== gameId),
    gameNotes: nextNotes,
    gameGoals: nextGoals,
    saved2048: gameId === 'nitro-2048' ? null : save.saved2048,
    ovoSaveSnapshot: gameId === 'ovo' ? null : save.ovoSaveSnapshot,
  };
}
