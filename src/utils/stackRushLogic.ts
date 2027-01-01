export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;

export interface TetrominoStyle {
  fill: string;
  glow: string;
  highlight: string;
}

export const TETROMINO_STYLES: Record<TetrominoType, TetrominoStyle> = {
  I: { fill: '#06b6d4', glow: 'rgba(6, 182, 212, 0.55)', highlight: '#a5f3fc' },
  O: { fill: '#eab308', glow: 'rgba(234, 179, 8, 0.55)', highlight: '#fef08a' },
  T: { fill: '#a855f7', glow: 'rgba(168, 85, 247, 0.55)', highlight: '#e9d5ff' },
  S: { fill: '#10b981', glow: 'rgba(16, 185, 129, 0.55)', highlight: '#a7f3d0' },
  Z: { fill: '#ef4444', glow: 'rgba(239, 68, 68, 0.55)', highlight: '#fecaca' },
  J: { fill: '#3b82f6', glow: 'rgba(59, 130, 246, 0.55)', highlight: '#bfdbfe' },
  L: { fill: '#f97316', glow: 'rgba(249, 115, 22, 0.55)', highlight: '#fed7aa' },
};

const SHAPES: Record<TetrominoType, ReadonlyArray<readonly [number, number][]>> = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

export type StackBoard = (TetrominoType | null)[][];

export interface ActivePiece {
  type: TetrominoType;
  rotation: number; // 0..3
  x: number;
  y: number;
}

export function createEmptyBoard(): StackBoard {
  return Array.from({ length: BOARD_ROWS }, () => Array<TetrominoType | null>(BOARD_COLS).fill(null));
}

export function createShuffledBag(rng: () => number = Math.random): TetrominoType[] {
  const bag: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function getPieceCells(piece: ActivePiece): [number, number][] {
  const rot = ((piece.rotation % 4) + 4) % 4;
  return SHAPES[piece.type][rot].map(([dx, dy]) => [piece.x + dx, piece.y + dy]);
}

export function getPreviewCells(type: TetrominoType): [number, number][] {
  return SHAPES[type][0].map(([dx, dy]) => [dx, dy]);
}

export function isValidPiecePosition(board: StackBoard, piece: ActivePiece): boolean {
  const cells = getPieceCells(piece);
  for (const [cx, cy] of cells) {
    if (cx < 0 || cx >= BOARD_COLS || cy >= BOARD_ROWS) return false;
    if (cy >= 0 && board[cy][cx] !== null) return false;
  }
  return true;
}

export function spawnPiece(type: TetrominoType): ActivePiece {
  return {
    type,
    rotation: 0,
    x: 3,
    y: type === 'I' ? -1 : 0,
  };
}

export function tryMovePiece(
  board: StackBoard,
  piece: ActivePiece,
  dx: number,
  dy: number
): ActivePiece | null {
  const candidate: ActivePiece = { ...piece, x: piece.x + dx, y: piece.y + dy };
  return isValidPiecePosition(board, candidate) ? candidate : null;
}

const SRS_KICKS: readonly [number, number][] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [-2, 0],
  [2, 0],
  [-1, -1],
  [1, -1],
];

export function tryRotatePiece(
  board: StackBoard,
  piece: ActivePiece,
  dir: 1 | -1
): ActivePiece | null {
  if (piece.type === 'O') return piece;
  const nextRot = ((piece.rotation + dir) % 4 + 4) % 4;
  for (const [kx, ky] of SRS_KICKS) {
    const candidate: ActivePiece = {
      ...piece,
      rotation: nextRot,
      x: piece.x + kx,
      y: piece.y + ky,
    };
    if (isValidPiecePosition(board, candidate)) {
      return candidate;
    }
  }
  return null;
}

export function computeGhostY(board: StackBoard, piece: ActivePiece): number {
  let y = piece.y;
  while (isValidPiecePosition(board, { ...piece, y: y + 1 })) {
    y += 1;
  }
  return y;
}

export interface LockResult {
  board: StackBoard;
  clearedRows: number[];
  pointsEarned: number;
  nextCombo: number;
  nextBackToBack: boolean;
  callout: string | null;
  toppedOut: boolean;
}

export function getLevelFromLines(totalLines: number): number {
  return Math.max(1, Math.floor(Math.max(0, totalLines) / 10) + 1);
}

export function getGravityIntervalSec(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return Math.max(0.075, Number((0.78 * Math.pow(0.84, safe - 1)).toFixed(3)));
}

export function lockPieceAndEvaluate(
  board: StackBoard,
  piece: ActivePiece,
  level: number,
  combo: number,
  backToBack: boolean
): LockResult {
  const nextBoard = board.map((row) => [...row]);
  let toppedOut = false;

  for (const [cx, cy] of getPieceCells(piece)) {
    if (cy < 0) {
      toppedOut = true;
    } else if (cy < BOARD_ROWS && cx >= 0 && cx < BOARD_COLS) {
      nextBoard[cy][cx] = piece.type;
    }
  }

  const clearedRows: number[] = [];
  for (let r = 0; r < BOARD_ROWS; r += 1) {
    if (nextBoard[r].every((cell) => cell !== null)) {
      clearedRows.push(r);
    }
  }

  if (clearedRows.length > 0) {
    const remaining = nextBoard.filter((_, idx) => !clearedRows.includes(idx));
    while (remaining.length < BOARD_ROWS) {
      remaining.unshift(Array<TetrominoType | null>(BOARD_COLS).fill(null));
    }
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      nextBoard[r] = remaining[r];
    }
  }

  const count = clearedRows.length;
  const basePoints = [0, 100, 300, 500, 800][count] ?? 800;
  let nextCombo = count > 0 ? combo + 1 : 0;
  let nextBackToBack = backToBack;
  let callout: string | null = null;

  let pointsEarned = basePoints * level;
  if (count === 4) {
    if (backToBack) {
      pointsEarned = Math.round(pointsEarned * 1.5);
      callout = 'B2B QUAD BLAST!';
    } else {
      callout = 'QUAD BLAST!';
    }
    nextBackToBack = true;
  } else if (count > 0) {
    nextBackToBack = false;
    callout = count === 3 ? 'TRIPLE CLEAR!' : count === 2 ? 'DOUBLE CLEAR!' : null;
  }

  if (count > 0 && nextCombo >= 2) {
    pointsEarned += (nextCombo - 1) * 50 * level;
    if (!callout) {
      callout = `${nextCombo}x COMBO!`;
    }
  }

  return {
    board: nextBoard,
    clearedRows,
    pointsEarned,
    nextCombo,
    nextBackToBack,
    callout,
    toppedOut,
  };
}
