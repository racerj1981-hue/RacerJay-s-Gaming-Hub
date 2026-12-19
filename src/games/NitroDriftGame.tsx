import React, { useEffect, useRef, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import { soundFx } from '../utils/sound';

interface RoadItem {
  id: number;
  lane: number; // 0..3
  y: number;
  kind: 'barrier' | 'traffic' | 'ramp' | 'coin';
  speed: number;
  collected?: boolean;
  color?: string;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const LANE_COUNT = 4;

export const NitroDriftGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  autostart = false,
  isPausedExternally = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [hud, setHud] = useState({ score: 0, speedKmh: 160, nitro: 100, shield: 3, combo: 1 });
  const [finalSummary, setFinalSummary] = useState({ score: 0, distanceM: 0, maxCombo: 1 });

  const phaseRef = useRef<GamePhase>(phase);
  const pausedExternallyRef = useRef(isPausedExternally);
  pausedExternallyRef.current = isPausedExternally;
  const callbacksRef = useRef({ onScoreChange, onRunEnd });
  callbacksRef.current = { onScoreChange, onRunEnd };

  const stateRef = useRef({
    carX: 0.5, // normalized 0..1 across road
    targetCarX: 0.5,
    carVx: 0,
    carTilt: 0,
    airTime: 0,
    nitro: 100,
    boosting: false,
    shield: 3,
    invulnTimer: 0,
    score: 0,
    distance: 0,
    combo: 1,
    maxCombo: 1,
    speed: 440,
    roadScroll: 0,
    spawnTimer: 1.4, // gentle opening grace period
    coinTimer: 0.8,
    hitstop: 0,
    shake: 0,
    nextId: 1,
    items: [] as RoadItem[],
    keys: new Set<string>(),
    particles: Array.from({ length: 80 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#f59e0b',
    })) as Particle[],
    particleHead: 0,
    lastHudSync: 0,
  });

  const resetRun = (nextPhase: GamePhase) => {
    const s = stateRef.current;
    s.carX = 0.375;
    s.targetCarX = 0.375;
    s.carVx = 0;
    s.carTilt = 0;
    s.airTime = 0;
    s.nitro = 100;
    s.boosting = false;
    s.shield = 3;
    s.invulnTimer = 0;
    s.score = 0;
    s.distance = 0;
    s.combo = 1;
    s.maxCombo = 1;
    s.speed = 420;
    s.roadScroll = 0;
    s.spawnTimer = 1.6;
    s.coinTimer = 0.7;
    s.hitstop = 0;
    s.shake = 0;
    s.items = [];
    s.keys.clear();
    for (const p of s.particles) p.active = false;
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setHud({ score: 0, speedKmh: 160, nitro: 100, shield: 3, combo: 1 });
    callbacksRef.current.onScoreChange(0);
    if (typeof document !== 'undefined') {
      document.body.dataset.state = nextPhase;
    }
  };

  useEffect(() => {
    phaseRef.current = phase;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = phase;
    }
  }, [phase]);

  useEffect(() => {
    if (isPausedExternally && phaseRef.current === 'playing') {
      phaseRef.current = 'paused';
      setPhase('paused');
    }
  }, [isPausedExternally]);

  useEffect(() => {
    if (autostart) {
      resetRun('playing');
    }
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
        soundFx.boost();
        resetRun('playing');
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.repeat && phaseRef.current !== 'title') {
        e.preventDefault();
        soundFx.boost();
        resetRun('playing');
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      stateRef.current.keys.add(e.key.toLowerCase());
    };

    const onKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys.delete(e.key.toLowerCase());
    };

    const clearKeys = () => stateRef.current.keys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const emitParticles = (x: number, y: number, count: number, color: string, spread = 140) => {
      const s = stateRef.current;
      for (let i = 0; i < count; i++) {
        const p = s.particles[s.particleHead];
        s.particleHead = (s.particleHead + 1) % s.particles.length;
        const angle = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * spread;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd + 80;
        p.life = 0.35 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.size = 2.5 + Math.random() * 3.5;
        p.color = color;
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w > 0 && h > 0) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const width = canvas.clientWidth || 960;
      const height = canvas.clientHeight || 540;
      const roadW = Math.min(width * 0.62, 520);
      const roadX = (width - roadW) / 2;
      const laneW = roadW / LANE_COUNT;
      const carY = height * 0.78;
      const s = stateRef.current;

      if (phaseRef.current === 'title') {
        s.roadScroll = (s.roadScroll + 260 * dt) % 80;
        s.carX = 0.5 + Math.sin(now * 0.0014) * 0.22;
        s.carTilt = Math.cos(now * 0.0014) * 0.14;
      } else if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 2.8);

        if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else {
          const left = s.keys.has('arrowleft') || s.keys.has('a');
          const right = s.keys.has('arrowright') || s.keys.has('d');
          const boostHeld = s.keys.has(' ') || s.keys.has('shift') || s.keys.has('arrowup') || s.keys.has('w');

          const steer = (right ? 1 : 0) - (left ? 1 : 0);
          s.carVx += (steer * 1.65 - s.carVx) * Math.min(1, dt * 11);
          s.carX = Math.max(0.08, Math.min(0.92, s.carX + s.carVx * dt));
          s.carTilt = s.carVx * 0.17;

          if (boostHeld && s.nitro > 4) {
            if (!s.boosting) soundFx.boost();
            s.boosting = true;
            s.nitro = Math.max(0, s.nitro - 36 * dt);
          } else {
            s.boosting = false;
            s.nitro = Math.min(100, s.nitro + 12 * dt);
          }

          const difficultyFactor = 1 + Math.min(1.4, s.distance / 3200);
          const targetSpeed = (430 * difficultyFactor) * (s.boosting ? 1.52 : 1);
          s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 5);
          s.roadScroll = (s.roadScroll + s.speed * dt) % 80;

          if (s.airTime > 0) s.airTime = Math.max(0, s.airTime - dt);
          if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);

          const distDelta = (s.speed * dt) / 14;
          s.distance += distDelta;
          s.score += distDelta * (s.boosting ? 2.2 : 1) * s.combo * 0.45;

          // Drift exhaust sparks
          if (Math.abs(s.carVx) > 0.45 || s.boosting) {
            const px = roadX + s.carX * roadW;
            emitParticles(px, carY + 34, s.boosting ? 2 : 1, s.boosting ? '#38bdf8' : '#f59e0b', 65);
          }

          // Spawning obstacles & ramps with lane-fairness guard (always keeps at least 1 clear lane)
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0) {
            const blockedTopLanes = new Set(
              s.items
                .filter((it) => (it.kind === 'barrier' || it.kind === 'traffic') && it.y < 140)
                .map((it) => it.lane)
            );
            const occupiedSpawnLanes = new Set(
              s.items.filter((it) => it.y < 70).map((it) => it.lane)
            );
            const candidateLanes = [0, 1, 2, 3].filter((l) => !occupiedSpawnLanes.has(l));
            if (candidateLanes.length > 0) {
              const lane = candidateLanes[Math.floor(Math.random() * candidateLanes.length)];
              const roll = Math.random();
              const allowHazard = blockedTopLanes.size < LANE_COUNT - 1;
              if (roll < 0.24 || !allowHazard) {
                s.items.push({ id: s.nextId++, lane, y: -70, kind: 'ramp', speed: 0 });
              } else if (roll < 0.64) {
                s.items.push({
                  id: s.nextId++,
                  lane,
                  y: -80,
                  kind: 'traffic',
                  speed: 140 + Math.random() * 70,
                  color: ['#ef4444', '#f97316', '#38bdf8', '#a855f7'][Math.floor(Math.random() * 4)],
                });
              } else {
                s.items.push({ id: s.nextId++, lane, y: -60, kind: 'barrier', speed: 0 });
              }
            }
            s.spawnTimer = Math.max(0.42, 1.15 - s.distance / 5200);
          }

          s.coinTimer -= dt;
          if (s.coinTimer <= 0) {
            const lane = Math.floor(Math.random() * LANE_COUNT);
            for (let k = 0; k < 3; k++) {
              s.items.push({ id: s.nextId++, lane, y: -60 - k * 54, kind: 'coin', speed: 0 });
            }
            s.coinTimer = 1.45;
          }

          // Update items & collisions
          const carPx = roadX + s.carX * roadW;
          for (const item of s.items) {
            item.y += (s.speed - item.speed) * dt;
            if (item.collected) continue;

            const ix = roadX + (item.lane + 0.5) * laneW;
            const dx = Math.abs(carPx - ix);
            const dy = Math.abs(carY - item.y);

            if (item.kind === 'coin' && dx < 32 && dy < 38) {
              item.collected = true;
              s.score += 35 * s.combo;
              s.nitro = Math.min(100, s.nitro + 12);
              s.combo = Math.min(8, +(s.combo + 0.25).toFixed(2));
              s.maxCombo = Math.max(s.maxCombo, Math.floor(s.combo));
              soundFx.score();
              emitParticles(ix, item.y, 8, '#fbbf24', 120);
            } else if (item.kind === 'ramp' && dx < 38 && dy < 36 && s.airTime <= 0.05) {
              item.collected = true;
              s.airTime = 0.85;
              s.score += 100 * s.combo;
              s.nitro = Math.min(100, s.nitro + 22);
              soundFx.bounce();
              emitParticles(carPx, carY + 18, 14, '#38bdf8', 160);
            } else if (
              (item.kind === 'barrier' || item.kind === 'traffic') &&
              s.airTime <= 0 &&
              s.invulnTimer <= 0 &&
              dx < 34 &&
              dy < 44
            ) {
              item.collected = true;
              s.shield -= 1;
              s.combo = 1;
              s.hitstop = 0.06;
              s.shake = 0.65;
              s.invulnTimer = 1.25;
              soundFx.hit();
              emitParticles(carPx, carY, 22, '#ef4444', 210);

              if (s.shield <= 0) {
                const finalScore = Math.round(s.score);
                setFinalSummary({
                  score: finalScore,
                  distanceM: Math.round(s.distance),
                  maxCombo: s.maxCombo,
                });
                phaseRef.current = 'gameover';
                setPhase('gameover');
                soundFx.gameOver();
                callbacksRef.current.onScoreChange(finalScore);
                callbacksRef.current.onRunEnd(finalScore, false);
                break;
              }
            }
          }

          s.items = s.items.filter((item) => item.y < height + 100 && !item.collected);
        }

        // Sync HUD at ~5Hz to keep React decoupled from 60fps
        if (now - s.lastHudSync > 200) {
          s.lastHudSync = now;
          const rounded = Math.round(s.score);
          setHud({
            score: rounded,
            speedKmh: Math.round(s.speed * 0.44),
            nitro: Math.round(s.nitro),
            shield: s.shield,
            combo: Number(s.combo.toFixed(1)),
          });
          callbacksRef.current.onScoreChange(rounded);
        }
      }

      // Update particles even during hitstop
      for (const p of s.particles) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // Render Scene
      ctx.save();
      if (s.shake > 0) {
        const mag = s.shake * s.shake * 14;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Twilight backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#070913');
      sky.addColorStop(0.6, '#0d111e');
      sky.addColorStop(1, '#151019');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Ambient city grid lights on sides
      ctx.fillStyle = 'rgba(255, 90, 0, 0.11)';
      for (let y = (s.roadScroll * 0.6) % 60; y < height; y += 60) {
        ctx.fillRect(roadX - 52, y, 30, 3);
        ctx.fillRect(roadX + roadW + 22, y, 30, 3);
      }

      // High-speed wind streaks during Nitro Boost
      if (s.boosting && phaseRef.current === 'playing') {
        ctx.fillStyle = 'rgba(255, 122, 26, 0.28)';
        for (let i = 0; i < 8; i++) {
          const sx = i % 2 === 0 ? roadX - 24 - (i * 19) % 70 : roadX + roadW + 18 + (i * 23) % 70;
          const sy = ((now * 1.4 + i * 113) % (height + 90)) - 90;
          ctx.fillRect(sx, sy, 2, 54);
        }
      }

      // Highway asphalt deck
      ctx.fillStyle = '#0f1119';
      ctx.fillRect(roadX, 0, roadW, height);

      // Glowing crimson-orange side guardrails
      const railGrad = ctx.createLinearGradient(0, 0, 0, height);
      railGrad.addColorStop(0, '#ff1e2d');
      railGrad.addColorStop(0.5, '#ff6a00');
      railGrad.addColorStop(1, '#ff1e2d');
      ctx.fillStyle = railGrad;
      ctx.fillRect(roadX - 5, 0, 5, height);
      ctx.fillRect(roadX + roadW, 0, 5, height);

      // Lane dashes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let i = 1; i < LANE_COUNT; i++) {
        const lx = roadX + i * laneW;
        for (let y = s.roadScroll - 80; y < height; y += 80) {
          ctx.fillRect(lx - 2, y, 4, 38);
        }
      }

      // Render road items
      for (const item of s.items) {
        const ix = roadX + (item.lane + 0.5) * laneW;
        if (item.kind === 'coin') {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(ix, item.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.arc(ix - 3, item.y - 3, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'ramp') {
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(ix - 26, item.y - 16, 52, 34);
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(ix, item.y - 10);
          ctx.lineTo(ix + 14, item.y + 8);
          ctx.lineTo(ix - 14, item.y + 8);
          ctx.closePath();
          ctx.fill();
        } else if (item.kind === 'barrier') {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(ix - 30, item.y - 12, 60, 24);
          ctx.fillStyle = '#fef2f2';
          for (let b = -24; b < 24; b += 16) {
            ctx.fillRect(ix + b, item.y - 12, 8, 24);
          }
        } else if (item.kind === 'traffic') {
          ctx.fillStyle = item.color || '#38bdf8';
          ctx.beginPath();
          ctx.roundRect(ix - 20, item.y - 32, 40, 64, 9);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ix - 14, item.y - 14, 28, 18);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(ix - 15, item.y + 24, 9, 5);
          ctx.fillRect(ix + 6, item.y + 24, 9, 5);
        }
      }

      // Render particles
      for (const p of s.particles) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Render player coupe
      const carPx = roadX + s.carX * roadW;
      const airScale = s.airTime > 0 ? 1 + Math.sin((s.airTime / 0.85) * Math.PI) * 0.38 : 1;

      if (s.invulnTimer <= 0 || Math.floor(now / 80) % 2 === 0) {
        ctx.save();
        ctx.translate(carPx, carY);
        ctx.rotate(s.carTilt);
        ctx.scale(airScale, airScale);

        // Headlight beams cutting into midnight asphalt
        const beamGrad = ctx.createLinearGradient(0, -34, 0, -165);
        beamGrad.addColorStop(0, 'rgba(255, 214, 150, 0.26)');
        beamGrad.addColorStop(1, 'rgba(255, 106, 0, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(-16, -34);
        ctx.lineTo(-42, -165);
        ctx.lineTo(42, -165);
        ctx.lineTo(16, -34);
        ctx.closePath();
        ctx.fill();

        // Ground shadow when jumping
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.beginPath();
        ctx.roundRect(-24, -26 + (airScale - 1) * 28, 48, 72, 12);
        ctx.fill();

        // Nitro flame
        if (s.boosting) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(-12, 34);
          ctx.lineTo(0, 62 + Math.random() * 16);
          ctx.lineTo(12, 34);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-5, 34);
          ctx.lineTo(0, 48 + Math.random() * 8);
          ctx.lineTo(5, 34);
          ctx.closePath();
          ctx.fill();
        }

        // Obsidian Crimson-Orange GT Body
        ctx.fillStyle = '#14131a';
        ctx.strokeStyle = '#ff6a00';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-22, -36, 44, 72, 11);
        ctx.fill();
        ctx.stroke();

        // Crimson-to-Orange Center Racing Stripe
        const stripeGrad = ctx.createLinearGradient(0, -35, 0, 35);
        stripeGrad.addColorStop(0, '#ff1e2d');
        stripeGrad.addColorStop(1, '#ff6a00');
        ctx.fillStyle = stripeGrad;
        ctx.fillRect(-5, -35, 10, 70);

        // Windshield
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.roundRect(-15, -15, 30, 18, 4);
        ctx.fill();

        // Headlights
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-17, -36, 9, 4);
        ctx.fillRect(8, -36, 9, 4);

        // Tail lights
        ctx.fillStyle = '#ff1e2d';
        ctx.fillRect(-17, 30, 11, 5);
        ctx.fillRect(6, 30, 11, 5);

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
    <div className="relative w-full h-full min-h-[500px] bg-[#070913] overflow-hidden select-none">
      <canvas ref={canvasRef} data-testid="game-canvas" className="w-full h-full block" />

      {/* Playing HUD */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div className="hub-hud-chip rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">Score</div>
              <div className="font-mono-num text-2xl font-bold text-white leading-tight">{hud.score.toLocaleString()}</div>
              <div className="text-xs text-zinc-400 font-mono-num">Combo ×{hud.combo}</div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hub-hud-chip rounded-xl px-3.5 py-2 text-right">
                <div className="text-[10px] uppercase tracking-wider text-[#ff8524] font-bold">Nitro</div>
                <div className="w-28 h-2 bg-zinc-900 rounded-full overflow-hidden mt-1.5 ring-1 ring-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-[#ff1e2d] to-[#ff6a00]"
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
                <div className="text-xs text-zinc-300 font-mono-num mt-1">{hud.speedKmh} km/h</div>
              </div>

              <div className="hub-hud-chip rounded-xl px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">Armor</div>
                <div className="flex items-center gap-1.5 mt-1.5">
                  {[0, 1, 2].map((idx) => (
                    <span
                      key={idx}
                      className={`w-3.5 h-3.5 rounded-sm border ${
                        idx < hud.shield
                          ? 'bg-gradient-to-br from-[#ff1e2d] to-[#ff6a00] border-[#ff9238]'
                          : 'bg-zinc-900 border-zinc-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <span className="text-[11px] text-zinc-300 bg-[#09080d]/85 border border-white/10 px-3.5 py-1 rounded-full">
              A/D Steer · Hold Space Nitro · Blue Ramps Jump · R Restart · Esc Pause
            </span>
          </div>
        </div>
      )}

      {/* Title Screen — Radial Vignette Keeps Live Midnight Highway Visible */}
      {phase === 'title' && (
        <div className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-5">
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              Nitro Drift{' '}
              <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
                GT
              </span>
            </h2>
            <p className="text-sm text-zinc-200 drop-shadow">
              Weave through midnight highway traffic, launch off skyway ramps, and burn Nitro Boost for drift multipliers.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  soundFx.boost();
                  resetRun('playing');
                }}
                className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer whitespace-nowrap"
              >
                Start Race
              </button>
            </div>
            <p className="text-xs text-zinc-300/90">
              A/D or Arrows Steer · Space Nitro Boost · R Quick Restart
            </p>
          </div>
        </div>
      )}

      {/* Paused Modal */}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">Race Paused</h3>
              <div className="flex flex-col gap-2.5">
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
                  Restart Run
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6">
          <div className="hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
            <div aria-hidden="true" className="h-[3px] w-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#ff1e2d]" />
            <div className="p-6 space-y-5">
              <div>
                <h3 className="font-display text-3xl text-white">Run Finished</h3>
                <p className="text-xs text-zinc-400 mt-1">Armor depleted on the midnight skyway</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-black/65 border border-white/10 rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">Score</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff8524]">{finalSummary.score.toLocaleString()}</div>
                </div>
                <div className="bg-black/65 border border-white/10 rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">Best</div>
                  <div className="font-mono-num text-lg font-bold text-white">
                    {Math.max(bestScore, finalSummary.score).toLocaleString()}
                  </div>
                </div>
                <div className="bg-black/65 border border-white/10 rounded-xl p-2.5">
                  <div className="text-[11px] text-zinc-400">Distance</div>
                  <div className="font-mono-num text-lg font-bold text-[#ff3b30]">{finalSummary.distanceM}m</div>
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  soundFx.boost();
                  resetRun('playing');
                }}
                className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Race Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
