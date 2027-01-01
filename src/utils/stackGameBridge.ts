export type StackGameBridgeMessage =
  | { type: 'ready'; score: number; bestScore: number }
  | { type: 'score'; score: number; bestScore: number; perfectStreak: number }
  | { type: 'gameover'; score: number; bestScore: number }
  | { type: 'reset'; score: number; bestScore: number };

export interface StackGameIframeOptions {
  soundEnabled: boolean;
  bestScore: number;
  reloadNonce?: number;
}

export interface StackDropEvaluation {
  hit: boolean;
  perfect: boolean;
  nextX: number;
  nextWidth: number;
  offcut: { x: number; width: number; side: -1 | 1 } | null;
}

export interface StackCameraTarget {
  scale: number;
  translateX: number;
  translateY: number;
}

export const STACK_CANVAS_WIDTH = 1000;
export const STACK_CANVAS_HEIGHT = 800;
export const STACK_BLOCK_HEIGHT = 48;
export const STACK_MIN_VALID_OVERLAP_PX = 1.5;
export const STACK_PERFECT_TOLERANCE_PERCENT = 0.025;
export const STACK_PERFECT_TOLERANCE_MIN_PX = 5;

const STACK_GAME_BRIDGE_VERSION = 'gv24-fixed-1';

export function buildStackGameIframeUrl(options: StackGameIframeOptions): string {
  const params = new URLSearchParams();
  params.set('v', STACK_GAME_BRIDGE_VERSION);
  if (!options.soundEnabled) {
    params.set('muted', '1');
  }
  const safeBest = Number.isFinite(options.bestScore) ? Math.max(0, Math.floor(options.bestScore)) : 0;
  if (safeBest > 0) {
    params.set('best', String(safeBest));
  }
  if (options.reloadNonce && options.reloadNonce > 0) {
    params.set('r', String(options.reloadNonce));
  }
  return `./games/stack-game/index.html?${params.toString()}`;
}

export function parseStackGameMessage(raw: unknown): StackGameBridgeMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const msg = raw as Record<string, unknown>;
  if (msg.gameId !== 'stack-game' || typeof msg.type !== 'string') {
    return null;
  }

  const score =
    typeof msg.score === 'number' && Number.isFinite(msg.score) ? Math.max(0, Math.floor(msg.score)) : 0;
  const bestScore =
    typeof msg.bestScore === 'number' && Number.isFinite(msg.bestScore)
      ? Math.max(0, Math.floor(msg.bestScore))
      : 0;

  if (msg.type === 'ready') {
    return { type: 'ready', score, bestScore };
  }
  if (msg.type === 'score') {
    const perfectStreak =
      typeof msg.perfectStreak === 'number' && Number.isFinite(msg.perfectStreak)
        ? Math.max(0, Math.floor(msg.perfectStreak))
        : 0;
    return { type: 'score', score, bestScore, perfectStreak };
  }
  if (msg.type === 'gameover') {
    return { type: 'gameover', score, bestScore };
  }
  if (msg.type === 'reset') {
    return { type: 'reset', score, bestScore };
  }
  return null;
}

/**
 * Pure reference evaluation of a Stack block drop — mirrors the fixed overlap,
 * zero-width ghost prevention, perfect-snap, and trimmed-offcut math.
 */
export function evaluateStackDrop(
  blockX: number,
  blockWidth: number,
  stackStartX: number,
  stackWidth: number
): StackDropEvaluation {
  const stackEndX = stackStartX + stackWidth;
  const blockEndX = blockX + blockWidth;

  const overlapStart = Math.max(stackStartX, blockX);
  const overlapEnd = Math.min(stackEndX, blockEndX);
  const overlapWidth = overlapEnd - overlapStart;

  if (overlapWidth < STACK_MIN_VALID_OVERLAP_PX) {
    return {
      hit: false,
      perfect: false,
      nextX: blockX,
      nextWidth: 0,
      offcut: null,
    };
  }

  const tolerance = Math.max(STACK_PERFECT_TOLERANCE_MIN_PX, blockWidth * STACK_PERFECT_TOLERANCE_PERCENT);
  if (Math.abs(blockX - stackStartX) <= tolerance) {
    return {
      hit: true,
      perfect: true,
      nextX: stackStartX,
      nextWidth: stackWidth,
      offcut: null,
    };
  }

  const offcut =
    blockX < stackStartX
      ? { x: blockX, width: stackStartX - blockX, side: -1 as const }
      : blockEndX > stackEndX
        ? { x: stackEndX, width: blockEndX - stackEndX, side: 1 as const }
        : null;

  return {
    hit: true,
    perfect: false,
    nextX: overlapStart,
    nextWidth: overlapWidth,
    offcut,
  };
}

/**
 * Computes the smooth Game Over zoom-out camera target so tall stacks fit cleanly
 * inside the 1000x800 viewport without snapping or overflowing.
 */
export function computeStackGameOverCamera(
  score: number,
  stackStartX: number,
  stackWidth: number
): StackCameraTarget {
  const towerBlocks = Math.max(1, Math.floor(score) + 1);
  const totalTowerHeight = towerBlocks * STACK_BLOCK_HEIGHT;
  const topPadding = 160;
  const bottomPadding = 36;
  const availableHeight = STACK_CANVAS_HEIGHT - topPadding - bottomPadding;

  if (totalTowerHeight <= availableHeight) {
    return { scale: 1, translateX: 0, translateY: 0 };
  }

  const scale = Math.max(0.14, Math.min(1, availableHeight / totalTowerHeight));
  const towerCenterX = stackStartX + stackWidth / 2;
  const translateY = STACK_CANVAS_HEIGHT - bottomPadding - STACK_CANVAS_HEIGHT * scale;
  const translateX = STACK_CANVAS_WIDTH / 2 - towerCenterX * scale;

  return { scale, translateX, translateY };
}
