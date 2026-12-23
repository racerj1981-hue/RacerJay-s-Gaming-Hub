import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Flag, Play, RotateCcw, Sparkles } from 'lucide-react';
import { GameLevelProgress } from '../types';
import {
  GD_CEILING_TILES,
  GD_LITE_LEVELS,
  GdLiteState,
  createGdLiteState,
  placePracticeCheckpoint,
  respawnGdLite,
  stepGdLite,
} from '../utils/geometryDashLite';
import { soundFx } from '../utils/sound';

interface GeometryDashLiteCanvasProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  isFullscreen?: boolean;
  soundEnabled?: boolean;
  levelProgress?: GameLevelProgress | null;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  autoActivatedReason?: string;
  extraRightControls?: React.ReactNode;
}

const TILE_PX = 44;

export const GeometryDashLiteCanvas: React.FC<GeometryDashLiteCanvasProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  isPausedExternally = false,
  isFullscreen = false,
  soundEnabled = true,
  levelProgress,
  onLevelProgress,
  autoActivatedReason,
  extraRightControls,
}) => {
  const initialLevelIdx = Math.max(
    0,
    Math.min(GD_LITE_LEVELS.length - 1, (levelProgress?.currentLevel ?? 1) - 1)
  );
  const [levelIndex, setLevelIndex] = useState<number>(initialLevelIdx);
  const [practiceMode, setPracticeMode] = useState<boolean>(false);
  const [clearedSet, setClearedSet] = useState<Set<number>>(() => {
    const s = new Set<number>();
    for (const n of levelProgress?.completedLevels ?? []) {
      if (n >= 1 && n <= GD_LITE_LEVELS.length) s.add(n - 1);
    }
    return s;
  });
  const [hud, setHud] = useState({
    progressPct: 0,
    bestPct: 0,
    attempt: 1,
    mode: 'cube' as 'cube' | 'ship',
    won: false,
    checkpoints: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GdLiteState>(createGdLiteState(initialLevelIdx, false, 0));
  const bestByLevelRef = useRef<number[]>(GD_LITE_LEVELS.map(() => 0));
  const holdJumpRef = useRef<boolean>(false);
  const justPressedRef = useRef<boolean>(false);
  const autoCheckpointTimerRef = useRef<number>(0);

  const isPausedRef = useRef(isPausedExternally);
  isPausedRef.current = isPausedExternally;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onScoreChangeRef = useRef(onScoreChange);
  onScoreChangeRef.current = onScoreChange;
  const onRunEndRef = useRef(onRunEnd);
  onRunEndRef.current = onRunEnd;
  const onLevelProgressRef = useRef(onLevelProgress);
  onLevelProgressRef.current = onLevelProgress;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const playCue = useCallback((kind: GdLiteState['lastEvent']) => {
    if (!soundEnabledRef.current || kind === 'none') return;
    if (kind === 'jump') soundFx.tone(420, 0.055, 'triangle', 0.08);
    else if (kind === 'pad') {
      soundFx.tone(520, 0.08, 'sine', 0.12);
      soundFx.tone(760, 0.09, 'triangle', 0.1);
    } else if (kind === 'orb') {
      soundFx.tone(640, 0.075, 'sine', 0.11);
    } else if (kind === 'portal') {
      soundFx.tone(340, 0.1, 'sine', 0.12);
      soundFx.tone(680, 0.12, 'triangle', 0.12);
    } else if (kind === 'crash') {
      soundFx.tone(130, 0.16, 'sawtooth', 0.13);
    } else if (kind === 'win') {
      soundFx.victory();
    }
  }, []);

  const selectLevel = useCallback((idx: number, nextPractice?: boolean) => {
    const safeIdx = Math.max(0, Math.min(GD_LITE_LEVELS.length - 1, idx));
    const usePractice = nextPractice !== undefined ? nextPractice : stateRef.current.practiceMode;
    setLevelIndex(safeIdx);
    const savedBest = bestByLevelRef.current[safeIdx] ?? 0;
    stateRef.current = createGdLiteState(safeIdx, usePractice, savedBest);
    autoCheckpointTimerRef.current = 0;
    holdJumpRef.current = false;
    justPressedRef.current = false;
    setHud({
      progressPct: 0,
      bestPct: savedBest,
      attempt: 1,
      mode: 'cube',
      won: false,
      checkpoints: 0,
    });
    onLevelProgressRef.current?.({
      currentLevel: safeIdx + 1,
      label: 'Level',
    });
  }, []);

  const togglePractice = useCallback(() => {
    setPracticeMode((prev) => {
      const next = !prev;
      const st = stateRef.current;
      st.practiceMode = next;
      if (!next) st.checkpoints = [];
      setHud((h) => ({ ...h, checkpoints: st.checkpoints.length }));
      return next;
    });
  }, []);

  const restartLevel = useCallback(() => {
    const st = stateRef.current;
    st.checkpoints = [];
    respawnGdLite(st);
    setHud((h) => ({
      ...h,
      progressPct: 0,
      attempt: st.attempt,
      mode: st.player.mode,
      won: false,
      checkpoints: 0,
    }));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select')) return;
      if (isPausedRef.current) return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!holdJumpRef.current) justPressedRef.current = true;
        holdJumpRef.current = true;
      } else if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        restartLevel();
      } else if (e.code === 'KeyZ' && !e.repeat) {
        e.preventDefault();
        const st = stateRef.current;
        if (st.practiceMode) {
          placePracticeCheckpoint(st);
          setHud((h) => ({ ...h, checkpoints: st.checkpoints.length }));
          if (soundEnabledRef.current) soundFx.tone(720, 0.06, 'sine', 0.08);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        holdJumpRef.current = false;
      }
    };

    const onBlur = () => {
      holdJumpRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [restartLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const draw = (now: number) => {
      const parent = canvas.parentElement;
      const cssW = Math.max(parent?.clientWidth || 960, 320);
      const cssH = Math.max(parent?.clientHeight || 540, 240);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const st = stateRef.current;
      const wasWon = st.player.won;

      if (!isPausedRef.current) {
        stepGdLite(st, dt, {
          holdJump: holdJumpRef.current,
          justPressed: justPressedRef.current,
        });
        justPressedRef.current = false;

        if (st.lastEvent !== 'none') {
          playCue(st.lastEvent);
        }

        // Auto-place green diamond checkpoints every ~3s in Practice Mode when grounded
        if (st.practiceMode && !st.player.dead && !st.player.won) {
          autoCheckpointTimerRef.current += dt;
          if (autoCheckpointTimerRef.current >= 3.2 && (st.player.onGround || st.player.mode === 'ship')) {
            autoCheckpointTimerRef.current = 0;
            placePracticeCheckpoint(st);
          }
        }

        if (st.bestPct > (bestByLevelRef.current[st.levelIndex] ?? 0)) {
          bestByLevelRef.current[st.levelIndex] = st.bestPct;
          const totalPctScore = bestByLevelRef.current.reduce((a, b) => a + b, 0);
          if (totalPctScore > bestScoreRef.current) {
            onScoreChangeRef.current(totalPctScore);
          }
        }

        if (!wasWon && st.player.won) {
          const clearedIdx = st.levelIndex;
          bestByLevelRef.current[clearedIdx] = 100;
          setClearedSet((prev) => {
            const next = new Set(prev);
            next.add(clearedIdx);
            const totalPctScore = Math.max(
              bestScoreRef.current,
              bestByLevelRef.current.reduce((a, b) => a + b, 0) + next.size * 50
            );
            onScoreChangeRef.current(totalPctScore);
            onRunEndRef.current(totalPctScore);
            onLevelProgressRef.current?.({
              completedLevel: clearedIdx + 1,
              currentLevel: Math.min(GD_LITE_LEVELS.length, clearedIdx + 2),
              unlockedLevel: Math.min(GD_LITE_LEVELS.length, Math.max(clearedIdx + 2, next.size + 1)),
              highestLevel: Math.max(clearedIdx + 1, next.size),
              label: 'Level',
            });
            return next;
          });
        }
      }

      // Render Geometry Dash world
      ctx.save();
      ctx.scale(dpr, dpr);

      const level = st.level;
      const scale = Math.max(0.75, Math.min(1.25, cssH / 560));
      const tile = TILE_PX * scale;
      const floorY = cssH - Math.round(92 * scale);
      const cameraX = st.player.x - 4.2;

      const worldToScreenX = (wx: number) => (wx - cameraX) * tile;
      const worldToScreenY = (wy: number) => floorY - wy * tile;

      // Pulsing beat background gradient
      const beat = 0.5 + 0.5 * Math.sin((now / 1000) * (level.bpm / 60) * Math.PI * 2);
      const bgGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      bgGrad.addColorStop(0, level.bgTop);
      bgGrad.addColorStop(1, level.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cssW, cssH);

      // Subtle parallax geometric squares in background
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.055 + beat * 0.035).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      const bgTile = tile * 2.6;
      const bgScroll = ((cameraX * tile * 0.25) % bgTile + bgTile) % bgTile;
      for (let gx = -bgScroll; gx < cssW + bgTile; gx += bgTile) {
        for (let gy = 20; gy < floorY; gy += bgTile) {
          ctx.strokeRect(gx + 10, gy + 10, bgTile - 20, bgTile - 20);
        }
      }
      ctx.restore();

      // Ceiling rail when in Ship or inverted gravity
      const ceilY = worldToScreenY(GD_CEILING_TILES);
      if (ceilY > 0 && (st.player.mode === 'ship' || st.player.gravityDir === -1)) {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.fillRect(0, 0, cssW, ceilY);
        ctx.strokeStyle = level.accentHex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, ceilY);
        ctx.lineTo(cssW, ceilY);
        ctx.stroke();
      }

      // Ground Floor & glowing horizon seam
      ctx.fillStyle = level.floorHex;
      ctx.fillRect(0, floorY, cssW, cssH - floorY);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      const floorScroll = ((cameraX * tile) % tile + tile) % tile;
      for (let fx = -floorScroll; fx < cssW + tile; fx += tile) {
        ctx.beginPath();
        ctx.moveTo(fx, floorY);
        ctx.lineTo(fx, cssH);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = level.accentHex;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(cssW, floorY);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Attempt banner painted in world space near start
      const attemptX = worldToScreenX(3.5);
      if (attemptX > -280 && attemptX < cssW + 100) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = `900 ${Math.round(28 * scale)}px "Oxanium", system-ui, sans-serif`;
        ctx.fillText(`ATTEMPT ${st.attempt}`, attemptX, floorY - 125 * scale);
        ctx.restore();
      }

      // Practice checkpoints (neon green diamonds)
      for (const cp of st.checkpoints) {
        const cx = worldToScreenX(cp.x + 0.5);
        const cy = worldToScreenY(cp.y + 0.5);
        if (cx < -40 || cx > cssW + 40) continue;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
      }

      // Draw Obstacles
      for (const ob of level.obstacles) {
        const ox = worldToScreenX(ob.x);
        const ow = ob.w * tile;
        if (ox + ow < -80 || ox > cssW + 80) continue;
        const oh = ob.h * tile;
        const oy = worldToScreenY(ob.y + ob.h);

        if (ob.kind === 'block') {
          ctx.fillStyle = '#070b18';
          ctx.fillRect(ox, oy, ow, oh);
          ctx.strokeStyle = level.accentHex;
          ctx.lineWidth = 2;
          ctx.strokeRect(ox + 1, oy + 1, ow - 2, oh - 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(ox + 6, oy + 6, Math.max(0, ow - 12), Math.max(0, oh - 12));
        } else if (ob.kind === 'spike') {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ox + 2, oy + oh);
          ctx.lineTo(ox + ow * 0.5, oy + 2);
          ctx.lineTo(ox + ow - 2, oy + oh);
          ctx.closePath();
          ctx.fillStyle = '#090d1a';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Inner spike glint
          ctx.beginPath();
          ctx.moveTo(ox + ow * 0.32, oy + oh - 3);
          ctx.lineTo(ox + ow * 0.5, oy + oh * 0.34);
          ctx.lineTo(ox + ow * 0.68, oy + oh - 3);
          ctx.closePath();
          ctx.fillStyle = level.accentHex + '66';
          ctx.fill();
          ctx.restore();
        } else if (ob.kind === 'pad') {
          ctx.save();
          ctx.fillStyle = '#facc15';
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.ellipse(ox + ow * 0.5, oy + oh, ow * 0.45, Math.max(6, oh * 0.85), 0, Math.PI, 0);
          ctx.fill();
          ctx.restore();
        } else if (ob.kind === 'orb') {
          const cx = ox + ow * 0.5;
          const cy = oy + oh * 0.5;
          const rad = Math.min(ow, oh) * (0.4 + beat * 0.08);
          ctx.save();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(cx, cy, rad + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Portals (ship / cube / gravity)
          const portalColor =
            ob.kind === 'ship-portal'
              ? '#ec4899'
              : ob.kind === 'cube-portal'
              ? '#22c55e'
              : ob.kind === 'gravity-flip'
              ? '#facc15'
              : '#38bdf8';
          const cx = ox + ow * 0.5;
          const cy = oy + oh * 0.5;
          ctx.save();
          ctx.strokeStyle = portalColor;
          ctx.lineWidth = 4;
          ctx.shadowColor = portalColor;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.ellipse(cx, cy, ow * 0.44, oh * 0.48, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = portalColor + '2a';
          ctx.fill();
          ctx.restore();
        }
      }

      // Finish portal wall
      const finishX = worldToScreenX(level.lengthTiles);
      if (finishX < cssW + 120) {
        const fGrad = ctx.createLinearGradient(finishX, 0, finishX + 40, 0);
        fGrad.addColorStop(0, '#facc15');
        fGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = fGrad;
        ctx.fillRect(finishX, 0, 40, floorY);
      }

      // Motion trail
      for (const t of st.trail) {
        if (t.alpha <= 0.02) continue;
        const tx = worldToScreenX(t.x + 0.5);
        const ty = worldToScreenY(t.y);
        ctx.fillStyle = `rgba(250, 204, 21, ${(t.alpha * 0.42).toFixed(2)})`;
        ctx.fillRect(tx - 5, ty - 5, 10, 10);
      }

      // Player Icon (Cube or Ship)
      if (!st.player.dead) {
        const px = worldToScreenX(st.player.x + 0.5);
        const py = worldToScreenY(st.player.y + 0.5);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(st.player.rotation);
        if (st.player.gravityDir === -1) ctx.scale(1, -1);

        if (st.player.mode === 'cube') {
          const half = tile * 0.48;
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 2.5;
          ctx.fillRect(-half, -half, half * 2, half * 2);
          ctx.strokeRect(-half, -half, half * 2, half * 2);

          // Inner cyan accent square & eyes (classic GD icon silhouette)
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(-half * 0.62, -half * 0.55, half * 0.42, half * 0.42);
          ctx.fillRect(half * 0.2, -half * 0.55, half * 0.42, half * 0.42);
          ctx.fillRect(-half * 0.56, half * 0.14, half * 1.12, half * 0.34);
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-half * 0.62, -half * 0.55, half * 0.42, half * 0.42);
          ctx.strokeRect(half * 0.2, -half * 0.55, half * 0.42, half * 0.42);
          ctx.strokeRect(-half * 0.56, half * 0.14, half * 1.12, half * 0.34);
        } else {
          // Sleek GD Ship jet + mini cube pilot
          const s = tile * 0.5;
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 2;
          ctx.fillRect(-s * 0.4, -s * 0.72, s * 0.75, s * 0.75);
          ctx.strokeRect(-s * 0.4, -s * 0.72, s * 0.75, s * 0.75);

          ctx.fillStyle = '#ec4899';
          ctx.beginPath();
          ctx.moveTo(-s * 1.05, 0);
          ctx.lineTo(s * 1.1, s * 0.15);
          ctx.lineTo(s * 0.55, s * 0.72);
          ctx.lineTo(-s * 0.85, s * 0.72);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Crash Particles
      for (const p of st.particles) {
        const px = worldToScreenX(p.x);
        const py = worldToScreenY(p.y);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
        ctx.fillRect(px - 4, py - 4, 8, 8);
      }
      ctx.globalAlpha = 1;

      // Top Progress Bar (authentic GD centered thin progress bar)
      const barW = Math.min(340, cssW * 0.42);
      const barX = (cssW - barW) * 0.5;
      const barY = isFullscreen ? 14 : 52;
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 10, 999);
      ctx.fill();
      ctx.fillStyle = st.practiceMode ? '#4ade80' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(barX + 1.5, barY + 1.5, Math.max(4, (barW - 3) * (st.progressPct / 100)), 7, 999);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`${st.progressPct}%`, barX + barW + 8, barY + 9);

      ctx.restore();

      hudAccum += dt;
      if (hudAccum >= 0.12) {
        hudAccum = 0;
        setHud({
          progressPct: st.progressPct,
          bestPct: st.bestPct,
          attempt: st.attempt,
          mode: st.player.mode,
          won: st.player.won,
          checkpoints: st.checkpoints.length,
        });
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isFullscreen, playCue]);

  const currentLevel = GD_LITE_LEVELS[levelIndex];

  return (
    <div
      className="relative w-full h-full bg-[#060914] overflow-hidden select-none"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (!holdJumpRef.current) justPressedRef.current = true;
        holdJumpRef.current = true;
      }}
      onPointerUp={() => {
        holdJumpRef.current = false;
      }}
      onPointerCancel={() => {
        holdJumpRef.current = false;
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block cursor-pointer" />

      {/* Level Selector & Practice Bar (completely hidden in fullscreen) */}
      {!isFullscreen && (
        <div className="absolute top-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-[#090c14]/82 backdrop-blur-md border border-white/10 p-1 shadow-lg">
            {GD_LITE_LEVELS.map((lvl, idx) => {
              const active = idx === levelIndex;
              const cleared = clearedSet.has(idx);
              return (
                <button
                  key={lvl.name}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    selectLevel(idx);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#f5b800] text-black'
                      : 'text-zinc-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {cleared && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                  <span>{idx + 1}. {lvl.name}</span>
                </button>
              );
            })}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                togglePractice();
              }}
              title="Toggle Practice Mode (auto checkpoints + press Z to drop one)"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                practiceMode
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#090c14]/82 border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <Flag className="w-3 h-3" />
              Practice{practiceMode ? ` (${hud.checkpoints})` : ''}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                restartLevel();
              }}
              title="Restart Level (R)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#090c14]/82 border border-white/10 text-[11px] font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restart
            </button>
            {extraRightControls}
          </div>
        </div>
      )}

      {/* Subtle Bottom Controls Hint (hidden in fullscreen) */}
      {!isFullscreen && !hud.won && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-2 text-[11px]">
          <div className="px-3 py-1.5 rounded-xl bg-[#090c14]/80 backdrop-blur-md border border-white/10 text-zinc-200 font-medium">
            {autoActivatedReason
              ? `${autoActivatedReason} · School Instant Mode (${currentLevel.name})`
              : `School Instant Mode · ${currentLevel.name} · Best ${hud.bestPct}%`}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#090c14]/80 backdrop-blur-md border border-white/10 text-zinc-300 font-semibold">
            Space / Click / W: {hud.mode === 'ship' ? 'Hold to Fly' : 'Jump'} · R: Restart
            {practiceMode ? ' · Z: Checkpoint' : ''}
          </div>
        </div>
      )}

      {/* Level Complete Overlay */}
      {hud.won && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-md p-6">
          <div className="hub-game-modal max-w-md w-full rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6 text-amber-300" />
            </div>
            <div className="text-[11px] font-mono-num uppercase tracking-[0.18em] text-amber-300 mb-1">
              {currentLevel.difficulty} · {currentLevel.stars}★
            </div>
            <h3 className="font-display text-2xl font-black text-white">
              {currentLevel.name} Complete!
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Cleared in {hud.attempt} {hud.attempt === 1 ? 'attempt' : 'attempts'}. Progress saved to your Hub profile.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              {levelIndex < GD_LITE_LEVELS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => selectLevel(levelIndex + 1)}
                  className="hub-crimson-cta flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Next Level
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => selectLevel(0)}
                  className="hub-crimson-cta flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play Again
                </button>
              )}
              <button
                type="button"
                onClick={restartLevel}
                className="hub-glass-btn px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Replay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
