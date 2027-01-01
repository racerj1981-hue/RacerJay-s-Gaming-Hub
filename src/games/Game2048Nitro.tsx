import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from './gameProps';
import {
  canMoveAny,
  cloneGrid,
  createEmptyGrid,
  Direction2048,
  getMaxTile,
  Grid2048,
  moveGrid,
  spawnRandomTile,
} from '../utils/game2048Logic';
import { soundFx } from '../utils/sound';

const TILE_STYLES: Record<number, string> = {
  0: 'bg-zinc-900/90 text-transparent border-zinc-800/80',
  2: 'bg-zinc-800 text-zinc-100 border-zinc-700',
  4: 'bg-zinc-700 text-amber-100 border-zinc-600',
  8: 'bg-amber-600/85 text-white border-amber-500',
  16: 'bg-amber-500 text-zinc-950 border-amber-400',
  32: 'bg-orange-500 text-white border-orange-400',
  64: 'bg-red-500 text-white border-red-400',
  128: 'bg-yellow-400 text-zinc-950 border-yellow-300',
  256: 'bg-emerald-500 text-zinc-950 border-emerald-400',
  512: 'bg-sky-500 text-zinc-950 border-sky-400',
  1024: 'bg-indigo-500 text-white border-indigo-400',
  2048: 'bg-amber-300 text-zinc-950 border-white',
};

function createInitialBoard(): Grid2048 {
  return spawnRandomTile(spawnRandomTile(createEmptyGrid()));
}

export const Game2048Nitro: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  saved2048,
  onSave2048,
  onLevelProgress,
  isPausedExternally = false,
}) => {
  const hasValidResume = Boolean(
    saved2048 &&
      Array.isArray(saved2048.grid) &&
      saved2048.grid.length === 4 &&
      canMoveAny(saved2048.grid)
  );
  const [grid, setGrid] = useState<Grid2048>(() =>
    hasValidResume && saved2048 ? cloneGrid(saved2048.grid) : createInitialBoard()
  );
  const [prevGrid, setPrevGrid] = useState<Grid2048 | null>(null);
  const [prevScore, setPrevScore] = useState(0);
  const [score, setScore] = useState(() => (hasValidResume && saved2048 ? saved2048.score : 0));
  const [gameOver, setGameOver] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (hasValidResume && saved2048 && saved2048.score > 0) {
      onScoreChange(saved2048.score, { isResume: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = gameOver ? 'gameover' : 'playing';
    }
  }, [gameOver]);

  const restart = () => {
    const fresh = createInitialBoard();
    setGrid(fresh);
    setPrevGrid(null);
    setPrevScore(0);
    setScore(0);
    setGameOver(false);
    onScoreChange(0);
    onSave2048?.(null);
    soundFx.click();
  };

  const undo = useCallback(() => {
    if (!prevGrid || gameOver || isPausedExternally) return;
    setGrid(prevGrid);
    setScore(prevScore);
    setPrevGrid(null);
    onScoreChange(prevScore);
    onSave2048?.({ score: prevScore, grid: prevGrid });
    soundFx.click();
  }, [prevGrid, prevScore, gameOver, isPausedExternally, onScoreChange, onSave2048]);

  const handleMove = useCallback(
    (dir: Direction2048) => {
      if (gameOver || isPausedExternally) return;
      const result = moveGrid(grid, dir);
      if (!result.moved) return;

      setPrevGrid(cloneGrid(grid));
      setPrevScore(score);

      const withSpawn = spawnRandomTile(result.grid);
      const nextScore = score + result.gained;
      const maxTileVal = getMaxTile(withSpawn);
      setGrid(withSpawn);
      setScore(nextScore);
      onScoreChange(nextScore);
      onLevelProgress?.({
        unlockedLevel: maxTileVal,
        currentLevel: maxTileVal,
        highestLevel: maxTileVal,
        label: 'Tile',
      });

      if (result.gained > 0) soundFx.score();
      else soundFx.click();

      if (!canMoveAny(withSpawn)) {
        setGameOver(true);
        soundFx.gameOver();
        onSave2048?.(null);
        onRunEnd(nextScore, maxTileVal >= 2048);
      } else {
        onSave2048?.({ score: nextScore, grid: withSpawn });
      }
    },
    [grid, score, gameOver, isPausedExternally, onScoreChange, onRunEnd, onSave2048, onLevelProgress]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isPausedExternally || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') {
        e.preventDefault();
        handleMove('up');
      } else if (k === 'arrowdown' || k === 's') {
        e.preventDefault();
        handleMove('down');
      } else if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        handleMove('left');
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        handleMove('right');
      } else if (k === 'z') {
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMove, undo, isPausedExternally]);

  const maxTile = getMaxTile(grid);

  return (
    <div className="relative w-full h-full min-h-[520px] hub-arena-bg flex flex-col items-center justify-center p-5 select-none">
      <div className="w-full max-w-[430px] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl text-white leading-none">
              2048{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Nitro
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-1.5">
              Max Tile: <strong className="text-[var(--hub-accent-bright)] font-mono-num">{maxTile}</strong>
              {maxTile >= 2048 ? ' · 2048 Unlocked!' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="hub-card-glass rounded-xl px-3.5 py-1.5 text-center min-w-[74px]">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">Score</div>
              <div className="font-mono-num text-base font-bold text-[var(--hub-accent-bright)]">{score.toLocaleString()}</div>
            </div>
            <div className="hub-card-glass rounded-xl px-3.5 py-1.5 text-center min-w-[74px]">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">Best</div>
              <div className="font-mono-num text-base font-bold text-white">{Math.max(bestScore, score).toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* 4x4 Obsidian Cabinet Grid (Supports Mobile Swipe) */}
        <div
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            touchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            const touch = e.changedTouches[0];
            if (!start || !touch) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              handleMove(dx > 0 ? 'right' : 'left');
            } else {
              handleMove(dy > 0 ? 'down' : 'up');
            }
          }}
          className="hub-cabinet rounded-2xl p-3 grid grid-cols-4 gap-2.5 aspect-square touch-none"
        >
          {grid.flatMap((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`rounded-xl border flex items-center justify-center font-display font-extrabold shadow-inner transition-all duration-150 ${
                  val >= 1024 ? 'text-2xl' : val >= 128 ? 'text-3xl' : 'text-4xl'
                } ${TILE_STYLES[val] ?? 'bg-orange-400 text-zinc-950 border-white'}`}
              >
                {val > 0 ? val : ''}
              </div>
            ))
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!prevGrid}
              onClick={undo}
              className="px-4 py-2 rounded-xl hub-wire-btn disabled:opacity-40 text-xs font-bold cursor-pointer"
            >
              Undo [Z]
            </button>
            <button
              type="button"
              onClick={restart}
              className="px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer"
            >
              New Board
            </button>
          </div>
          <span className="text-xs text-zinc-400">WASD / Arrows / Swipe</span>
        </div>
      </div>

      {gameOver && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-xs text-center">
            <div aria-hidden="true" className="h-[3px] w-full" style={{ background: 'var(--hub-cta-grad)' }} />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">No Moves Left</h3>
              <p className="font-mono-num text-[var(--hub-accent-bright)] text-xl font-bold">Score: {score.toLocaleString()}</p>
              <button
                type="button"
                data-start="true"
                onClick={restart}
                className="w-full py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
