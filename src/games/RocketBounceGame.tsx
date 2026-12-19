import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

interface Pad {
  x: number;
  kind: 'spring' | 'rocket' | 'ring';
  yOffset: number;
  used: boolean;
}

export const RocketBounceGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  autostart = false,
  isPausedExternally = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [hud, setHud] = useState({ distance: 0, altitude: 0, slams: 3, streak: 0, launching: true });
  const [summary, setSummary] = useState({ score: 0, maxAlt: 0, boosts: 0 });

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const callbacksRef = useRef({ onScoreChange, onRunEnd });
  callbacksRef.current = { onScoreChange, onRunEnd };

  const simRef = useRef({
    stage: 'aim' as 'aim' | 'flight',
    gauge: 0,
    gaugeDir: 1,
    x: 40,
    y: 40,
    vx: 0,
    vy: 0,
    slams: 3,
    slamming: false,
    rot: 0,
    squashX: 1,
    squashY: 1,
    maxAlt: 0,
    boosts: 0,
    streak: 0,
    pads: [] as Pad[],
    nextPadX: 340,
    shake: 0,
    lastHud: 0,
  });

  const initSim = (nextPhase: GamePhase) => {
    const s = simRef.current;
    s.stage = 'aim';
    s.gauge = 0.25;
    s.gaugeDir = 1;
    s.x = 40;
    s.y = 40;
    s.vx = 0;
    s.vy = 0;
    s.slams = 3;
    s.slamming = false;
    s.rot = 0;
    s.squashX = 1;
    s.squashY = 1;
    s.maxAlt = 0;
    s.boosts = 0;
    s.streak = 0;
    s.pads = [];
    s.nextPadX = 320;
    s.shake = 0;

    for (let i = 0; i < 16; i++) {
      const roll = Math.random();
      const kind = roll < 0.55 ? 'spring' : roll < 0.8 ? 'ring' : 'rocket';
      s.pads.push({
        x: s.nextPadX,
        kind,
        yOffset: kind === 'ring' ? 140 + Math.random() * 200 : 0,
        used: false,
      });
      s.nextPadX += 200 + Math.random() * 140;
    }

    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setHud({ distance: 0, altitude: 0, slams: 3, streak: 0, launching: true });
    callbacksRef.current.onScoreChange(0);
    if (typeof document !== 'undefined') document.body.dataset.state = nextPhase;
  };

  const triggerAction = () => {
    if (phaseRef.current === 'title' || phaseRef.current === 'gameover') {
      soundFx.boost();
      initSim('playing');
      return;
    }
    if (phaseRef.current !== 'playing') return;

    const s = simRef.current;
    if (s.stage === 'aim') {
      const power = 0.55 + Math.sin(s.gauge * Math.PI) * 0.65;
      s.stage = 'flight';
      s.vx = 520 * power;
      s.vy = 640 * power;
      s.squashX = 0.78;
      s.squashY = 1.25;
      soundFx.boost();
    } else if (s.stage === 'flight' && s.y > 42 && s.slams > 0 && !s.slamming) {
      s.slamming = true;
      s.slams -= 1;
      s.vy = -820;
      s.vx = Math.max(s.vx, 280);
      soundFx.hit();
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
    if (autostart) initSim('playing');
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
        soundFx.boost();
        initSim('playing');
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        triggerAction();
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
      const groundY = h - 76;
      const s = simRef.current;

      if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3);
        s.squashX += (1 - s.squashX) * Math.min(1, dt * 10);
        s.squashY += (1 - s.squashY) * Math.min(1, dt * 10);

        if (s.stage === 'aim') {
          s.gauge += s.gaugeDir * dt * 1.65;
          if (s.gauge >= 1) {
            s.gauge = 1;
            s.gaugeDir = -1;
          } else if (s.gauge <= 0) {
            s.gauge = 0;
            s.gaugeDir = 1;
          }
        } else {
          // Flight physics
          const gravity = s.slamming ? 1400 : 760;
          s.vy -= gravity * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= 1 - 0.14 * dt;
          s.rot += (s.vx * 0.008) * dt;
          s.maxAlt = Math.max(s.maxAlt, s.y);

          // Spawn upcoming pads ahead
          while (s.nextPadX < s.x + w + 700) {
            const roll = Math.random();
            const kind = roll < 0.5 ? 'spring' : roll < 0.78 ? 'ring' : 'rocket';
            s.pads.push({
              x: s.nextPadX,
              kind,
              yOffset: kind === 'ring' ? 120 + Math.random() * 240 : 0,
              used: false,
            });
            s.nextPadX += 190 + Math.random() * 145;
          }

          // Check pads & rings
          for (const pad of s.pads) {
            if (pad.used) continue;
            const dx = Math.abs(s.x - pad.x);
            if (pad.kind === 'ring' && dx < 46 && Math.abs(s.y - pad.yOffset) < 46) {
              pad.used = true;
              s.vx += 135;
              s.vy = Math.max(s.vy + 220, 340);
              s.slams = Math.min(3, s.slams + 1);
              s.boosts += 1;
              s.streak += 1;
              soundFx.score();
            } else if ((pad.kind === 'spring' || pad.kind === 'rocket') && dx < 46 && s.y <= 32 && s.vy <= 0) {
              pad.used = true;
              const mult = pad.kind === 'rocket' ? 1.5 : 1.15;
              const slamBonus = s.slamming ? 1.3 : 1;
              s.vy = Math.max(460, Math.abs(s.vy) * 0.85) * mult * slamBonus;
              s.vx = Math.max(360, s.vx * 1.18 + (pad.kind === 'rocket' ? 220 : 90));
              s.slamming = false;
              s.slams = Math.min(3, s.slams + 1);
              s.boosts += 1;
              s.streak += 1;
              s.squashX = 1.32;
              s.squashY = 0.7;
              s.shake = pad.kind === 'rocket' ? 0.55 : 0.3;
              soundFx.bounce();
            }
          }
          s.pads = s.pads.filter((p) => p.x > s.x - 400);

          // Ground bounce
          if (s.y <= 20) {
            s.y = 20;
            if (s.slamming) {
              s.slamming = false;
              s.vy = 320;
              s.vx = Math.max(s.vx * 0.88, 160);
              s.shake = 0.35;
              soundFx.bounce();
            } else if (Math.abs(s.vy) > 95) {
              s.vy = Math.abs(s.vy) * 0.62;
              s.vx *= 0.82;
              s.squashX = 1.25;
              s.squashY = 0.76;
              soundFx.click();
            } else {
              s.vy = 0;
              s.vx *= 0.86;
            }

            if (s.vx < 32 && s.vy < 15) {
              const distScore = Math.max(0, Math.round((s.x - 40) / 4)) + s.boosts * 45;
              setSummary({
                score: distScore,
                maxAlt: Math.round(s.maxAlt / 4),
                boosts: s.boosts,
              });
              phaseRef.current = 'gameover';
              setPhase('gameover');
              soundFx.victory();
              callbacksRef.current.onScoreChange(distScore);
              callbacksRef.current.onRunEnd(distScore, true);
            }
          }
        }

        if (now - s.lastHud > 160) {
          s.lastHud = now;
          const distScore = Math.max(0, Math.round((s.x - 40) / 4)) + s.boosts * 45;
          setHud({
            distance: distScore,
            altitude: Math.round(Math.max(0, s.y - 20) / 4),
            slams: s.slams,
            streak: s.streak,
            launching: s.stage === 'aim',
          });
          callbacksRef.current.onScoreChange(distScore);
        }
      }

      // Draw world
      const camX = Math.max(0, s.x - w * 0.28);
      const camY = Math.max(0, s.y - h * 0.45);
      const altRatio = Math.min(1, s.y / 900);

      ctx.save();
      if (s.shake > 0) {
        const m = s.shake * s.shake * 14;
        ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
      }

      // Dynamic altitude sky (sunset canyon -> high sky -> deep space)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, altRatio > 0.55 ? '#060814' : '#0f172a');
      sky.addColorStop(0.6, altRatio > 0.55 ? '#1e1b4b' : '#1e3a5f');
      sky.addColorStop(1, '#f97316');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Parallax mesa silhouettes
      const mesaBaseY = groundY + camY * 0.45;
      ctx.fillStyle = 'rgba(24, 24, 38, 0.72)';
      for (let i = -1; i < 6; i++) {
        const mx = i * 280 - ((camX * 0.25) % 280);
        ctx.beginPath();
        ctx.moveTo(mx, mesaBaseY + 120);
        ctx.lineTo(mx + 40, mesaBaseY - 90);
        ctx.lineTo(mx + 190, mesaBaseY - 90);
        ctx.lineTo(mx + 240, mesaBaseY + 120);
        ctx.fill();
      }

      // Ground plane
      const screenGroundY = groundY + camY;
      ctx.fillStyle = '#291c15';
      ctx.fillRect(0, screenGroundY, w, h - screenGroundY + 200);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, screenGroundY, w, 5);

      // Distance markers
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      const firstMark = Math.floor(camX / 200) * 200;
      for (let mx = firstMark; mx < camX + w + 200; mx += 200) {
        const sx = mx - camX;
        ctx.fillRect(sx, screenGroundY + 5, 2, 10);
        ctx.fillText(`${Math.round(mx / 4)}m`, sx + 5, screenGroundY + 22);
      }

      // Draw launch ramp at origin
      const rampX = 40 - camX;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(rampX - 50, screenGroundY);
      ctx.lineTo(rampX + 40, screenGroundY - 36);
      ctx.lineTo(rampX + 40, screenGroundY);
      ctx.closePath();
      ctx.fill();

      // Draw pads & rings
      for (const pad of s.pads) {
        if (pad.used) continue;
        const px = pad.x - camX;
        if (px < -60 || px > w + 60) continue;

        if (pad.kind === 'spring') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.roundRect(px - 26, screenGroundY - 16, 52, 16, 5);
          ctx.fill();
          ctx.fillStyle = '#bbf7d0';
          ctx.fillRect(px - 18, screenGroundY - 12, 36, 4);
        } else if (pad.kind === 'rocket') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.roundRect(px - 22, screenGroundY - 26, 44, 26, 6);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(px, screenGroundY - 40);
          ctx.lineTo(px + 14, screenGroundY - 22);
          ctx.lineTo(px - 14, screenGroundY - 22);
          ctx.closePath();
          ctx.fill();
        } else if (pad.kind === 'ring') {
          const py = screenGroundY - pad.yOffset;
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(px, py, 14, 28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Draw racer projectile (aligned 1:1 with collision coordinate s.x)
      const rx = s.x - camX;
      const ry = screenGroundY - s.y;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(s.rot);
      ctx.scale(s.squashX, s.squashY);

      if (s.slamming) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Helmeted stunt capsule
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Visor
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.roundRect(-2, -9, 17, 12, 5);
      ctx.fill();
      ctx.restore();

      // Aiming power meter
      if (phaseRef.current === 'playing' && s.stage === 'aim') {
        const barW = 240;
        const barH = 18;
        const bx = w / 2 - barW / 2;
        const by = h - 135;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.beginPath();
        ctx.roundRect(bx - 6, by - 6, barW + 12, barH + 12, 10);
        ctx.fill();

        const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
        grad.addColorStop(0, '#ef4444');
        grad.addColorStop(0.5, '#22c55e');
        grad.addColorStop(1, '#ef4444');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 6);
        ctx.fill();

        const needleX = bx + s.gauge * barW;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(needleX - 3, by - 5, 6, barH + 10);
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
      className="relative w-full h-full min-h-[500px] bg-[#0f172a] overflow-hidden select-none"
      onMouseDown={() => {
        if (phase === 'playing') triggerAction();
      }}
    >
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="hub-hud-chip rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">Launch Score</div>
              <div className="font-mono-num text-2xl font-bold text-white">{hud.distance.toLocaleString()}</div>
              <div className="text-xs text-zinc-300 font-mono-num">Alt {hud.altitude}m · Streak {hud.streak}</div>
            </div>

            <div className="hub-hud-chip rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">Slam Charges</div>
              <div className="flex items-center justify-end gap-1.5 mt-1.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`w-4 h-4 rounded-full border ${
                      i < hud.slams ? 'bg-gradient-to-br from-[#ff1e2d] to-[#ff6a00] border-[#ff9238]' : 'bg-zinc-900 border-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <span className="text-xs text-zinc-100 bg-[#09080d]/85 border border-white/10 px-3.5 py-1.5 rounded-full font-medium">
              {hud.launching
                ? 'Press Space or Click when needle hits GREEN for Max Launch!'
                : 'Press Space or Click in mid-air to Slam Dive onto Springs & Rockets'}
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
              Rocket{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Bounce
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Hit the green launch zone, then slam-dive onto spring pads, booster rockets, and gold air rings to rocket across the canyon.
            </p>
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                triggerAction();
              }}
              className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
            >
              Launch Now
            </button>
            <p className="text-xs text-zinc-300/90">Space / Click Launch & Slam · R Restart · Esc Pause</p>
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
              <h3 className="font-display text-2xl text-white">Flight Paused</h3>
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
                  initSim('playing');
                }}
                className="w-full py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
              >
                New Launch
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
              <h3 className="font-display text-3xl text-white">Touchdown!</h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Score</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff8524]">{summary.score.toLocaleString()}</div>
                </div>
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Best</div>
                  <div className="font-mono-num text-lg font-bold text-white">{Math.max(bestScore, summary.score).toLocaleString()}</div>
                </div>
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Boosts</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff3b30]">{summary.boosts}</div>
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.stopPropagation();
                  initSim('playing');
                }}
                className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Launch Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
