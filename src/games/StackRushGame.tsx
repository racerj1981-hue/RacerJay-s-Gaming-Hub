import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameLevelProgress } from '../types';
import {
  ActivePiece,
  BOARD_COLS,
  BOARD_ROWS,
  StackBoard,
  TETROMINO_STYLES,
  TetrominoType,
  computeGhostY,
  createEmptyBoard,
  createShuffledBag,
  getGravityIntervalSec,
  getLevelFromLines,
  getPieceCells,
  getPreviewCells,
  isValidPiecePosition,
  lockPieceAndEvaluate,
  spawnPiece,
  tryMovePiece,
  tryRotatePiece,
} from '../utils/stackRushLogic';
import { Pause, Play, RotateCcw } from 'lucide-react';

interface StackRushGameProps {
  onScoreChange?: (score: number) => void;
  onRunEnd?: (score: number) => void;
  onLevelProgress?: (progress: GameLevelProgress) => void;
  soundEnabled: boolean;
  bestScore?: number;
  autostart?: boolean;
}

type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FlashRow {
  row: number;
  timer: number;
}

interface HudSnapshot {
  score: number;
  lines: number;
  level: number;
  combo: number;
  best: number;
  hold: TetrominoType | null;
  holdLocked: boolean;
  nextQueue: TetrominoType[];
  callout: string | null;
}

const CELL_SIZE = 32;
const BOARD_PADDING = 14;
const CANVAS_W = BOARD_COLS * CELL_SIZE + BOARD_PADDING * 2;
const CANVAS_H = BOARD_ROWS * CELL_SIZE + BOARD_PADDING * 2;
const LOCK_DELAY_SEC = 0.45;
const MAX_LOCK_RESETS = 12;
const DAS_DELAY_SEC = 0.145;
const ARR_INTERVAL_SEC = 0.042;
const PARTICLE_POOL_SIZE = 160;

function createAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    return new AudioCtor();
  } catch {
    return null;
  }
}

const PiecePreviewGrid: React.FC<{ type: TetrominoType | null; dimmed?: boolean; size?: number }> = ({
  type,
  dimmed = false,
  size = 15,
}) => {
  if (!type) {
    return (
      <div className="flex h-12 items-center justify-center text-[10px] font-bold uppercase tracking-widest text-zinc-600">
        Empty
      </div>
    );
  }
  const cells = getPreviewCells(type);
  const style = TETROMINO_STYLES[type];
  const minX = Math.min(...cells.map(([x]) => x));
  const maxX = Math.max(...cells.map(([x]) => x));
  const minY = Math.min(...cells.map(([, y]) => y));
  const maxY = Math.max(...cells.map(([, y]) => y));
  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;

  return (
    <div
      className={`relative mx-auto my-auto transition-opacity ${dimmed ? 'opacity-40' : 'opacity-100'}`}
      style={{ width: cols * size, height: rows * size }}
    >
      {cells.map(([x, y], idx) => (
        <div
          key={idx}
          className="absolute rounded-[3px] border border-white/25"
          style={{
            left: (x - minX) * size,
            top: (y - minY) * size,
            width: size - 2,
            height: size - 2,
            backgroundColor: style.fill,
            boxShadow: `inset 0 2px 0 ${style.highlight}, 0 0 8px ${style.glow}`,
          }}
        />
      ))}
    </div>
  );
};

export const StackRushGame: React.FC<StackRushGameProps> = ({
  onScoreChange,
  onRunEnd,
  onLevelProgress,
  soundEnabled,
  bestScore = 0,
  autostart = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    lines: 0,
    level: 1,
    combo: 0,
    best: bestScore,
    hold: null,
    holdLocked: false,
    nextQueue: ['I', 'T', 'L'],
    callout: null,
  });

  const phaseRef = useRef<GamePhase>('title');
  const soundEnabledRef = useRef(soundEnabled);
  const bestScoreRef = useRef(bestScore);
  const onScoreChangeRef = useRef(onScoreChange);
  const onRunEndRef = useRef(onRunEnd);
  const onLevelProgressRef = useRef(onLevelProgress);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    bestScoreRef.current = Math.max(bestScoreRef.current, bestScore);
  }, [bestScore]);
  useEffect(() => {
    onScoreChangeRef.current = onScoreChange;
    onRunEndRef.current = onRunEnd;
    onLevelProgressRef.current = onLevelProgress;
  }, [onScoreChange, onRunEnd, onLevelProgress]);

  useEffect(() => {
    document.body.dataset.state = phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [phase]);

  const engineRef = useRef({
    board: createEmptyBoard() as StackBoard,
    active: null as ActivePiece | null,
    bag: [] as TetrominoType[],
    hold: null as TetrominoType | null,
    holdLocked: false,
    score: 0,
    lines: 0,
    level: 1,
    combo: 0,
    backToBack: false,
    gravityTimer: 0,
    lockTimer: 0,
    lockResets: 0,
    shakeTime: 0,
    shakeMag: 0,
    calloutText: null as string | null,
    calloutTimer: 0,
    flashRows: [] as FlashRow[],
    particles: Array.from({ length: PARTICLE_POOL_SIZE }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#ff6a00',
      life: 0,
      maxLife: 0.4,
    })),
    keys: new Set<string>(),
    dasDir: 0 as -1 | 0 | 1,
    dasTimer: 0,
    arrTimer: 0,
    softDropTimer: 0,
    demoTime: 0,
  });

  const playTone = useCallback(
    (freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, endFreq?: number) => {
      if (!soundEnabledRef.current) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = createAudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    },
    []
  );

  const spawnParticles = useCallback((px: number, py: number, color: string, count: number, spread = 160) => {
    const pool = engineRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i += 1) {
      const p = pool[i];
      if (!p.active) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 45 + Math.random() * spread;
        p.active = true;
        p.x = px;
        p.y = py;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 40;
        p.size = 2.5 + Math.random() * 3.5;
        p.color = color;
        p.maxLife = 0.28 + Math.random() * 0.26;
        p.life = p.maxLife;
        spawned += 1;
      }
    }
  }, []);

  const ensureBag = useCallback(() => {
    const st = engineRef.current;
    while (st.bag.length < 7) {
      st.bag.push(...createShuffledBag());
    }
  }, []);

  const syncHud = useCallback(() => {
    const st = engineRef.current;
    const best = Math.max(bestScoreRef.current, st.score);
    bestScoreRef.current = best;
    setHud({
      score: st.score,
      lines: st.lines,
      level: st.level,
      combo: st.combo,
      best,
      hold: st.hold,
      holdLocked: st.holdLocked,
      nextQueue: st.bag.slice(0, 3),
      callout: st.calloutTimer > 0 ? st.calloutText : null,
    });
  }, []);

  const finishGame = useCallback(() => {
    const st = engineRef.current;
    phaseRef.current = 'gameover';
    setPhase('gameover');
    st.keys.clear();
    st.dasDir = 0;
    playTone(210, 0.35, 'sawtooth', 0.09, 65);
    onScoreChangeRef.current?.(st.score);
    onRunEndRef.current?.(st.score);
    syncHud();
  }, [playTone, syncHud]);

  const spawnNextPiece = useCallback(() => {
    const st = engineRef.current;
    ensureBag();
    const nextType = st.bag.shift() ?? 'T';
    ensureBag();
    const piece = spawnPiece(nextType);
    st.active = piece;
    st.gravityTimer = 0;
    st.lockTimer = 0;
    st.lockResets = 0;
    st.holdLocked = false;
    if (!isValidPiecePosition(st.board, piece)) {
      finishGame();
      return;
    }
    syncHud();
  }, [ensureBag, finishGame, syncHud]);

  const lockActivePiece = useCallback(() => {
    const st = engineRef.current;
    if (!st.active) return;

    const lockedPiece = st.active;
    const prevLevel = st.level;
    const result = lockPieceAndEvaluate(st.board, lockedPiece, st.level, st.combo, st.backToBack);

    st.board = result.board;
    st.combo = result.nextCombo;
    st.backToBack = result.nextBackToBack;

    if (result.clearedRows.length > 0) {
      st.lines += result.clearedRows.length;
      st.level = getLevelFromLines(st.lines);
      st.score += result.pointsEarned;
      for (const r of result.clearedRows) {
        st.flashRows.push({ row: r, timer: 0.24 });
        for (let c = 0; c < BOARD_COLS; c += 1) {
          const px = BOARD_PADDING + c * CELL_SIZE + CELL_SIZE * 0.5;
          const py = BOARD_PADDING + r * CELL_SIZE + CELL_SIZE * 0.5;
          spawnParticles(
            px,
            py,
            result.clearedRows.length >= 4 ? '#facc15' : '#ff8a2b',
            result.clearedRows.length >= 4 ? 5 : 3,
            190
          );
        }
      }

      if (result.callout) {
        st.calloutText = result.callout;
        st.calloutTimer = 1.25;
      }

      st.shakeMag = result.clearedRows.length >= 4 ? 8 : 4;
      st.shakeTime = result.clearedRows.length >= 4 ? 0.22 : 0.12;

      const baseFreq = 320 + result.clearedRows.length * 110;
      playTone(baseFreq, 0.16, 'triangle', 0.1, baseFreq * 1.45);
      if (st.level > prevLevel) {
        playTone(640, 0.22, 'sine', 0.09, 980);
        onLevelProgressRef.current?.({
          unlockedLevel: st.level,
          currentLevel: st.level,
          highestLevel: st.level,
          label: 'Level',
        });
      }
      onScoreChangeRef.current?.(st.score);
    } else {
      playTone(135, 0.06, 'sine', 0.055, 90);
    }

    if (result.toppedOut) {
      st.active = null;
      finishGame();
      return;
    }

    spawnNextPiece();
  }, [finishGame, playTone, spawnNextPiece, spawnParticles]);

  const startGame = useCallback(() => {
    const st = engineRef.current;
    st.board = createEmptyBoard();
    st.bag = [...createShuffledBag(), ...createShuffledBag()];
    st.hold = null;
    st.holdLocked = false;
    st.score = 0;
    st.lines = 0;
    st.level = 1;
    st.combo = 0;
    st.backToBack = false;
    st.gravityTimer = 0;
    st.lockTimer = 0;
    st.lockResets = 0;
    st.shakeTime = 0;
    st.shakeMag = 0;
    st.calloutText = null;
    st.calloutTimer = 0;
    st.flashRows = [];
    st.keys.clear();
    st.dasDir = 0;
    st.dasTimer = 0;
    st.arrTimer = 0;
    for (const p of st.particles) p.active = false;

    phaseRef.current = 'playing';
    setPhase('playing');
    onLevelProgressRef.current?.({
      unlockedLevel: 1,
      currentLevel: 1,
      highestLevel: 1,
      label: 'Level',
    });
    playTone(440, 0.12, 'triangle', 0.08, 660);
    spawnNextPiece();
  }, [playTone, spawnNextPiece]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      phaseRef.current = 'paused';
      setPhase('paused');
      engineRef.current.keys.clear();
      engineRef.current.dasDir = 0;
    } else if (phaseRef.current === 'paused') {
      phaseRef.current = 'playing';
      setPhase('playing');
    }
  }, []);

  const performMove = useCallback(
    (dx: number, dy: number): boolean => {
      const st = engineRef.current;
      if (!st.active) return false;
      const moved = tryMovePiece(st.board, st.active, dx, dy);
      if (!moved) return false;
      st.active = moved;
      if (dx !== 0) {
        if (st.lockTimer > 0 && st.lockResets < MAX_LOCK_RESETS) {
          st.lockTimer = 0;
          st.lockResets += 1;
        }
        playTone(250, 0.03, 'triangle', 0.035);
      } else if (dy > 0) {
        st.score += 1;
        st.gravityTimer = 0;
        onScoreChangeRef.current?.(st.score);
        syncHud();
      }
      return true;
    },
    [playTone, syncHud]
  );

  const performRotate = useCallback(
    (dir: 1 | -1) => {
      const st = engineRef.current;
      if (!st.active) return;
      const rotated = tryRotatePiece(st.board, st.active, dir);
      if (!rotated) return;
      st.active = rotated;
      if (st.lockTimer > 0 && st.lockResets < MAX_LOCK_RESETS) {
        st.lockTimer = 0;
        st.lockResets += 1;
      }
      playTone(390, 0.045, 'sine', 0.05, 510);
    },
    [playTone]
  );

  const performHardDrop = useCallback(() => {
    const st = engineRef.current;
    if (!st.active) return;
    const ghostY = computeGhostY(st.board, st.active);
    const distance = Math.max(0, ghostY - st.active.y);
    st.active = { ...st.active, y: ghostY };
    if (distance > 0) {
      st.score += distance * 2;
      onScoreChangeRef.current?.(st.score);
    }

    const style = TETROMINO_STYLES[st.active.type];
    for (const [cx, cy] of getPieceCells(st.active)) {
      if (cy >= 0) {
        spawnParticles(
          BOARD_PADDING + cx * CELL_SIZE + CELL_SIZE * 0.5,
          BOARD_PADDING + cy * CELL_SIZE + CELL_SIZE * 0.8,
          style.highlight,
          3,
          100
        );
      }
    }
    st.shakeMag = Math.max(st.shakeMag, 3.2);
    st.shakeTime = Math.max(st.shakeTime, 0.09);
    playTone(150, 0.08, 'square', 0.07, 62);
    lockActivePiece();
  }, [lockActivePiece, playTone, spawnParticles]);

  const performHold = useCallback(() => {
    const st = engineRef.current;
    if (!st.active || st.holdLocked) return;
    const currentType = st.active.type;
    if (st.hold === null) {
      st.hold = currentType;
      st.holdLocked = true;
      ensureBag();
      const nextType = st.bag.shift() ?? 'I';
      ensureBag();
      st.active = spawnPiece(nextType);
    } else {
      const swapType = st.hold;
      st.hold = currentType;
      st.holdLocked = true;
      st.active = spawnPiece(swapType);
    }
    st.gravityTimer = 0;
    st.lockTimer = 0;
    st.lockResets = 0;
    playTone(520, 0.06, 'triangle', 0.055, 680);
    syncHud();
  }, [ensureBag, playTone, syncHud]);

  // Autostart support
  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (autostart || params?.get('autostart') === '1') {
      startGame();
    }
  }, [autostart, startGame]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key;
      const lower = key.toLowerCase();
      const controlKeys = [
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        ' ',
        'Spacebar',
      ];
      if (controlKeys.includes(key)) {
        e.preventDefault();
      }

      if (phaseRef.current === 'title' || phaseRef.current === 'gameover') {
        if (key === 'Enter' || key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (lower === 'p' || key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }

      if (phaseRef.current !== 'playing') return;

      const st = engineRef.current;
      if (e.repeat) return;

      if (key === 'ArrowLeft' || lower === 'a') {
        st.keys.add('left');
        st.dasDir = -1;
        st.dasTimer = 0;
        st.arrTimer = 0;
        performMove(-1, 0);
      } else if (key === 'ArrowRight' || lower === 'd') {
        st.keys.add('right');
        st.dasDir = 1;
        st.dasTimer = 0;
        st.arrTimer = 0;
        performMove(1, 0);
      } else if (key === 'ArrowDown' || lower === 's') {
        st.keys.add('down');
        st.softDropTimer = 0;
        performMove(0, 1);
      } else if (key === 'ArrowUp' || lower === 'w' || lower === 'x') {
        performRotate(1);
      } else if (lower === 'z') {
        performRotate(-1);
      } else if (key === ' ') {
        performHardDrop();
      } else if (lower === 'c' || key === 'Shift') {
        performHold();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const st = engineRef.current;
      const key = e.key;
      const lower = key.toLowerCase();
      if (key === 'ArrowLeft' || lower === 'a') {
        st.keys.delete('left');
        st.dasDir = st.keys.has('right') ? 1 : 0;
        st.dasTimer = 0;
      } else if (key === 'ArrowRight' || lower === 'd') {
        st.keys.delete('right');
        st.dasDir = st.keys.has('left') ? -1 : 0;
        st.dasTimer = 0;
      } else if (key === 'ArrowDown' || lower === 's') {
        st.keys.delete('down');
      }
    };

    const clearInputs = () => {
      const st = engineRef.current;
      st.keys.clear();
      st.dasDir = 0;
      st.dasTimer = 0;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [performHardDrop, performHold, performMove, performRotate, startGame, togglePause]);

  // Main 60fps simulation & render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const drawBlock = (
      ctx: CanvasRenderingContext2D,
      col: number,
      row: number,
      type: TetrominoType,
      alpha = 1
    ) => {
      if (row < 0) return;
      const style = TETROMINO_STYLES[type];
      const x = BOARD_PADDING + col * CELL_SIZE;
      const y = BOARD_PADDING + row * CELL_SIZE;
      const inset = 1.5;
      const s = CELL_SIZE - inset * 2;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = style.fill;
      ctx.fillRect(x + inset, y + inset, s, s);

      // Top & left specular facet
      ctx.fillStyle = style.highlight;
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillRect(x + inset, y + inset, s, 3.5);
      ctx.fillRect(x + inset, y + inset, 3, s);

      // Bottom-right depth bevel
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.globalAlpha = alpha;
      ctx.fillRect(x + inset, y + inset + s - 4, s, 4);
      ctx.fillRect(x + inset + s - 3.5, y + inset, 3.5, s);

      // Inner crystal core
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + inset + 5, y + inset + 5, s - 10, s - 10);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + inset + 0.5, y + inset + 0.5, s - 1, s - 1);
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const st = engineRef.current;
      st.demoTime += dt;

      if (phaseRef.current === 'playing' && st.active) {
        // Horizontal DAS / ARR
        if (st.dasDir !== 0) {
          st.dasTimer += dt;
          if (st.dasTimer >= DAS_DELAY_SEC) {
            st.arrTimer += dt;
            while (st.arrTimer >= ARR_INTERVAL_SEC) {
              st.arrTimer -= ARR_INTERVAL_SEC;
              if (!performMove(st.dasDir, 0)) break;
            }
          }
        }

        // Soft drop repeat
        if (st.keys.has('down')) {
          st.softDropTimer += dt;
          if (st.softDropTimer >= 0.045) {
            st.softDropTimer = 0;
            performMove(0, 1);
          }
        }

        // Gravity
        const gravityInterval = getGravityIntervalSec(st.level);
        st.gravityTimer += dt;
        while (st.gravityTimer >= gravityInterval && st.active) {
          st.gravityTimer -= gravityInterval;
          const dropped = tryMovePiece(st.board, st.active, 0, 1);
          if (dropped) {
            st.active = dropped;
          } else {
            break;
          }
        }

        // Lock delay if resting on surface
        if (st.active && !tryMovePiece(st.board, st.active, 0, 1)) {
          st.lockTimer += dt;
          if (st.lockTimer >= LOCK_DELAY_SEC) {
            lockActivePiece();
          }
        } else {
          st.lockTimer = 0;
        }
      }

      // Update VFX
      if (st.shakeTime > 0) {
        st.shakeTime = Math.max(0, st.shakeTime - dt);
      }
      if (st.calloutTimer > 0) {
        st.calloutTimer = Math.max(0, st.calloutTimer - dt);
        if (st.calloutTimer === 0) {
          setHud((prev) => (prev.callout ? { ...prev, callout: null } : prev));
        }
      }
      for (let i = st.flashRows.length - 1; i >= 0; i -= 1) {
        st.flashRows[i].timer -= dt;
        if (st.flashRows[i].timer <= 0) {
          st.flashRows.splice(i, 1);
        }
      }
      for (const p of st.particles) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // Draw Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          // Shake offset
          if (st.shakeTime > 0) {
            const ox = (Math.random() - 0.5) * 2 * st.shakeMag;
            const oy = (Math.random() - 0.5) * 2 * st.shakeMag;
            ctx.translate(ox, oy);
          }

          // Background gradient well
          const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
          bg.addColorStop(0, '#0a0b11');
          bg.addColorStop(1, '#12131d');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

          // Well border
          ctx.strokeStyle = 'rgba(255, 138, 43, 0.28)';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            BOARD_PADDING - 2,
            BOARD_PADDING - 2,
            BOARD_COLS * CELL_SIZE + 4,
            BOARD_ROWS * CELL_SIZE + 4
          );

          // Subtle grid lines
          ctx.strokeStyle = 'rgba(255,255,255,0.045)';
          ctx.lineWidth = 1;
          for (let c = 1; c < BOARD_COLS; c += 1) {
            const gx = BOARD_PADDING + c * CELL_SIZE + 0.5;
            ctx.beginPath();
            ctx.moveTo(gx, BOARD_PADDING);
            ctx.lineTo(gx, BOARD_PADDING + BOARD_ROWS * CELL_SIZE);
            ctx.stroke();
          }
          for (let r = 1; r < BOARD_ROWS; r += 1) {
            const gy = BOARD_PADDING + r * CELL_SIZE + 0.5;
            ctx.beginPath();
            ctx.moveTo(BOARD_PADDING, gy);
            ctx.lineTo(BOARD_PADDING + BOARD_COLS * CELL_SIZE, gy);
            ctx.stroke();
          }

          if (phaseRef.current === 'title') {
            // Live animated decorative falling mosaic behind title overlay
            const demoColors: TetrominoType[] = ['I', 'T', 'L', 'S', 'O', 'J', 'Z'];
            for (let r = 14; r < BOARD_ROWS; r += 1) {
              for (let c = 0; c < BOARD_COLS; c += 1) {
                const hash = (r * 7 + c * 3) % 11;
                if (hash < 7 && !(r === 14 && c % 2 === 0)) {
                  drawBlock(ctx, c, r, demoColors[hash], 0.36);
                }
              }
            }
            const fallRow = Math.floor((st.demoTime * 2.2) % 14);
            const demoPiece: ActivePiece = { type: 'T', rotation: Math.floor(st.demoTime) % 4, x: 3, y: fallRow };
            for (const [cx, cy] of getPieceCells(demoPiece)) {
              drawBlock(ctx, cx, cy, 'T', 0.65);
            }
          } else {
            // Locked board blocks
            for (let r = 0; r < BOARD_ROWS; r += 1) {
              for (let c = 0; c < BOARD_COLS; c += 1) {
                const cell = st.board[r][c];
                if (cell) {
                  drawBlock(ctx, c, r, cell, 1);
                }
              }
            }

            // Active piece & ghost
            if (st.active) {
              const ghostY = computeGhostY(st.board, st.active);
              const style = TETROMINO_STYLES[st.active.type];
              const ghostPiece: ActivePiece = { ...st.active, y: ghostY };
              for (const [gx, gy] of getPieceCells(ghostPiece)) {
                if (gy < 0) continue;
                const px = BOARD_PADDING + gx * CELL_SIZE + 2;
                const py = BOARD_PADDING + gy * CELL_SIZE + 2;
                ctx.save();
                ctx.strokeStyle = style.fill;
                ctx.fillStyle = style.glow.replace('0.55', '0.13');
                ctx.lineWidth = 1.6;
                ctx.fillRect(px, py, CELL_SIZE - 4, CELL_SIZE - 4);
                ctx.strokeRect(px, py, CELL_SIZE - 4, CELL_SIZE - 4);
                ctx.restore();
              }

              // Active cells
              const lockFlash = st.lockTimer > 0 ? 0.85 + Math.sin(now * 0.03) * 0.15 : 1;
              for (const [cx, cy] of getPieceCells(st.active)) {
                drawBlock(ctx, cx, cy, st.active.type, lockFlash);
              }
            }

            // Line clear flash bars
            for (const f of st.flashRows) {
              const alpha = Math.max(0, f.timer / 0.24);
              ctx.fillStyle = `rgba(255, 240, 180, ${alpha * 0.85})`;
              ctx.fillRect(
                BOARD_PADDING,
                BOARD_PADDING + f.row * CELL_SIZE,
                BOARD_COLS * CELL_SIZE,
                CELL_SIZE
              );
            }
          }

          // Particles
          for (const p of st.particles) {
            if (!p.active) continue;
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = alpha;
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [lockActivePiece, performMove]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#07080d] p-3 select-none">
      <div className="flex max-h-full items-stretch gap-4">
        {/* Main Playfield Well */}
        <div className="relative flex items-center justify-center rounded-2xl border border-white/10 bg-[#0b0c12] shadow-2xl">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="block max-h-[calc(100vh-120px)] w-auto rounded-2xl"
          />

          {/* Floating Line-Clear Callout */}
          {hud.callout && phase === 'playing' && (
            <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center">
              <div className="rounded-lg border border-amber-400/50 bg-[#12131d]/90 px-3.5 py-1.5 text-sm font-black uppercase tracking-wider text-amber-300 shadow-lg">
                {hud.callout}
              </div>
            </div>
          )}

          {/* Title Overlay */}
          {phase === 'title' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/55 px-6 text-center">
              <svg
                viewBox="0 0 280 86"
                className="mb-3 h-20 w-64 drop-shadow-[0_6px_18px_rgba(255,106,0,0.45)]"
                aria-label="Stack Rush"
              >
                <defs>
                  <linearGradient id="stackTitleGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fde047" />
                    <stop offset="50%" stopColor="#ff7a18" />
                    <stop offset="100%" stopColor="#fb7185" />
                  </linearGradient>
                </defs>
                <rect x="20" y="10" width="14" height="14" rx="2.5" fill="#06b6d4" />
                <rect x="37" y="10" width="14" height="14" rx="2.5" fill="#a855f7" />
                <rect x="246" y="10" width="14" height="14" rx="2.5" fill="#10b981" />
                <text
                  x="140"
                  y="44"
                  textAnchor="middle"
                  fill="url(#stackTitleGrad)"
                  fontFamily="system-ui, sans-serif"
                  fontWeight="900"
                  fontSize="34"
                  letterSpacing="3"
                >
                  STACK
                </text>
                <text
                  x="140"
                  y="74"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontFamily="system-ui, sans-serif"
                  fontWeight="900"
                  fontSize="24"
                  letterSpacing="8"
                >
                  RUSH
                </text>
              </svg>

              <p className="mb-5 text-xs font-medium text-zinc-300">
                7-Bag SRS • Hold • Combo Multipliers
              </p>

              <button
                type="button"
                data-start="true"
                onClick={startGame}
                className="flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-7 py-3 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(249,115,22,0.45)] transition hover:brightness-110 active:scale-95"
              >
                <Play className="h-4 w-4 fill-current" />
                Play Stack Rush
              </button>

              <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                Press Enter or Space
              </p>
            </div>
          )}

          {/* Pause Overlay */}
          {phase === 'paused' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/70 px-6 text-center">
              <div className="mb-1 text-2xl font-black uppercase tracking-widest text-white">Paused</div>
              <div className="mb-5 text-xs text-zinc-400">Level {hud.level} • {hud.lines} Lines</div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePause}
                  className="flex cursor-pointer items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-amber-400"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Resume
                </button>
                <button
                  type="button"
                  onClick={startGame}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 transition hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {phase === 'gameover' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/80 px-6 text-center">
              <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-rose-400">
                Topped Out
              </div>
              <div className="mt-1 text-3xl font-black tabular-nums text-white">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-2 flex items-center gap-4 text-xs text-zinc-300">
                <span>Level <strong className="text-amber-300">{hud.level}</strong></span>
                <span>Lines <strong className="text-cyan-300">{hud.lines}</strong></span>
                <span>Best <strong className="text-emerald-300">{hud.best.toLocaleString()}</strong></span>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={startGame}
                className="mt-6 flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Play Again
              </button>
            </div>
          )}
        </div>

        {/* Unified Side Telemetry & Queue Dock */}
        <div className="flex w-44 flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d0f17] p-3.5 text-white">
          <div className="space-y-3">
            {/* Hold Slot */}
            <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                <span>Hold</span>
                <span className="text-zinc-500">[C]</span>
              </div>
              <div className="flex h-12 items-center justify-center">
                <PiecePreviewGrid type={hud.hold} dimmed={hud.holdLocked} size={14} />
              </div>
            </div>

            {/* Next Queue */}
            <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                Next
              </div>
              <div className="flex flex-col gap-3">
                {hud.nextQueue.map((pieceType, index) => (
                  <div
                    key={`${pieceType}-${index}`}
                    className={`flex h-11 items-center justify-center rounded-lg ${
                      index === 0 ? 'bg-white/[0.04]' : 'opacity-75'
                    }`}
                  >
                    <PiecePreviewGrid type={pieceType} size={index === 0 ? 14 : 12} />
                  </div>
                ))}
              </div>
            </div>

            {/* Score & Level Stats */}
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  Score
                </div>
                <div className="text-lg font-black tabular-nums text-amber-400">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  Level
                </div>
                <div className="text-base font-black tabular-nums text-white">{hud.level}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  Lines
                </div>
                <div className="text-base font-black tabular-nums text-cyan-300">{hud.lines}</div>
              </div>
              {hud.combo >= 2 && (
                <div className="col-span-2 rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-1 text-center text-[11px] font-black uppercase tracking-wider text-orange-300">
                  {hud.combo}x Combo Active
                </div>
              )}
            </div>
          </div>

          {/* Controls + Action */}
          <div className="space-y-2">
            {phase === 'playing' || phase === 'paused' ? (
              <button
                type="button"
                onClick={togglePause}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2 text-xs font-bold uppercase tracking-wider text-zinc-200 transition hover:bg-white/10"
              >
                {phase === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {phase === 'paused' ? 'Resume' : 'Pause'}
              </button>
            ) : null}

            <div className="rounded-xl border border-white/5 bg-black/30 px-2.5 py-2 text-[10px] leading-relaxed text-zinc-400">
              <div><strong className="text-zinc-200">←/→</strong> Move • <strong className="text-zinc-200">↑/Z</strong> Spin</div>
              <div><strong className="text-zinc-200">Space</strong> Drop • <strong className="text-zinc-200">C</strong> Hold</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
