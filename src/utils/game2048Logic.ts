export type Direction2048 = 'up' | 'down' | 'left' | 'right';
export type Grid2048 = number[][];

export function createEmptyGrid(): Grid2048 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

export function cloneGrid(grid: Grid2048): Grid2048 {
  return grid.map((row) => [...row]);
}

export function spawnRandomTile(grid: Grid2048, rng: () => number = Math.random): Grid2048 {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(rng() * empty.length)];
  const next = cloneGrid(grid);
  next[r][c] = rng() < 0.9 ? 2 : 4;
  return next;
}

export function slideLineLeft(line: number[]): { row: number[]; gained: number } {
  const nonZero = line.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 2;
    } else {
      merged.push(nonZero[i]);
      i += 1;
    }
  }

  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

export function moveGrid(
  grid: Grid2048,
  direction: Direction2048
): { grid: Grid2048; gained: number; moved: boolean } {
  const next = createEmptyGrid();
  let totalGained = 0;

  for (let idx = 0; idx < 4; idx++) {
    let line: number[];
    if (direction === 'left') {
      line = [grid[idx][0], grid[idx][1], grid[idx][2], grid[idx][3]];
    } else if (direction === 'right') {
      line = [grid[idx][3], grid[idx][2], grid[idx][1], grid[idx][0]];
    } else if (direction === 'up') {
      line = [grid[0][idx], grid[1][idx], grid[2][idx], grid[3][idx]];
    } else {
      line = [grid[3][idx], grid[2][idx], grid[1][idx], grid[0][idx]];
    }

    const { row, gained } = slideLineLeft(line);
    totalGained += gained;

    for (let j = 0; j < 4; j++) {
      if (direction === 'left') next[idx][j] = row[j];
      else if (direction === 'right') next[idx][3 - j] = row[j];
      else if (direction === 'up') next[j][idx] = row[j];
      else next[3 - j][idx] = row[j];
    }
  }

  let moved = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] !== grid[r][c]) {
        moved = true;
        break;
      }
    }
  }

  return { grid: next, gained: totalGained, moved };
}

export function canMoveAny(grid: Grid2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = grid[r][c];
      if (val === 0) return true;
      if (r + 1 < 4 && grid[r + 1][c] === val) return true;
      if (c + 1 < 4 && grid[r][c + 1] === val) return true;
    }
  }
  return false;
}

export function getMaxTile(grid: Grid2048): number {
  let max = 0;
  for (const row of grid) {
    for (const v of row) {
      if (v > max) max = v;
    }
  }
  return max;
}
