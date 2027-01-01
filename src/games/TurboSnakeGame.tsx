import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

const COLS = 28;
const ROWS = 18;

export const TurboSnakeGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  autostart = false,
  isPausedExternally = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [hud, setHud] = useState({ score: 0, length: 4, turbo: false });
  const [finalScore, setFinalScore] = useState(0);
  const [boardCleared, setBoardCleared] = useState(false);

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const callbacksRef = useRef({ onScoreChange, onRunEnd });
  callbacksRef.current = { onScoreChange, onRunEnd };

  const simRef = useRef({
    snake: [
      { x: 10, y: 9 },
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ],
    dir: { x: 1, y: 0 },
    dirQueue: [] as Array<{ x: number; y: number }>,
    food: { x: 19, y: 9, gold: false } as { x: number; y: number; gold: boolean } | null,
    score: 0,
    turbo: false,
    acc: 0,
  });

  const spawnFood = (snake: Array<{ x: number; y: number }>) => {
    const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
    const emptyCells: Array<{ x: number; y: number }> = [];
    for (let x = 0; x < COLS; x++) {
      for (let y = 0; y < ROWS; y++) {
        if (!occupied.has(`${x},${y}`)) emptyCells.push({ x, y });
      }
    }
    if (emptyCells.length === 0) return null;
    const pick = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    return { x: pick.x, y: pick.y, gold: Math.random() < 0.22 };
  };

  const resetRun = (nextPhase: GamePhase) => {
    const s = simRef.current;
    s.snake = [
      { x: 10, y: 9 },
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    s.dir = { x: 1, y: 0 };
    s.dirQueue = [];
    s.food = spawnFood(s.snake);
    s.score = 0;
    s.turbo = false;
    s.acc = 0;

    phaseRef.current = nextPhase;
    setBoardCleared(false);
    setPhase(nextPhase);
    setHud({ score: 0, length: 4, turbo: false });
    callbacksRef.current.onScoreChange(0);
    if (typeof document !== 'undefined') document.body.dataset.state = nextPhase;
  };

  useEffect(() => {
    phaseRef.current = phase;
    if (typeof document !== 'undefined') document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    if (isPausedExternally && phaseRef.current === 'playing') {
      phaseRef.current = 'paused';
      setPhase('paused');
    }
  }, [isPausedExternally]);

  useEffect(() => {
    if (autostart) resetRun('playing');
  }, [autostart]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (pausedExternallyRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (e.repeat) return;
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          phaseRef.current = 'paused';
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          e.preventDefault();
          phaseRef.current = 'playing';
          setPhase('playing');
        }
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && (phaseRef.current === 'title' || phaseRef.current === 'gameover')) {
        if (e.repeat) return;
        e.preventDefault();
        resetRun('playing');
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.repeat && phaseRef.current !== 'title') {
        e.preventDefault();
        resetRun('playing');
        return;
      }
      const s = simRef.current;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'shift') {
        e.preventDefault();
        if (!s.turbo) {
          s.turbo = true;
          setHud((h) => ({ ...h, turbo: true }));
        }
        return;
      }

      const lastPlanned = s.dirQueue.length > 0 ? s.dirQueue[s.dirQueue.length - 1] : s.dir;
      let candidate: { x: number; y: number } | null = null;
      if (k === 'arrowup' || k === 'w') candidate = { x: 0, y: -1 };
      else if (k === 'arrowdown' || k === 's') candidate = { x: 0, y: 1 };
      else if (k === 'arrowleft' || k === 'a') candidate = { x: -1, y: 0 };
      else if (k === 'arrowright' || k === 'd') candidate = { x: 1, y: 0 };

      if (candidate) {
        e.preventDefault();
        if (
          s.dirQueue.length < 2 &&
          (candidate.x !== -lastPlanned.x || candidate.y !== -lastPlanned.y) &&
          (candidate.x !== lastPlanned.x || candidate.y !== lastPlanned.y)
        ) {
          s.dirQueue.push(candidate);
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Shift') {
        simRef.current.turbo = false;
        setHud((h) => ({ ...h, turbo: false }));
      }
    };
    const onBlur = () => {
      simRef.current.turbo = false;
      setHud((h) => (h.turbo ? { ...h, turbo: false } : h));
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent || parent.clientWidth <= 0 || parent.clientHeight <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(parent.clientWidth * dpr);
      canvas.height = Math.floor(parent.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = canvas.clientWidth || 840;
      const h = canvas.clientHeight || 520;
      const s = simRef.current;

      if (phaseRef.current === 'playing') {
        const stepInterval = s.turbo ? 0.055 : Math.max(0.075, 0.12 - s.snake.length * 0.0012);
        s.acc += dt;
        while (s.acc >= stepInterval) {
          s.acc -= stepInterval;
          if (s.dirQueue.length > 0) {
            s.dir = s.dirQueue.shift()!;
          }
          const head = s.snake[0];
          const nx = (head.x + s.dir.x + COLS) % COLS;
          const ny = (head.y + s.dir.y + ROWS) % ROWS;
          const willEat = Boolean(s.food && nx === s.food.x && ny === s.food.y);

          // Self-collision check (tail moves out of the way unless growing)
          const checkLimit = willEat ? s.snake.length : s.snake.length - 1;
          if (s.snake.slice(1, checkLimit).some((seg) => seg.x === nx && seg.y === ny)) {
            setFinalScore(s.score);
            phaseRef.current = 'gameover';
            setPhase('gameover');
            soundFx.gameOver();
            callbacksRef.current.onScoreChange(s.score);
            callbacksRef.current.onRunEnd(s.score, false);
            break;
          }

          s.snake.unshift({ x: nx, y: ny });
          if (willEat && s.food) {
            const pts = (s.food.gold ? 60 : 20) * (s.turbo ? 2 : 1);
            s.score += pts;
            const nextFood = spawnFood(s.snake);
            s.food = nextFood;
            setHud({ score: s.score, length: s.snake.length, turbo: s.turbo });
            callbacksRef.current.onScoreChange(s.score);
            if (!nextFood) {
              setBoardCleared(true);
              setFinalScore(s.score);
              phaseRef.current = 'gameover';
              setPhase('gameover');
              soundFx.victory();
              callbacksRef.current.onRunEnd(s.score, true);
              break;
            }
            soundFx.score();
          } else {
            s.snake.pop();
          }
        }
      }

      // Draw centered arena grid
      ctx.fillStyle = '#060a0d';
      ctx.fillRect(0, 0, w, h);

      const cell = Math.floor(Math.min((w - 48) / COLS, (h - 72) / ROWS));
      const boardW = cell * COLS;
      const boardH = cell * ROWS;
      const ox = Math.floor((w - boardW) / 2);
      const oy = Math.floor((h - boardH) / 2) + 12;

      ctx.fillStyle = '#0b1116';
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 2;
      ctx.fillRect(ox, oy, boardW, boardH);
      ctx.strokeRect(ox, oy, boardW, boardH);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(ox + c * cell, oy);
        ctx.lineTo(ox + c * cell, oy + boardH);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy + r * cell);
        ctx.lineTo(ox + boardW, oy + r * cell);
        ctx.stroke();
      }

      // Food orb
      if (s.food) {
        ctx.fillStyle = s.food.gold ? '#fbbf24' : '#10b981';
        ctx.beginPath();
        ctx.arc(ox + (s.food.x + 0.5) * cell, oy + (s.food.y + 0.5) * cell, cell * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }

      // Snake segments
      s.snake.forEach((seg, idx) => {
        const ratio = 1 - idx / Math.max(1, s.snake.length + 4);
        ctx.fillStyle =
          idx === 0
            ? s.turbo
              ? '#38bdf8'
              : '#fbbf24'
            : `rgba(16, 185, 129, ${0.35 + ratio * 0.65})`;
        ctx.beginPath();
        ctx.roundRect(ox + seg.x * cell + 2, oy + seg.y * cell + 2, cell - 4, cell - 4, 5);
        ctx.fill();
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[500px] bg-[#060a0d] overflow-hidden select-none">
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 p-4 flex items-center justify-between gap-2">
          <div className="hub-hud-chip rounded-xl px-3.5 py-1.5 font-mono-num text-sm font-bold text-white flex items-center gap-2.5">
            <span>Score {hud.score.toLocaleString()} · Length {hud.length}</span>
            {hud.turbo && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase text-white"
                style={{ background: 'var(--hub-cta-grad)' }}
              >
                2× TURBO
              </span>
            )}
          </div>
          <div className="text-xs text-zinc-300 bg-[#09080d]/85 border border-white/10 px-3 py-1 rounded-full">
            WASD / Arrows Steer · Hold Space = 2× Turbo · Walls Wrap
          </div>
        </div>
      )}

      {phase === 'title' && (
        <div className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-5">
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              Turbo{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Snake 360
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Wrap seamlessly across arena edges and hold Space for Turbo Boost to earn double points on every nitro orb.
            </p>
            <button
              type="button"
              data-start="true"
              onClick={() => resetRun('playing')}
              className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
            >
              Start Slither
            </button>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full" style={{ background: 'var(--hub-cta-grad)' }} />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">Paused</h3>
              <button
                type="button"
                onClick={() => {
                  phaseRef.current = 'playing';
                  setPhase('playing');
                }}
                className="w-full py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => resetRun('playing')}
                className="w-full py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
              >
                Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'gameover' && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full" style={{ background: 'var(--hub-cta-grad)' }} />
            <div className="p-6 space-y-5">
              <h3 className="font-display text-3xl text-white">
                {boardCleared ? 'Perfect Board Clear!' : 'Tail Collision'}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-black/65 rounded-xl p-3 border border-white/10">
                  <div className="text-xs text-zinc-400">Score</div>
                  <div className="font-mono-num text-xl font-bold text-[var(--hub-accent-bright)]">{finalScore.toLocaleString()}</div>
                </div>
                <div className="bg-black/65 rounded-xl p-3 border border-white/10">
                  <div className="text-xs text-zinc-400">Best</div>
                  <div className="font-mono-num text-xl font-bold text-white">{Math.max(bestScore, finalScore).toLocaleString()}</div>
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={() => resetRun('playing')}
                className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
