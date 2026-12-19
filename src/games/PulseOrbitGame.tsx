import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

interface TileNode {
  x: number;
  y: number;
  dirAngle: number; // angle from previous tile to this tile
}

const STEP_DIST = 64;
const DIRECTIONS = [0, 0, Math.PI / 2, -Math.PI / 2, 0];

export const PulseOrbitGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  autostart = false,
  isPausedExternally = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [hud, setHud] = useState({ score: 0, streak: 0, bpm: 105, lives: 3, feedback: 'Tap on tile alignment!' });
  const [finalScore, setFinalScore] = useState(0);

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const callbacksRef = useRef({ onScoreChange, onRunEnd });
  callbacksRef.current = { onScoreChange, onRunEnd };

  const simRef = useRef({
    tiles: [] as TileNode[],
    pivotIdx: 0,
    angle: Math.PI,
    angularSpeed: 3.1,
    activePlanet: 0, // 0 = fire anchor, 1 = ice anchor
    score: 0,
    streak: 0,
    lives: 3,
    camX: 0,
    camY: 0,
    feedback: 'Sync with the glowing tile!',
    feedbackColor: '#fbbf24',
    feedbackTimer: 0,
    shake: 0,
  });

  const buildTrack = () => {
    const tiles: TileNode[] = [{ x: 0, y: 0, dirAngle: 0 }];
    let lastDir = 0;
    for (let i = 1; i < 40; i++) {
      let nextDir = i < 4 ? 0 : DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      // Never double-back 180 degrees
      if (Math.abs(Math.abs(nextDir - lastDir) - Math.PI) < 0.1) nextDir = 0;
      const prev = tiles[i - 1];
      tiles.push({
        x: prev.x + Math.cos(nextDir) * STEP_DIST,
        y: prev.y + Math.sin(nextDir) * STEP_DIST,
        dirAngle: nextDir,
      });
      lastDir = nextDir;
    }
    return tiles;
  };

  const resetRun = (nextPhase: GamePhase) => {
    const s = simRef.current;
    s.tiles = buildTrack();
    s.pivotIdx = 0;
    s.angle = Math.PI;
    s.angularSpeed = 2.9;
    s.activePlanet = 0;
    s.score = 0;
    s.streak = 0;
    s.lives = 3;
    s.camX = 0;
    s.camY = 0;
    s.feedback = 'Press Space / Click when the orb crosses the gold tile';
    s.feedbackColor = '#fbbf24';
    s.feedbackTimer = 1.5;
    s.shake = 0;

    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setHud({ score: 0, streak: 0, bpm: 92, lives: 3, feedback: s.feedback });
    callbacksRef.current.onScoreChange(0);
    if (typeof document !== 'undefined') document.body.dataset.state = nextPhase;
  };

  const handleTap = () => {
    if (phaseRef.current === 'title' || phaseRef.current === 'gameover') {
      soundFx.beat(true);
      resetRun('playing');
      return;
    }
    if (phaseRef.current !== 'playing') return;

    const s = simRef.current;
    const pivot = s.tiles[s.pivotIdx];
    const nextTile = s.tiles[s.pivotIdx + 1];
    if (!pivot || !nextTile) return;

    const orbX = pivot.x + Math.cos(s.angle) * STEP_DIST;
    const orbY = pivot.y + Math.sin(s.angle) * STEP_DIST;
    const dist = Math.hypot(orbX - nextTile.x, orbY - nextTile.y);

    if (dist <= 38) {
      const perfect = dist <= 18;
      s.pivotIdx += 1;
      s.activePlanet = 1 - s.activePlanet;
      // Set angle to point back toward old pivot so orbit continues smoothly
      s.angle = Math.atan2(pivot.y - nextTile.y, pivot.x - nextTile.x);
      s.streak += 1;
      const pts = (perfect ? 25 : 15) + Math.min(35, s.streak * 2);
      s.score += pts;
      s.angularSpeed = Math.min(5.6, 2.9 + s.pivotIdx * 0.055);
      s.feedback = perfect ? `PERFECT +${pts}` : `GOOD +${pts}`;
      s.feedbackColor = perfect ? '#fbbf24' : '#38bdf8';
      s.feedbackTimer = 0.7;
      soundFx.beat(s.activePlanet === 0);

      // Extend track ahead
      while (s.tiles.length - s.pivotIdx < 24) {
        const last = s.tiles[s.tiles.length - 1];
        let dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
        if (Math.abs(Math.abs(dir - last.dirAngle) - Math.PI) < 0.1) dir = 0;
        s.tiles.push({
          x: last.x + Math.cos(dir) * STEP_DIST,
          y: last.y + Math.sin(dir) * STEP_DIST,
          dirAngle: dir,
        });
      }

      setHud({
        score: s.score,
        streak: s.streak,
        bpm: Math.round((s.angularSpeed / Math.PI) * 60),
        lives: s.lives,
        feedback: s.feedback,
      });
      callbacksRef.current.onScoreChange(s.score);
    } else {
      s.lives -= 1;
      s.streak = 0;
      s.shake = 0.55;
      s.feedback = s.lives > 0 ? `MISSED! ${s.lives} Shields Left` : 'ORBIT BROKEN';
      s.feedbackColor = '#ef4444';
      s.feedbackTimer = 0.8;
      soundFx.hit();
      setHud((h) => ({ ...h, streak: 0, lives: s.lives, feedback: s.feedback }));

      if (s.lives <= 0) {
        setFinalScore(s.score);
        phaseRef.current = 'gameover';
        setPhase('gameover');
        soundFx.gameOver();
        callbacksRef.current.onRunEnd(s.score, false);
      }
    }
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
    const onKey = (e: KeyboardEvent) => {
      if (pausedExternallyRef.current || e.repeat) return;
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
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
      if (e.key.toLowerCase() === 'r' && phaseRef.current !== 'title') {
        e.preventDefault();
        soundFx.beat(true);
        resetRun('playing');
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'j' || e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (simRef.current.tiles.length === 0) {
      simRef.current.tiles = buildTrack();
    }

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
      const w = canvas.clientWidth || 960;
      const h = canvas.clientHeight || 540;
      const s = simRef.current;

      if (phaseRef.current === 'playing' || phaseRef.current === 'title') {
        s.angle += s.angularSpeed * dt;
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 2.5);
        if (s.feedbackTimer > 0) s.feedbackTimer -= dt;
      }

      const pivot = s.tiles[s.pivotIdx] ?? { x: 0, y: 0, dirAngle: 0 };
      s.camX += (pivot.x - s.camX) * Math.min(1, dt * 7);
      s.camY += (pivot.y - s.camY) * Math.min(1, dt * 7);

      ctx.save();
      ctx.fillStyle = '#060813';
      ctx.fillRect(0, 0, w, h);

      // Subtle starfield
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 197 - s.camX * 0.15) % w + w) % w;
        const sy = ((i * 131 - s.camY * 0.15) % h + h) % h;
        ctx.fillRect(sx, sy, 2, 2);
      }

      if (s.shake > 0) {
        const mag = s.shake * s.shake * 12;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      ctx.translate(w / 2 - s.camX, h / 2 - s.camY);

      // Draw track tiles
      const startTile = Math.max(0, s.pivotIdx - 6);
      const endTile = Math.min(s.tiles.length, s.pivotIdx + 18);
      for (let i = startTile; i < endTile; i++) {
        const t = s.tiles[i];
        const isNext = i === s.pivotIdx + 1;
        const isPast = i < s.pivotIdx;

        ctx.fillStyle = isNext ? 'rgba(251, 191, 36, 0.35)' : isPast ? 'rgba(148, 163, 184, 0.12)' : 'rgba(56, 189, 248, 0.16)';
        ctx.strokeStyle = isNext ? '#fbbf24' : isPast ? 'rgba(148,163,184,0.2)' : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = isNext ? 3 : 1.5;
        ctx.beginPath();
        ctx.roundRect(t.x - 24, t.y - 24, 48, 48, 8);
        ctx.fill();
        ctx.stroke();
      }

      // Orbit ring guide
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, STEP_DIST, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting planet
      const orbX = pivot.x + Math.cos(s.angle) * STEP_DIST;
      const orbY = pivot.y + Math.sin(s.angle) * STEP_DIST;

      // Energy ribbon
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(orbX, orbY);
      ctx.stroke();

      // Draw fire & ice orbs
      const anchorColor = s.activePlanet === 0 ? '#f97316' : '#38bdf8';
      const orbitColor = s.activePlanet === 0 ? '#38bdf8' : '#f97316';

      ctx.fillStyle = anchorColor;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = orbitColor;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(orbX - 4, orbY - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();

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
      className="relative w-full h-full min-h-[500px] bg-[#060813] overflow-hidden select-none"
      onMouseDown={() => {
        if (phase === 'playing') handleTap();
      }}
    >
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="hub-hud-chip rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">Rhythm Score</div>
              <div className="font-mono-num text-2xl font-bold text-white">{hud.score.toLocaleString()}</div>
              <div className="text-xs text-[#ff9238] font-mono-num">Streak {hud.streak} · {hud.bpm} BPM</div>
            </div>

            <div className="hub-hud-chip rounded-xl px-3.5 py-2 text-right">
              <div className="flex items-center justify-end gap-1.5 mb-1">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold mr-1">Shields</span>
                {[0, 1, 2].map((idx) => (
                  <span
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full border ${
                      idx < hud.lives ? 'bg-gradient-to-br from-[#ff1e2d] to-[#ff6a00] border-[#ff9238]' : 'bg-zinc-900 border-zinc-700'
                    }`}
                  />
                ))}
              </div>
              <div className="text-sm font-bold text-[#ff9238]">{hud.feedback}</div>
            </div>
          </div>

          <div className="flex justify-center">
            <span className="text-xs text-zinc-300 bg-[#09080d]/85 border border-white/10 px-3.5 py-1 rounded-full">
              Tap Space / Click when the orbiting sphere aligns over the glowing gold tile
            </span>
          </div>
        </div>
      )}

      {phase === 'title' && (
        <div
          className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center p-6 text-center"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="max-w-md space-y-5">
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              Pulse{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Orbit
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Lock your twin fire and ice planets onto the cosmic rhythm track. Tap right as the orbiting planet crosses the glowing gold tile.
            </p>
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.stopPropagation();
                resetRun('playing');
              }}
              className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
            >
              Start Orbit
            </button>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div
          className="absolute inset-0 bg-black/75 flex items-center justify-center p-6"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">Orbit Paused</h3>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  phaseRef.current = 'playing';
                  setPhase('playing');
                }}
                className="w-full py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  resetRun('playing');
                }}
                className="w-full py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
              >
                Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'gameover' && (
        <div
          className="absolute inset-0 bg-black/80 flex items-center justify-center p-6"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-5">
              <h3 className="font-display text-3xl text-white">Orbit Broken</h3>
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
                onClick={(e) => {
                  e.stopPropagation();
                  resetRun('playing');
                }}
                className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Retry Track
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
