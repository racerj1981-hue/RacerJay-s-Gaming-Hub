import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Drop {
  x: number;
  y: number;
  kind: 'multiball' | 'wide';
}

export const ApexBreakerGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  levelProgress,
  onLevelProgress,
  autostart = false,
  isPausedExternally = false,
}) => {
  const initialUnlocked = Math.max(1, levelProgress?.unlockedLevel ?? 1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [unlockedStage, setUnlockedStage] = useState(initialUnlocked);
  const [selectedStartStage, setSelectedStartStage] = useState(initialUnlocked);
  const [hud, setHud] = useState({ score: 0, lives: 3, stage: initialUnlocked });
  const [finalScore, setFinalScore] = useState(0);

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const startStageRef = useRef(initialUnlocked);
  startStageRef.current = selectedStartStage;
  const callbacksRef = useRef({ onScoreChange, onRunEnd, onLevelProgress });
  callbacksRef.current = { onScoreChange, onRunEnd, onLevelProgress };

  const simRef = useRef({
    paddleX: 480,
    paddleW: 118,
    wideTimer: 0,
    balls: [] as Ball[],
    bricks: [] as Brick[],
    drops: [] as Drop[],
    score: 0,
    lives: 3,
    stage: 1,
    keys: new Set<string>(),
    shake: 0,
    lastHud: 0,
  });

  const buildStageBricks = (stage: number, w: number) => {
    const cols = 9;
    const rows = Math.min(6, 4 + Math.floor((stage - 1) / 2));
    const marginX = 48;
    const gap = 8;
    const brickW = (w - marginX * 2 - gap * (cols - 1)) / cols;
    const brickH = 24;
    const palette = ['#f59e0b', '#fb923c', '#38bdf8', '#a855f7', '#ec4899', '#10b981'];
    const bricks: Brick[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hp = r === 0 && stage >= 2 ? 2 : 1;
        bricks.push({
          x: marginX + c * (brickW + gap),
          y: 66 + r * (brickH + gap),
          w: brickW,
          h: brickH,
          hp,
          maxHp: hp,
          color: palette[r % palette.length],
        });
      }
    }
    return bricks;
  };

  const resetRun = (nextPhase: GamePhase, forcedStage?: number) => {
    const w = canvasRef.current?.clientWidth || 920;
    const h = canvasRef.current?.clientHeight || 520;
    const stageToLoad = Math.max(1, forcedStage ?? startStageRef.current ?? 1);
    const s = simRef.current;
    s.paddleX = w / 2;
    s.paddleW = 118;
    s.wideTimer = 0;
    s.score = 0;
    s.lives = 3;
    s.stage = stageToLoad;
    s.drops = [];
    s.bricks = buildStageBricks(stageToLoad, w);
    s.balls = [{ x: w / 2, y: h - 78, vx: 210 + (stageToLoad - 1) * 14, vy: -(320 + (stageToLoad - 1) * 14) }];
    s.shake = 0;
    s.keys.clear();

    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setHud({ score: 0, lives: 3, stage: stageToLoad });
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
      simRef.current.keys.add(e.key.toLowerCase());
    };
    const onUp = (e: KeyboardEvent) => simRef.current.keys.delete(e.key.toLowerCase());
    const clear = () => simRef.current.keys.clear();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', clear);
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
      const w = canvas.clientWidth || 920;
      const h = canvas.clientHeight || 520;
      const paddleY = h - 42;
      const s = simRef.current;

      if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3);
        if (s.wideTimer > 0) {
          s.wideTimer -= dt;
          s.paddleW = s.wideTimer > 0 ? 172 : 118;
        }

        const dir =
          (s.keys.has('d') || s.keys.has('arrowright') ? 1 : 0) -
          (s.keys.has('a') || s.keys.has('arrowleft') ? 1 : 0);
        if (dir !== 0) {
          s.paddleX = Math.max(s.paddleW / 2, Math.min(w - s.paddleW / 2, s.paddleX + dir * 560 * dt));
        }

        // Update drops
        for (const drop of s.drops) {
          drop.y += 170 * dt;
          if (Math.abs(drop.y - paddleY) < 18 && Math.abs(drop.x - s.paddleX) < s.paddleW / 2 + 12) {
            drop.y = h + 99;
            soundFx.boost();
            if (drop.kind === 'wide') {
              s.wideTimer = 10;
              s.paddleW = 172;
            } else if (s.balls.length < 5) {
              const ref = s.balls[0] ?? { x: s.paddleX, y: paddleY - 16, vx: 180, vy: -320 };
              s.balls.push({ x: ref.x, y: ref.y, vx: -ref.vx || 200, vy: -Math.abs(ref.vy) });
            }
          }
        }
        s.drops = s.drops.filter((d) => d.y < h + 20);

        // Update balls
        const aliveBalls: Ball[] = [];
        for (const ball of s.balls) {
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;

          if (ball.x < 10) {
            ball.x = 10;
            ball.vx = Math.abs(ball.vx);
            soundFx.click();
          } else if (ball.x > w - 10) {
            ball.x = w - 10;
            ball.vx = -Math.abs(ball.vx);
            soundFx.click();
          }
          if (ball.y < 10) {
            ball.y = 10;
            ball.vy = Math.abs(ball.vy);
            soundFx.click();
          }

          // Paddle rebound
          if (
            ball.vy > 0 &&
            ball.y >= paddleY - 12 &&
            ball.y <= paddleY + 12 &&
            Math.abs(ball.x - s.paddleX) <= s.paddleW / 2 + 10
          ) {
            const offset = Math.max(-0.95, Math.min(0.95, (ball.x - s.paddleX) / (s.paddleW / 2)));
            const speed = Math.min(540, Math.hypot(ball.vx, ball.vy) * 1.02);
            const rawAngle = offset * 1.12;
            const angle = Math.abs(rawAngle) < 0.12 ? (rawAngle >= 0 ? 0.14 : -0.14) : rawAngle;
            ball.vx = Math.sin(angle) * speed;
            ball.vy = -Math.cos(angle) * speed;
            ball.y = paddleY - 13;
            soundFx.bounce();
          }

          // Brick hits with proper side vs top/bottom bounce axis
          for (const b of s.bricks) {
            if (b.hp <= 0) continue;
            if (ball.x + 8 > b.x && ball.x - 8 < b.x + b.w && ball.y + 8 > b.y && ball.y - 8 < b.y + b.h) {
              b.hp -= 1;
              const overlapLeft = ball.x + 8 - b.x;
              const overlapRight = b.x + b.w - (ball.x - 8);
              const overlapTop = ball.y + 8 - b.y;
              const overlapBottom = b.y + b.h - (ball.y - 8);
              const minOverlapX = Math.min(overlapLeft, overlapRight);
              const minOverlapY = Math.min(overlapTop, overlapBottom);
              if (minOverlapX < minOverlapY) {
                ball.vx = -ball.vx;
              } else {
                ball.vy = -ball.vy;
              }
              s.score += 25;
              s.shake = 0.25;
              soundFx.score();
              if (b.hp <= 0 && Math.random() < 0.16) {
                s.drops.push({
                  x: b.x + b.w / 2,
                  y: b.y + b.h / 2,
                  kind: Math.random() < 0.55 ? 'multiball' : 'wide',
                });
              }
              break;
            }
          }

          if (ball.y < h + 24) {
            aliveBalls.push(ball);
          }
        }

        s.bricks = s.bricks.filter((b) => b.hp > 0);
        s.balls = aliveBalls;

        // Stage cleared!
        if (s.bricks.length === 0) {
          const clearedStage = s.stage;
          s.stage += 1;
          s.score += 150;
          s.bricks = buildStageBricks(s.stage, w);
          s.balls = [{ x: s.paddleX, y: paddleY - 22, vx: 220 + s.stage * 18, vy: -(330 + s.stage * 18) }];
          soundFx.victory();
          setUnlockedStage((prev) => Math.max(prev, s.stage));
          setSelectedStartStage((prev) => Math.max(prev, s.stage));
          callbacksRef.current.onLevelProgress?.({
            unlockedLevel: s.stage,
            currentLevel: s.stage,
            highestLevel: s.stage,
            completedLevel: clearedStage,
            label: 'Stage',
          });
        }

        // Lost all balls
        if (s.balls.length === 0) {
          s.lives -= 1;
          soundFx.hit();
          if (s.lives <= 0) {
            setFinalScore(s.score);
            phaseRef.current = 'gameover';
            setPhase('gameover');
            soundFx.gameOver();
            callbacksRef.current.onScoreChange(s.score);
            callbacksRef.current.onRunEnd(s.score, false);
          } else {
            s.balls = [{ x: s.paddleX, y: paddleY - 22, vx: 200, vy: -320 }];
          }
        }

        if (now - s.lastHud > 160) {
          s.lastHud = now;
          setHud({ score: s.score, lives: s.lives, stage: s.stage });
          callbacksRef.current.onScoreChange(s.score);
        }
      }

      // Render
      ctx.save();
      ctx.fillStyle = '#070912';
      ctx.fillRect(0, 0, w, h);

      if (s.shake > 0) {
        const mag = s.shake * s.shake * 10;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Bricks
      for (const b of s.bricks) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 5);
        ctx.fill();
        if (b.hp > 1) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Drops
      for (const d of s.drops) {
        ctx.fillStyle = d.kind === 'multiball' ? '#fbbf24' : '#38bdf8';
        ctx.beginPath();
        ctx.roundRect(d.x - 16, d.y - 9, 32, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.kind === 'multiball' ? '+2' : 'WIDE', d.x, d.y + 4);
      }

      // Paddle
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(s.paddleX - s.paddleW / 2, paddleY - 8, s.paddleW, 16, 8);
      ctx.fill();
      ctx.stroke();

      // Balls
      for (const ball of s.balls) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(ball.x - 2, ball.y - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      className="relative w-full h-full min-h-[500px] bg-[#070912] overflow-hidden select-none"
      onMouseMove={(e) => {
        if (phase !== 'playing') return;
        const rect = e.currentTarget.getBoundingClientRect();
        const s = simRef.current;
        s.paddleX = Math.max(s.paddleW / 2, Math.min(rect.width - s.paddleW / 2, e.clientX - rect.left));
      }}
    >
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 p-4 flex items-center justify-between">
          <div className="hub-hud-chip rounded-xl px-3.5 py-1.5 font-mono-num text-sm font-bold text-white">
            Stage {hud.stage} · Score {hud.score.toLocaleString()}
          </div>
          <div className="hub-hud-chip rounded-xl px-3.5 py-1.5 font-mono-num text-sm font-bold text-[#ff8524]">
            Lives: {hud.lives}
          </div>
        </div>
      )}

      {phase === 'title' && (
        <div className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-5">
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              Apex{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Breaker
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Shatter glowing prism walls with a molten plasma sphere. Catch Wide Paddle and Multi-Ball capsules to dominate every stage.
            </p>
            {unlockedStage > 1 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Saved Stages (Unlocked up to Stage {unlockedStage})
                </div>
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-2 rounded-2xl bg-[#09080d]/85 border border-white/12">
                  {Array.from({ length: Math.min(10, unlockedStage) }, (_, idx) => idx + 1).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        setSelectedStartStage(st);
                      }}
                      className={`w-9 h-9 rounded-lg font-mono-num text-xs font-bold transition-all cursor-pointer ${
                        selectedStartStage === st
                          ? 'hub-crimson-cta'
                          : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              data-start="true"
              onClick={() => resetRun('playing', selectedStartStage)}
              className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
            >
              {selectedStartStage > 1 ? `Launch Stage ${selectedStartStage}` : 'Launch Ball'}
            </button>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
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
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-5">
              <h3 className="font-display text-3xl text-white">Fortress Held</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-black/65 rounded-xl p-3 border border-white/10">
                  <div className="text-xs text-zinc-400">Score</div>
                  <div className="font-mono-num text-xl font-bold text-[#ff8524]">{finalScore.toLocaleString()}</div>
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
