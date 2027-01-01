export type BlockBlastBridgeEvent =
  | { type: 'ready'; score: number; bestScore: number }
  | { type: 'score'; score: number; bestScore: number; streak: number; state?: string }
  | { type: 'gameover'; score: number; bestScore: number }
  | { type: 'reset'; bestScore: number };

function toNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

/**
 * Builds the iframe URL for the real aayanaqdas/block_blast HTML5 game,
 * passing initial mute and synced Hub best-score parameters.
 */
export function buildBlockBlastIframeUrl(options: {
  soundEnabled: boolean;
  bestScore: number;
  reloadNonce?: number;
}): string {
  const params = new URLSearchParams();
  params.set('v', 'aayanaqdas-1');
  if (!options.soundEnabled) {
    params.set('muted', '1');
  }
  const cleanBest = toNonNegativeInt(options.bestScore);
  if (cleanBest > 0) {
    params.set('best', String(cleanBest));
  }
  if (options.reloadNonce && options.reloadNonce > 0) {
    params.set('r', String(options.reloadNonce));
  }
  return `./games/block-blast/index.html?${params.toString()}`;
}

/**
 * Validates and normalizes postMessage payloads emitted by hubBridge.js
 * inside the real Block Blast HTML5 iframe.
 */
export function parseBlockBlastMessage(raw: unknown): BlockBlastBridgeEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const msg = raw as Record<string, unknown>;
  if (msg.gameId !== 'block-blast' || typeof msg.type !== 'string') {
    return null;
  }

  switch (msg.type) {
    case 'hub:game-ready':
      return {
        type: 'ready',
        score: toNonNegativeInt(msg.score),
        bestScore: toNonNegativeInt(msg.bestScore),
      };
    case 'blockblast:score':
      return {
        type: 'score',
        score: toNonNegativeInt(msg.score),
        bestScore: toNonNegativeInt(msg.bestScore),
        streak: toNonNegativeInt(msg.streak),
        state: typeof msg.state === 'string' ? msg.state : undefined,
      };
    case 'blockblast:gameover':
      return {
        type: 'gameover',
        score: toNonNegativeInt(msg.score),
        bestScore: toNonNegativeInt(msg.bestScore),
      };
    case 'blockblast:reset':
      return {
        type: 'reset',
        bestScore: toNonNegativeInt(msg.bestScore),
      };
    default:
      return null;
  }
}
