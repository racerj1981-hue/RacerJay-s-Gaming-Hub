import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

type EnemyKind = 'chaser' | 'orbiter' | 'charger';

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  timer: number;
  telegraphing: boolean;
  aimX: number;
  aimY: number;
  hitFlash: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromEnemy: boolean;
  life: number;
}

export const MeteorDefenseGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  levelProgress,
  onLevelProgress,
  autostart = false,
  isPausedExternally = false,
}) => {
  const initialBestWave = Math.max(1, levelProgress?.highestLevel ?? 1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [bestWave, setBestWave] = useState(initialBestWave);
  const [startWave, setStartWave] = useState(1);
  const [hud, setHud] = useState({ score: 0, wave: 1, hp: 5, dashReady: true });
  const [finalStats, setFinalStats] = useState({ score: 0, wave: 1 });

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const startWaveRef = useRef(1);
  startWaveRef.current = startWave;
  const highestWaveRef = useRef(initialBestWave);
  const callbacksRef = useRef({ onScoreChange, onRunEnd, onLevelProgress });
  callbacksRef.current = { onScoreChange, onRunEnd, onLevelProgress };

  const simRef = useRef({
    px: 480,
    py: 270,
    aimAngle: 0,
    hp: 5,
    invuln: 0,
    dashCooldown: 0,
    dashTimer: 0,
    fireCooldown: 0,
    score: 0,
    wave: 1,
    spawnTimer: 1.3,
    nextId: 1,
    enemies: [] as Enemy[],
    bullets: [] as Bullet[],
    mouseX: 560,
    mouseY: 270,
    hasMouseMoved: false,
    mouseDown: false,
    keys: new Set<string>(),
    shake: 0,
    lastHud: 0,
  });

  const resetRun = (nextPhase: GamePhase, forcedWave?: number) => {
    const canvas = canvasRef.current;
    const w = canvas?.clientWidth || 960;
    const h = canvas?.clientHeight || 540;
    const chosenWave = Math.max(1, forcedWave ?? startWaveRef.current ?? 1);
    const s = simRef.current;
    s.px = w / 2;
    s.py = h / 2;
    s.hp = 5;
    s.invuln = 0.5;
    s.dashCooldown = 0;
    s.dashTimer = 0;
    s.fireCooldown = 0;
    s.score = 0;
    s.wave = chosenWave;
    s.spawnTimer = 1.4;
    s.enemies = [];
    s.bullets = [];
    s.shake = 0;
    s.keys.clear();

    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setHud({ score: 0, wave: chosenWave, hp: 5, dashReady: true });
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
    const onKeyDown = (e: KeyboardEvent) => {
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
      if (e.key === ' ' && phaseRef.current === 'playing' && !e.repeat) {
        e.preventDefault();
        const s = simRef.current;
        if (s.dashCooldown <= 0) {
          s.dashTimer = 0.22;
          s.dashCooldown = 1.6;
          s.invuln = Math.max(s.invuln, 0.28);
          soundFx.boost();
        }
      }
      simRef.current.keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => simRef.current.keys.delete(e.key.toLowerCase());
    const clear = () => {
      simRef.current.keys.clear();
      simRef.current.mouseDown = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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

    const spawnEnemy = (w: number, h: number) => {
      const s = simRef.current;
      const edge = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) {
        x = Math.random() * w;
        y = -30;
      } else if (edge === 1) {
        x = w + 30;
        y = Math.random() * h;
      } else if (edge === 2) {
        x = Math.random() * w;
        y = h + 30;
      } else {
        x = -30;
        y = Math.random() * h;
      }

      const roll = Math.random();
      const kind: EnemyKind =
        roll < 0.45 ? 'chaser' : roll < 0.78 ? 'orbiter' : 'charger';

      s.enemies.push({
        id: s.nextId++,
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        hp: kind === 'charger' ? 3 : kind === 'orbiter' ? 2 : 1,
        maxHp: kind === 'charger' ? 3 : kind === 'orbiter' ? 2 : 1,
        radius: kind === 'charger' ? 20 : kind === 'orbiter' ? 16 : 14,
        timer: 1.2 + Math.random(),
        telegraphing: false,
        aimX: 0,
        aimY: 0,
        hitFlash: 0,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = canvas.clientWidth || 960;
      const h = canvas.clientHeight || 540;
      const s = simRef.current;

      if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);

        const mx =
          (s.keys.has('d') || s.keys.has('arrowright') ? 1 : 0) -
          (s.keys.has('a') || s.keys.has('arrowleft') ? 1 : 0);
        const my =
          (s.keys.has('s') || s.keys.has('arrowdown') ? 1 : 0) -
          (s.keys.has('w') || s.keys.has('arrowup') ? 1 : 0);
        const mLen = Math.hypot(mx, my) || 1;
        const speed = s.dashTimer > 0 ? 580 : 270;
        if (mx !== 0 || my !== 0) {
          s.px = Math.max(24, Math.min(w - 24, s.px + (mx / mLen) * speed * dt));
          s.py = Math.max(24, Math.min(h - 24, s.py + (my / mLen) * speed * dt));
        }

        // Aim toward mouse, or auto-track nearest enemy when using keyboard-only
        if (s.hasMouseMoved) {
          s.aimAngle = Math.atan2(s.mouseY - s.py, s.mouseX - s.px);
        } else if (s.enemies.length > 0) {
          let nearest = s.enemies[0];
          let minD = Infinity;
          for (const e of s.enemies) {
            const d = Math.hypot(e.x - s.px, e.y - s.py);
            if (d < minD) {
              minD = d;
              nearest = e;
            }
          }
          s.aimAngle = Math.atan2(nearest.y - s.py, nearest.x - s.px);
        }

        // Twin auto-fire or mouse fire
        if (s.fireCooldown <= 0) {
          s.fireCooldown = 0.17;
          const cos = Math.cos(s.aimAngle);
          const sin = Math.sin(s.aimAngle);
          s.bullets.push({
            x: s.px + cos * 20,
            y: s.py + sin * 20,
            vx: cos * 640,
            vy: sin * 640,
            fromEnemy: false,
            life: 1.4,
          });
          soundFx.laser();
        }

        // Escalating wave spawn (respects chosen Wave checkpoint)
        const nextWave = startWaveRef.current + Math.floor(s.score / 250);
        if (nextWave > s.wave) {
          s.wave = nextWave;
          if (nextWave > highestWaveRef.current) {
            highestWaveRef.current = nextWave;
            setBestWave(nextWave);
            callbacksRef.current.onLevelProgress?.({
              unlockedLevel: nextWave,
              currentLevel: nextWave,
              highestLevel: nextWave,
              label: 'Wave',
            });
          }
        }
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0 && s.enemies.length < 14) {
          spawnEnemy(w, h);
          s.spawnTimer = Math.max(0.55, 1.5 - s.wave * 0.11);
        }

        // Update 3 distinct enemy archetypes
        for (const e of s.enemies) {
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
          const dx = s.px - e.x;
          const dy = s.py - e.y;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = dx / dist;
          const ny = dy / dist;

          if (e.kind === 'chaser') {
            // Direct agile pursuit
            const spd = 125 + s.wave * 8;
            e.x += nx * spd * dt;
            e.y += ny * spd * dt;
          } else if (e.kind === 'orbiter') {
            // Maintains ring radius ~210px and strafes while firing plasma bolts
            const desiredDist = 210;
            const radialPush = dist > desiredDist ? 1 : -0.7;
            e.x += (nx * radialPush * 90 - ny * 115) * dt;
            e.y += (ny * radialPush * 90 + nx * 115) * dt;
            e.timer -= dt;
            if (e.timer <= 0) {
              e.timer = 2.1;
              s.bullets.push({
                x: e.x,
                y: e.y,
                vx: nx * 280,
                vy: ny * 280,
                fromEnemy: true,
                life: 2.5,
              });
            }
          } else if (e.kind === 'charger') {
            // Telegraphs 0.55s sight line then dashes fast
            e.timer -= dt;
            if (!e.telegraphing && e.timer <= 0) {
              e.telegraphing = true;
              e.aimX = nx;
              e.aimY = ny;
              e.timer = 0.55;
            } else if (e.telegraphing && e.timer <= 0) {
              e.telegraphing = false;
              e.vx = e.aimX * 480;
              e.vy = e.aimY * 480;
              e.timer = 1.9;
            } else if (!e.telegraphing) {
              e.x += e.vx * dt;
              e.y += e.vy * dt;
              e.vx *= 1 - 2.4 * dt;
              e.vy *= 1 - 2.4 * dt;
              if (Math.hypot(e.vx, e.vy) < 40) {
                e.x += nx * 65 * dt;
                e.y += ny * 65 * dt;
              }
            }
          }

          // Contact damage
          if (s.invuln <= 0 && dist < e.radius + 16) {
            s.hp -= 1;
            s.invuln = 1.1;
            s.shake = 0.6;
            e.hp -= 2;
            soundFx.hit();
            if (s.hp <= 0) {
              setFinalStats({ score: s.score, wave: s.wave });
              phaseRef.current = 'gameover';
              setPhase('gameover');
              soundFx.gameOver();
              callbacksRef.current.onScoreChange(s.score);
              callbacksRef.current.onRunEnd(s.score, false);
            }
          }
        }

        // Update bullets
        for (const b of s.bullets) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;
          if (b.life <= 0) continue;

          if (b.fromEnemy) {
            if (s.invuln <= 0 && Math.hypot(b.x - s.px, b.y - s.py) < 18) {
              b.life = 0;
              s.hp -= 1;
              s.invuln = 1.1;
              s.shake = 0.55;
              soundFx.hit();
              if (s.hp <= 0) {
                setFinalStats({ score: s.score, wave: s.wave });
                phaseRef.current = 'gameover';
                setPhase('gameover');
                soundFx.gameOver();
                callbacksRef.current.onScoreChange(s.score);
                callbacksRef.current.onRunEnd(s.score, false);
              }
            }
          } else {
            for (const e of s.enemies) {
              if (e.hp > 0 && Math.hypot(b.x - e.x, b.y - e.y) < e.radius + 6) {
                b.life = 0;
                e.hp -= 1;
                e.hitFlash = 0.08;
                if (e.hp <= 0) {
                  s.score += e.kind === 'charger' ? 60 : e.kind === 'orbiter' ? 40 : 25;
                  soundFx.score();
                } else {
                  soundFx.click();
                }
                break;
              }
            }
          }
        }

        s.enemies = s.enemies.filter((e) => e.hp > 0);
        s.bullets = s.bullets.filter((b) => b.life > 0 && b.x > -40 && b.x < w + 40 && b.y > -40 && b.y < h + 40);

        if (now - s.lastHud > 160) {
          s.lastHud = now;
          setHud({ score: s.score, wave: s.wave, hp: s.hp, dashReady: s.dashCooldown <= 0 });
          callbacksRef.current.onScoreChange(s.score);
        }
      }

      // Render
      ctx.save();
      ctx.fillStyle = '#070911';
      ctx.fillRect(0, 0, w, h);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      if (s.shake > 0) {
        const mag = s.shake * s.shake * 12;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Draw enemies
      for (const e of s.enemies) {
        if (e.kind === 'charger' && e.telegraphing) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + e.aimX * 320, e.y + e.aimY * 320);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle =
          e.hitFlash > 0
            ? '#ffffff'
            : e.kind === 'charger'
            ? '#ef4444'
            : e.kind === 'orbiter'
            ? '#a855f7'
            : '#f97316';
        ctx.beginPath();
        if (e.kind === 'chaser') {
          ctx.moveTo(e.x, e.y - e.radius);
          ctx.lineTo(e.x + e.radius, e.y + e.radius);
          ctx.lineTo(e.x - e.radius, e.y + e.radius);
        } else if (e.kind === 'orbiter') {
          ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        } else {
          ctx.rect(e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2);
        }
        ctx.closePath();
        ctx.fill();
      }

      // Draw bullets
      for (const b of s.bullets) {
        ctx.fillStyle = b.fromEnemy ? '#f43f5e' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.fromEnemy ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Player Starfighter
      if (s.invuln <= 0 || Math.floor(now / 70) % 2 === 0) {
        ctx.save();
        ctx.translate(s.px, s.py);
        ctx.rotate(s.aimAngle);
        ctx.fillStyle = s.dashTimer > 0 ? '#38bdf8' : '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(-14, -14);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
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
      className="relative w-full h-full min-h-[500px] bg-[#070911] overflow-hidden select-none"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        simRef.current.mouseX = e.clientX - rect.left;
        simRef.current.mouseY = e.clientY - rect.top;
        simRef.current.hasMouseMoved = true;
      }}
    >
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="hub-hud-chip rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">
                Wave {hud.wave}
              </div>
              <div className="font-mono-num text-2xl font-bold text-white">{hud.score.toLocaleString()}</div>
            </div>

            <div className="hub-hud-chip rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">Hull Integrity</div>
              <div className="flex items-center justify-end gap-1.5 mt-1.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`w-3.5 h-3.5 rounded-sm border ${
                      i < hud.hp ? 'bg-gradient-to-br from-[#ff1e2d] to-[#ff6a00] border-[#ff9238]' : 'bg-zinc-900 border-zinc-700'
                    }`}
                  />
                ))}
              </div>
              <div className="text-[11px] font-mono-num text-[#ff9238] mt-1">
                {hud.dashReady ? 'Dash Ready [Space]' : 'Dash Recharging...'}
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <span className="text-xs text-zinc-300 bg-[#09080d]/85 border border-white/10 px-3.5 py-1 rounded-full">
              WASD Move · Mouse Aim (Auto-Fire) · Space Dash · R Restart
            </span>
          </div>
        </div>
      )}

      {phase === 'title' && (
        <div className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-5">
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              Meteor{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                Defense
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Survive deep-space waves of Swarm Chasers, Plasma Orbiters, and telegraphed Beam Chargers using your twin blasters and Thruster Dash.
            </p>
            {bestWave > 1 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Saved Wave Checkpoints (Best: Wave {bestWave})
                </div>
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-2 rounded-2xl bg-[#09080d]/85 border border-white/12">
                  {Array.from({ length: Math.min(8, bestWave) }, (_, idx) => idx + 1).map((wv) => (
                    <button
                      key={wv}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        setStartWave(wv);
                      }}
                      className={`px-3 h-9 rounded-lg font-mono-num text-xs font-bold transition-all cursor-pointer ${
                        startWave === wv
                          ? 'hub-crimson-cta'
                          : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]'
                      }`}
                    >
                      W{wv}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              data-start="true"
              onClick={() => resetRun('playing', startWave)}
              className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
            >
              {startWave > 1 ? `Deploy Wave ${startWave}` : 'Deploy Interceptor'}
            </button>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">Defense Paused</h3>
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
              <h3 className="font-display text-3xl text-white">Hull Breached</h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Score</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff8524]">{finalStats.score.toLocaleString()}</div>
                </div>
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Best</div>
                  <div className="font-mono-num text-lg font-bold text-white">{Math.max(bestScore, finalStats.score).toLocaleString()}</div>
                </div>
                <div className="bg-black/65 rounded-xl p-2.5 border border-white/10">
                  <div className="text-[11px] text-zinc-400">Wave</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff3b30]">{finalStats.wave}</div>
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={() => resetRun('playing')}
                className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Deploy Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
