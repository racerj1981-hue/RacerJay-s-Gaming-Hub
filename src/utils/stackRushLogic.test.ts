import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_COLS,
  BOARD_ROWS,
  computeGhostY,
  createEmptyBoard,
  createShuffledBag,
  getGravityIntervalSec,
  getLevelFromLines,
  lockPieceAndEvaluate,
  spawnPiece,
  tryMovePiece,
  tryRotatePiece,
} from './stackRushLogic';

test('createShuffledBag contains all 7 unique tetrominoes', () => {
  const bag = createShuffledBag(() => 0.42);
  assert.equal(bag.length, 7);
  assert.equal(new Set(bag).size, 7);
});

test('spawnPiece, tryMovePiece, tryRotatePiece with wall kicks, and ghost projection work cleanly', () => {
  const board = createEmptyBoard();
  const piece = spawnPiece('I');
  const ghostY = computeGhostY(board, piece);
  assert.equal(ghostY, BOARD_ROWS - 2);

  // Move to left wall and verify bounds check
  let left = piece;
  while (true) {
    const moved = tryMovePiece(board, left, -1, 0);
    if (!moved) break;
    left = moved;
  }
  assert.equal(tryMovePiece(board, left, -1, 0), null);

  // Rotate at wall using SRS kick
  const rotated = tryRotatePiece(board, left, 1);
  assert.ok(rotated !== null);
  assert.equal(rotated.rotation, 1);
});

test('lockPieceAndEvaluate clears full rows and awards Quad Blast + Back-to-Back bonus', () => {
  const board = createEmptyBoard();
  // Fill bottom 4 rows except column 0
  for (let r = BOARD_ROWS - 4; r < BOARD_ROWS; r += 1) {
    for (let c = 1; c < BOARD_COLS; c += 1) {
      board[r][c] = 'J';
    }
  }
  // Vertical I-piece in column 0 (rotation 3 has cells at x+1, so x = -1 puts cells at col 0)
  const verticalI = { type: 'I' as const, rotation: 3, x: -1, y: BOARD_ROWS - 4 };
  const firstQuad = lockPieceAndEvaluate(board, verticalI, 2, 0, false);
  assert.equal(firstQuad.clearedRows.length, 4);
  assert.equal(firstQuad.callout, 'QUAD BLAST!');
  assert.equal(firstQuad.nextBackToBack, true);
  assert.equal(firstQuad.pointsEarned, 1600);

  // Second Quad with backToBack=true triggers 1.5x B2B bonus
  const b2bQuad = lockPieceAndEvaluate(board, verticalI, 2, 1, true);
  assert.equal(b2bQuad.callout, 'B2B QUAD BLAST!');
  assert.ok(b2bQuad.pointsEarned > firstQuad.pointsEarned);
});

test('level and gravity speed scale smoothly with lines cleared', () => {
  assert.equal(getLevelFromLines(0), 1);
  assert.equal(getLevelFromLines(10), 2);
  assert.equal(getLevelFromLines(25), 3);
  assert.ok(getGravityIntervalSec(5) < getGravityIntervalSec(1));
});
