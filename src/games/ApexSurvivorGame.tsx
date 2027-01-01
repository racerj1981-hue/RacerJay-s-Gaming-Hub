import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { GameComponentProps, GamePhase } from './gameProps';
import {
  applySurvivorUpgrade,
  computeSurvivorScore,
  computeWaveDifficulty,
  createInitialLoadout,
  EnemyArchetype,
  getEnemyStats,
  pickEnemyArchetype,
  rollUpgradeChoices,
  SurvivorLoadout,
  SurvivorUpgradeDef,
  UpgradeId,
  xpRequiredForRunLevel,
} from '../utils/apexSurvivorEngine';
import { soundFx } from '../utils/sound';

const ARENA_HALF = 980;
const PARTICLE_POOL_SIZE = 180;

interface SimEnemy {
  id: number;
  kind: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  xpValue: number;
  scoreValue: number;
  color: string;
  hitFlash: number;
  koTimer: number; // > 0 means dissolving
  aiTimer: number;
  telegraphTimer: number;
  aimAngle: number;
  orbitDir: 1 | -1;
}

interface SimBolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  fromEnemy: boolean;
  life: number;
  color: string;
}

interface SimShard {
  x: number;
  y: number;
  value: number;
  color: string;
  life: number;
}

interface SimArcFx {
  points: [number, number][];
  life: number;
  color: string;
}

interface SimNovaFx {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface HudSnapshot {
  score: number;
  best: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  wave: number;
  level: number;
  xp: number;
  xpNext: number;
  kills: number;
  elapsedSec: number;
  dashReadyRatio: number;
  bossHpRatio: number | null;
}

export const ApexSurvivorGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  autostart = false,
  isPausedExternally = false,
  onLevelProgress,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [muted, setMuted] = useState(!soundFx.enabled);
  const [upgradeChoices, setUpgradeChoices] = useState<SurvivorUpgradeDef[] | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    best: bestScore,
    hp: 100,
    maxHp: 100,
    trailHp: 100,
    wave: 1,
    level: 1,
    xp: 0,
    xpNext: xpRequiredForRunLevel(1),
    kills: 0,
    elapsedSec: 0,
    dashReadyRatio: 1,
    bossHpRatio: null,
  });
  const [finalSnapshot, setFinalSnapshot] = useState<{
    score: number;
    best: number;
    wave: number;
    kills: number;
    level: number;
    elapsedSec: number;
  } | null>(null);

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const upgradeOpenRef = useRef(false);
  upgradeOpenRef.current = Boolean(upgradeChoices);
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = Math.max(bestScoreRef.current, bestScore);

  const callbacksRef = useRef({ onScoreChange, onRunEnd, onLevelProgress });
  callbacksRef.current = { onScoreChange, onRunEnd, onLevelProgress };

  const simRef = useRef({
    playerX: 0,
    playerY: 0,
    playerVx: 0,
    playerVy: 0,
    playerAngle: 0,
    invulnTimer: 0,
    dashTimer: 0,
    dashCooldownLeft: 0,
    dashDirX: 1,
    dashDirY: 0,
    fireCooldown: 0,
    arcCooldown: 1.2,
    novaCooldown: 2.5,
    bladeAngle: 0,
    loadout: createInitialLoadout() as SurvivorLoadout,
    trailHp: 100,
    xp: 0,
    level: 1,
    kills: 0,
    elapsedSec: 0,
    lastWaveReported: 1,
    nextBossAt: 45,
    spawnTimer: 1.8,
    score: 0,
    lastReportedScore: 0,
    hitstop: 0,
    trauma: 0,
    nextEntityId: 1,
    enemies: [] as SimEnemy[],
    bolts: [] as SimBolt[],
    shards: [] as SimShard[],
    arcs: [] as SimArcFx[],
    novas: [] as SimNovaFx[],
    particles: Array.from({ length: PARTICLE_POOL_SIZE }, (): PooledParticle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0,
      maxLife: 0.4,
      color: '#ff6a00',
    })),
    particleCursor: 0,
    hudTimer: 0,
    titleOrbit: 0,
    keys: new Set<string>(),
    dashBuffered: 0,
    defeatDelay: 0,
  });

  const emitParticles = useCallback(
    (x: number, y: number, count: number, color: string, speedMin = 60, speedMax = 240, size = 3.5) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i += 1) {
        const p = sim.particles[sim.particleCursor];
        sim.particleCursor = (sim.particleCursor + 1) % PARTICLE_POOL_SIZE;
        const a = Math.random() * Math.PI * 2;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(a) * spd;
        p.vy = Math.sin(a) * spd;
        p.size = size * (0.7 + Math.random() * 0.7);
        p.maxLife = 0.24 + Math.random() * 0.34;
        p.life = p.maxLife;
        p.color = color;
      }
    },
    []
  );

  const resetRun = useCallback(() => {
    const sim = simRef.current;
    sim.playerX = 0;
    sim.playerY = 0;
    sim.playerVx = 0;
    sim.playerVy = 0;
    sim.playerAngle = 0;
    sim.invulnTimer = 1.2;
    sim.dashTimer = 0;
    sim.dashCooldownLeft = 0;
    sim.fireCooldown = 0.15;
    sim.arcCooldown = 1.4;
    sim.novaCooldown = 2.4;
    sim.bladeAngle = 0;
    sim.loadout = createInitialLoadout();
    sim.trailHp = 100;
    sim.xp = 0;
    sim.level = 1;
    sim.kills = 0;
    sim.elapsedSec = 0;
    sim.lastWaveReported = 1;
    sim.nextBossAt = 45;
    sim.spawnTimer = 0.25;
    sim.score = 0;
    sim.lastReportedScore = 0;
    sim.hitstop = 0;
    sim.trauma = 0;
    sim.enemies = [];
    sim.bolts = [];
    sim.shards = [];
    sim.arcs = [];
    sim.novas = [];
    sim.dashBuffered = 0;
    sim.defeatDelay = 0;
    sim.keys.clear();
    for (const p of sim.particles) p.active = false;

    setUpgradeChoices(null);
    setFinalSnapshot(null);
    setHud({
      score: 0,
      best: bestScoreRef.current,
      hp: 100,
      maxHp: 100,
      trailHp: 100,
      wave: 1,
      level: 1,
      xp: 0,
      xpNext: xpRequiredForRunLevel(1),
      kills: 0,
      elapsedSec: 0,
      dashReadyRatio: 1,
      bossHpRatio: null,
    });
  }, []);

  const startGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    resetRun();
    soundFx.uiLaunch();
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, [resetRun]);

  const selectUpgrade = useCallback((id: UpgradeId) => {
    const sim = simRef.current;
    sim.loadout = applySurvivorUpgrade(sim.loadout, id);
    sim.trailHp = Math.max(sim.trailHp, sim.loadout.hp);
    sim.invulnTimer = Math.max(sim.invulnTimer, 0.75);
    sim.keys.clear();
    soundFx.levelUp();
    emitParticles(sim.playerX, sim.playerY, 22, '#facc15', 90, 290, 4.5);
    upgradeOpenRef.current = false;
    setUpgradeChoices(null);
  }, [emitParticles]);

  const togglePause = useCallback(() => {
    if (upgradeOpenRef.current) return;
    if (phaseRef.current === 'playing') {
      simRef.current.keys.clear();
      phaseRef.current = 'paused';
      document.body.dataset.state = 'paused';
      setPhase('paused');
      soundFx.uiClick();
    } else if (phaseRef.current === 'paused') {
      simRef.current.keys.clear();
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
      soundFx.uiClick();
    }
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
    return () => {
      delete document.body.dataset.state;
    };
  }, [phase]);

  useEffect(() => {
    if (isPausedExternally && phaseRef.current === 'playing') {
      simRef.current.keys.clear();
      phaseRef.current = 'paused';
      document.body.dataset.state = 'paused';
      setPhase('paused');
    }
  }, [isPausedExternally]);

  useEffect(() => {
    if (autostart) {
      startGame();
    }
  }, [autostart, startGame]);

  // Unified keyboard listener & focus-loss release
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key.toLowerCase();

      if (phaseRef.current === 'title' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (phaseRef.current === 'gameover' && (code === 'Enter' || code === 'Space' || key === 'r')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (upgradeOpenRef.current) {
        if (key === '1' || key === '2' || key === '3') {
          e.preventDefault();
          const idx = Number(key) - 1;
          setUpgradeChoices((choices) => {
            if (choices && choices[idx]) {
              selectUpgrade(choices[idx].id);
            }
            return choices;
          });
        }
        return;
      }

      if (key === 'p' || code === 'Escape') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (key === 'r' && (phaseRef.current === 'playing' || phaseRef.current === 'paused')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (key === 'm') {
        const next = !soundFx.enabled;
        soundFx.enabled = next;
        setMuted(!next);
        return;
      }

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
        phaseRef.current === 'playing'
      ) {
        e.preventDefault();
      }

      if (!e.repeat && (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')) {
        simRef.current.dashBuffered = 0.14;
      }
      simRef.current.keys.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys.delete(e.code);
    };

    const clearInputs = () => {
      simRef.current.keys.clear();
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
  }, [selectUpgrade, startGame, togglePause]);

  // Main 60fps simulation & renderer loop (mounted once)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = Math.max(320, container.clientWidth);
    let height = Math.max(240, container.clientHeight);
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const syncCanvasSize = () => {
      width = Math.max(320, container.clientWidth);
      height = Math.max(240, container.clientHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    syncCanvasSize();

    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const spawnEnemy = (kind: EnemyArchetype) => {
      const sim = simRef.current;
      const diff = computeWaveDifficulty(sim.elapsedSec);
      const stats = getEnemyStats(kind, diff);
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.min(540, Math.max(width, height) * 0.56 + 70);
      const sx = Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, sim.playerX + Math.cos(angle) * dist));
      const sy = Math.max(-ARENA_HALF + 40, Math.min(ARENA_HALF - 40, sim.playerY + Math.sin(angle) * dist));
      sim.enemies.push({
        id: sim.nextEntityId++,
        kind,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        radius: stats.radius,
        hp: stats.hp,
        maxHp: stats.hp,
        speed: stats.speed,
        contactDamage: stats.contactDamage,
        xpValue: stats.xpValue,
        scoreValue: stats.scoreValue,
        color: stats.color,
        hitFlash: 0,
        koTimer: 0,
        aiTimer: 1.2 + Math.random() * 1.1,
        telegraphTimer: 0,
        aimAngle: 0,
        orbitDir: Math.random() > 0.5 ? 1 : -1,
      });
    };

    const damageEnemy = (e: SimEnemy, dmg: number, knockX: number, knockY: number, isHeavy = false) => {
      if (e.koTimer > 0) return;
      const sim = simRef.current;
      e.hp -= dmg;
      e.hitFlash = 0.065;
      e.vx += knockX;
      e.vy += knockY;
      emitParticles(e.x, e.y, isHeavy ? 10 : 5, e.color, 65, 220, isHeavy ? 4 : 2.8);

      if (e.hp <= 0) {
        e.hp = 0;
        e.koTimer = 0.28;
        sim.kills += 1;
        sim.shards.push({
          x: e.x,
          y: e.y,
          value: e.xpValue,
          color: e.kind === 'boss' ? '#facc15' : e.kind === 'juggernaut' ? '#38bdf8' : '#34d399',
          life: 24,
        });
        emitParticles(e.x, e.y, e.kind === 'boss' ? 28 : 14, e.color, 90, 310, e.kind === 'boss' ? 5.2 : 3.6);
        if (e.kind === 'boss' || e.kind === 'juggernaut') {
          sim.hitstop = Math.max(sim.hitstop, 0.055);
          sim.trauma = Math.min(1, sim.trauma + (e.kind === 'boss' ? 0.65 : 0.32));
          soundFx.crash();
        } else {
          sim.trauma = Math.min(1, sim.trauma + 0.12);
          soundFx.hit();
        }
      }
    };

    const damagePlayer = (amount: number) => {
      const sim = simRef.current;
      if (sim.invulnTimer > 0 || sim.dashTimer > 0 || sim.defeatDelay > 0) return;
      sim.loadout.hp = Math.max(0, sim.loadout.hp - amount);
      sim.invulnTimer = 0.55;
      sim.hitstop = 0.045;
      sim.trauma = Math.min(1, sim.trauma + 0.55);
      emitParticles(sim.playerX, sim.playerY, 18, '#ff2229', 90, 290, 4.2);
      soundFx.gameOver();

      if (sim.loadout.hp <= 0) {
        sim.defeatDelay = 0.5;
      }
    };

    const stepSimulation = (dt: number) => {
      const sim = simRef.current;

      // Always decay screen shake & update particles in real dt
      sim.trauma = Math.max(0, sim.trauma - dt * 1.9);
      sim.trailHp += (sim.loadout.hp - sim.trailHp) * Math.min(1, dt * 4.5);

      for (const p of sim.particles) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
        }
      }

      for (let i = sim.arcs.length - 1; i >= 0; i -= 1) {
        sim.arcs[i].life -= dt;
        if (sim.arcs[i].life <= 0) sim.arcs.splice(i, 1);
      }
      for (let i = sim.novas.length - 1; i >= 0; i -= 1) {
        const n = sim.novas[i];
        n.life -= dt;
        n.radius += (n.maxRadius - n.radius) * Math.min(1, dt * 11);
        if (n.life <= 0) sim.novas.splice(i, 1);
      }

      if (sim.defeatDelay > 0) {
        sim.defeatDelay -= dt;
        if (sim.defeatDelay <= 0) {
          const finalScore = computeSurvivorScore(sim.kills, sim.elapsedSec, sim.level);
          const nextBest = Math.max(bestScoreRef.current, finalScore);
          bestScoreRef.current = nextBest;
          const diff = computeWaveDifficulty(sim.elapsedSec);
          setFinalSnapshot({
            score: finalScore,
            best: nextBest,
            wave: diff.wave,
            kills: sim.kills,
            level: sim.level,
            elapsedSec: Math.floor(sim.elapsedSec),
          });
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
          callbacksRef.current.onRunEnd(finalScore, false);
        }
        return;
      }

      if (sim.hitstop > 0) {
        sim.hitstop = Math.max(0, sim.hitstop - dt);
        return;
      }

      sim.elapsedSec += dt;
      sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
      sim.dashCooldownLeft = Math.max(0, sim.dashCooldownLeft - dt);
      sim.dashBuffered = Math.max(0, sim.dashBuffered - dt);
      sim.bladeAngle += dt * 3.8;

      // Player movement
      let ix = 0;
      let iy = 0;
      if (sim.keys.has('KeyW') || sim.keys.has('ArrowUp')) iy -= 1;
      if (sim.keys.has('KeyS') || sim.keys.has('ArrowDown')) iy += 1;
      if (sim.keys.has('KeyA') || sim.keys.has('ArrowLeft')) ix -= 1;
      if (sim.keys.has('KeyD') || sim.keys.has('ArrowRight')) ix += 1;
      const mag = Math.hypot(ix, iy);
      if (mag > 0) {
        ix /= mag;
        iy /= mag;
        sim.playerAngle = Math.atan2(iy, ix);
      }

      // Phase Dash trigger
      if (sim.dashBuffered > 0 && sim.dashCooldownLeft <= 0 && sim.dashTimer <= 0) {
        sim.dashBuffered = 0;
        sim.dashTimer = 0.16;
        sim.dashCooldownLeft = sim.loadout.dashCooldown;
        sim.dashDirX = mag > 0 ? ix : Math.cos(sim.playerAngle);
        sim.dashDirY = mag > 0 ? iy : Math.sin(sim.playerAngle);
        emitParticles(sim.playerX, sim.playerY, 14, '#38bdf8', 70, 240, 4);
        soundFx.boost();
      }

      if (sim.dashTimer > 0) {
        sim.dashTimer -= dt;
        sim.playerVx = sim.dashDirX * 720;
        sim.playerVy = sim.dashDirY * 720;
        emitParticles(sim.playerX, sim.playerY, 2, '#ff8a2b', 20, 70, 3);
      } else {
        const targetVx = ix * sim.loadout.moveSpeed;
        const targetVy = iy * sim.loadout.moveSpeed;
        const accel = Math.min(1, dt * 15);
        sim.playerVx += (targetVx - sim.playerVx) * accel;
        sim.playerVy += (targetVy - sim.playerVy) * accel;
      }

      sim.playerX = Math.max(-ARENA_HALF + 20, Math.min(ARENA_HALF - 20, sim.playerX + sim.playerVx * dt));
      sim.playerY = Math.max(-ARENA_HALF + 20, Math.min(ARENA_HALF - 20, sim.playerY + sim.playerVy * dt));

      // Wave spawner
      const diff = computeWaveDifficulty(sim.elapsedSec);
      if (diff.wave > sim.lastWaveReported) {
        sim.lastWaveReported = diff.wave;
        callbacksRef.current.onLevelProgress?.({
          unlockedLevel: diff.wave,
          currentLevel: diff.wave,
          highestLevel: diff.wave,
          label: 'Wave',
        });
      }

      if (sim.elapsedSec >= sim.nextBossAt) {
        sim.nextBossAt += 45;
        spawnEnemy('boss');
        sim.trauma = Math.min(1, sim.trauma + 0.35);
      }

      sim.spawnTimer -= dt;
      if (sim.spawnTimer <= 0 && sim.enemies.length < diff.maxActiveEnemies) {
        sim.spawnTimer = diff.spawnIntervalSec;
        spawnEnemy(pickEnemyArchetype(diff, Math.random()));
      }

      // Auto-fire split plasma bolts at nearest active enemy
      sim.fireCooldown -= dt;
      if (sim.fireCooldown <= 0) {
        let nearest: SimEnemy | null = null;
        let bestD2 = 520 * 520;
        for (const e of sim.enemies) {
          if (e.koTimer > 0) continue;
          const d2 = (e.x - sim.playerX) ** 2 + (e.y - sim.playerY) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            nearest = e;
          }
        }
        if (nearest) {
          sim.fireCooldown = sim.loadout.fireInterval;
          const baseAngle = Math.atan2(nearest.y - sim.playerY, nearest.x - sim.playerX);
          const count = sim.loadout.boltCount;
          const spread = 0.14;
          for (let i = 0; i < count; i += 1) {
            const offset = (i - (count - 1) / 2) * spread;
            const ang = baseAngle + offset;
            sim.bolts.push({
              x: sim.playerX + Math.cos(ang) * 18,
              y: sim.playerY + Math.sin(ang) * 18,
              vx: Math.cos(ang) * 560,
              vy: Math.sin(ang) * 560,
              radius: 5.5,
              damage: sim.loadout.boltDamage,
              fromEnemy: false,
              life: 1.25,
              color: '#ff8a2b',
            });
          }
          soundFx.laser();
        }
      }

      // Chain Lightning weapon
      if (sim.loadout.arcTargets > 0) {
        sim.arcCooldown -= dt;
        if (sim.arcCooldown <= 0) {
          const candidates = sim.enemies
            .filter((e) => e.koTimer <= 0 && Math.hypot(e.x - sim.playerX, e.y - sim.playerY) < 380)
            .sort(
              (a, b) =>
                Math.hypot(a.x - sim.playerX, a.y - sim.playerY) -
                Math.hypot(b.x - sim.playerX, b.y - sim.playerY)
            )
            .slice(0, sim.loadout.arcTargets);
          if (candidates.length > 0) {
            sim.arcCooldown = 1.85;
            const pts: [number, number][] = [[sim.playerX, sim.playerY]];
            for (const target of candidates) {
              pts.push([target.x, target.y]);
              damageEnemy(target, sim.loadout.arcDamage, 0, 0, false);
            }
            sim.arcs.push({ points: pts, life: 0.22, color: '#c084fc' });
            soundFx.score();
          }
        }
      }

      // Solar Nova Ring weapon
      if (sim.loadout.novaRadius > 0) {
        sim.novaCooldown -= dt;
        if (sim.novaCooldown <= 0) {
          sim.novaCooldown = 3.1;
          sim.novas.push({
            x: sim.playerX,
            y: sim.playerY,
            radius: 20,
            maxRadius: sim.loadout.novaRadius,
            life: 0.34,
          });
          for (const e of sim.enemies) {
            if (e.koTimer > 0) continue;
            const dx = e.x - sim.playerX;
            const dy = e.y - sim.playerY;
            const dist = Math.hypot(dx, dy);
            if (dist <= sim.loadout.novaRadius && dist > 0.01) {
              damageEnemy(e, sim.loadout.novaDamage, (dx / dist) * 240, (dy / dist) * 240, true);
            }
          }
          soundFx.boost();
        }
      }

      // Orbital Saw Blades collision
      if (sim.loadout.bladeCount > 0) {
        const orbitR = 76;
        for (let b = 0; b < sim.loadout.bladeCount; b += 1) {
          const ang = sim.bladeAngle + (b * Math.PI * 2) / sim.loadout.bladeCount;
          const bx = sim.playerX + Math.cos(ang) * orbitR;
          const by = sim.playerY + Math.sin(ang) * orbitR;
          for (const e of sim.enemies) {
            if (e.koTimer > 0 || e.hitFlash > 0) continue;
            const dx = e.x - bx;
            const dy = e.y - by;
            if (dx * dx + dy * dy < (e.radius + 14) ** 2) {
              const dist = Math.max(1, Math.hypot(dx, dy));
              damageEnemy(e, sim.loadout.bladeDamage, (dx / dist) * 140, (dy / dist) * 140, false);
            }
          }
        }
      }

      // Update bolts
      for (let i = sim.bolts.length - 1; i >= 0; i -= 1) {
        const b = sim.bolts[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0) {
          sim.bolts.splice(i, 1);
          continue;
        }
        if (b.fromEnemy) {
          const d2 = (b.x - sim.playerX) ** 2 + (b.y - sim.playerY) ** 2;
          if (d2 < (b.radius + 14) ** 2) {
            sim.bolts.splice(i, 1);
            damagePlayer(b.damage);
          }
        } else {
          let hit = false;
          for (const e of sim.enemies) {
            if (e.koTimer > 0) continue;
            const d2 = (b.x - e.x) ** 2 + (b.y - e.y) ** 2;
            if (d2 < (b.radius + e.radius) ** 2) {
              damageEnemy(e, b.damage, b.vx * 0.14, b.vy * 0.14, false);
              hit = true;
              break;
            }
          }
          if (hit) sim.bolts.splice(i, 1);
        }
      }

      // Update enemies (3 distinct movement/attack policies + boss)
      let activeAttackers = 0;
      for (let i = sim.enemies.length - 1; i >= 0; i -= 1) {
        const e = sim.enemies[i];
        e.hitFlash = Math.max(0, e.hitFlash - dt);

        if (e.koTimer > 0) {
          e.koTimer -= dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.vx *= 0.88;
          e.vy *= 0.88;
          if (e.koTimer <= 0) sim.enemies.splice(i, 1);
          continue;
        }

        const dx = sim.playerX - e.x;
        const dy = sim.playerY - e.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const nx = dx / dist;
        const ny = dy / dist;

        if (e.kind === 'swarmer') {
          // Policy 1: Zig-zag flanking swarmer
          const weave = Math.sin(sim.elapsedSec * 5 + e.id) * 0.35;
          const vx = (nx - ny * weave) * e.speed;
          const vy = (ny + nx * weave) * e.speed;
          e.vx += (vx - e.vx) * Math.min(1, dt * 7);
          e.vy += (vy - e.vy) * Math.min(1, dt * 7);
        } else if (e.kind === 'sniper') {
          // Policy 2: Kiter / orbiter with 0.65s telegraphed laser bolt
          const idealDist = 250;
          const radial = dist > idealDist + 35 ? 1 : dist < idealDist - 40 ? -0.9 : 0;
          const tx = -ny * e.orbitDir;
          const ty = nx * e.orbitDir;
          const vx = (nx * radial + tx * 0.85) * e.speed;
          const vy = (ny * radial + ty * 0.85) * e.speed;
          e.vx += (vx - e.vx) * Math.min(1, dt * 6);
          e.vy += (vy - e.vy) * Math.min(1, dt * 6);

          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            e.vx *= 0.82;
            e.vy *= 0.82;
            if (e.telegraphTimer <= 0) {
              sim.bolts.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(e.aimAngle) * 340,
                vy: Math.sin(e.aimAngle) * 340,
                radius: 6,
                damage: 14,
                fromEnemy: true,
                life: 1.9,
                color: '#e879f9',
              });
              e.aiTimer = 2.6 + Math.random() * 0.9;
            }
          } else {
            e.aiTimer -= dt;
            if (e.aiTimer <= 0 && dist < 440 && activeAttackers < 4) {
              activeAttackers += 1;
              e.aimAngle = Math.atan2(dy, dx);
              e.telegraphTimer = 0.65;
            }
          }
        } else {
          // Policy 3 (Juggernaut & Boss): Stalker with 0.6s telegraphed bull-charge
          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            e.vx *= 0.8;
            e.vy *= 0.8;
            if (e.telegraphTimer <= 0) {
              const burst = e.kind === 'boss' ? 420 : 390;
              e.vx = Math.cos(e.aimAngle) * burst;
              e.vy = Math.sin(e.aimAngle) * burst;
              e.aiTimer = e.kind === 'boss' ? 2.4 : 3.1;
              if (e.kind === 'boss') {
                // Boss fires 8-way slow radial burst on charge launch
                for (let k = 0; k < 8; k += 1) {
                  const a = (k * Math.PI) / 4 + sim.elapsedSec;
                  sim.bolts.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(a) * 230,
                    vy: Math.sin(a) * 230,
                    radius: 7,
                    damage: 16,
                    fromEnemy: true,
                    life: 2.2,
                    color: '#ff2229',
                  });
                }
              }
            }
          } else {
            e.aiTimer -= dt;
            e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 3.5);
            e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 3.5);
            if (e.aiTimer <= 0 && dist < 340 && activeAttackers < 3) {
              activeAttackers += 1;
              e.aimAngle = Math.atan2(dy, dx);
              e.telegraphTimer = 0.62;
            }
          }
        }

        e.x = Math.max(-ARENA_HALF + e.radius, Math.min(ARENA_HALF - e.radius, e.x + e.vx * dt));
        e.y = Math.max(-ARENA_HALF + e.radius, Math.min(ARENA_HALF - e.radius, e.y + e.vy * dt));

        // Player contact damage
        const cdx = e.x - sim.playerX;
        const cdy = e.y - sim.playerY;
        if (cdx * cdx + cdy * cdy < (e.radius + 15) ** 2) {
          damagePlayer(e.contactDamage);
        }
      }

      // Collect magnetic XP shards
      for (let i = sim.shards.length - 1; i >= 0; i -= 1) {
        const s = sim.shards[i];
        s.life -= dt;
        if (s.life <= 0) {
          sim.shards.splice(i, 1);
          continue;
        }
        const dx = sim.playerX - s.x;
        const dy = sim.playerY - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist < sim.loadout.magnetRadius && dist > 1) {
          const pull = 440 * dt;
          s.x += (dx / dist) * pull;
          s.y += (dy / dist) * pull;
        }
        if (dist < 22) {
          sim.xp += s.value;
          sim.shards.splice(i, 1);
          soundFx.coinEarned();
          const needed = xpRequiredForRunLevel(sim.level);
          if (sim.xp >= needed) {
            sim.xp -= needed;
            sim.level += 1;
            const choices = rollUpgradeChoices(sim.loadout, 3);
            if (choices.length > 0) {
              sim.keys.clear();
              upgradeOpenRef.current = true;
              setUpgradeChoices(choices);
            }
          }
        }
      }

      // Score calculation & throttled hub reporting
      sim.score = computeSurvivorScore(sim.kills, sim.elapsedSec, sim.level);
      if (sim.score !== sim.lastReportedScore && sim.score - sim.lastReportedScore >= 20) {
        sim.lastReportedScore = sim.score;
        if (sim.score > bestScoreRef.current) bestScoreRef.current = sim.score;
        callbacksRef.current.onScoreChange(sim.score);
      }

      sim.hudTimer += dt;
      if (sim.hudTimer >= 0.08) {
        sim.hudTimer = 0;
        const activeBoss = sim.enemies.find((e) => e.kind === 'boss' && e.koTimer <= 0);
        setHud({
          score: sim.score,
          best: Math.max(bestScoreRef.current, sim.score),
          hp: Math.round(sim.loadout.hp),
          maxHp: sim.loadout.maxHp,
          trailHp: Math.round(sim.trailHp),
          wave: diff.wave,
          level: sim.level,
          xp: sim.xp,
          xpNext: xpRequiredForRunLevel(sim.level),
          kills: sim.kills,
          elapsedSec: Math.floor(sim.elapsedSec),
          dashReadyRatio:
            sim.dashCooldownLeft <= 0
              ? 1
              : Math.max(0, 1 - sim.dashCooldownLeft / sim.loadout.dashCooldown),
          bossHpRatio: activeBoss ? activeBoss.hp / activeBoss.maxHp : null,
        });
      }
    };

    const render = (dt: number) => {
      const sim = simRef.current;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#07070c';
      ctx.fillRect(0, 0, width, height);

      const isTitle = phaseRef.current === 'title';
      if (isTitle) {
        sim.titleOrbit += dt * 0.45;
      }

      const shakeMag = sim.trauma * sim.trauma * 12;
      const shakeX = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
      const shakeY = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;

      const camX = isTitle ? Math.cos(sim.titleOrbit) * 180 : sim.playerX;
      const camY = isTitle ? Math.sin(sim.titleOrbit * 0.8) * 110 : sim.playerY;

      ctx.save();
      ctx.translate(width / 2 - camX + shakeX, height / 2 - camY + shakeY);

      // Tactical Grid Floor
      const gridStep = 72;
      const startX = Math.floor((camX - width / 2) / gridStep) * gridStep;
      const endX = camX + width / 2 + gridStep;
      const startY = Math.floor((camY - height / 2) / gridStep) * gridStep;
      const endY = camY + height / 2 + gridStep;

      ctx.strokeStyle = 'rgba(255, 106, 0, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = startX; gx <= endX; gx += gridStep) {
        ctx.moveTo(gx, startY);
        ctx.lineTo(gx, endY);
      }
      for (let gy = startY; gy <= endY; gy += gridStep) {
        ctx.moveTo(startX, gy);
        ctx.lineTo(endX, gy);
      }
      ctx.stroke();

      // Arena perimeter laser fence
      ctx.strokeStyle = 'rgba(255, 34, 41, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(-ARENA_HALF, -ARENA_HALF, ARENA_HALF * 2, ARENA_HALF * 2);

      // Title backdrop ambient pulse rings & drone showcase
      if (isTitle) {
        for (let i = 0; i < 3; i += 1) {
          const r = 90 + ((sim.titleOrbit * 120 + i * 110) % 330);
          ctx.strokeStyle = `rgba(255, 90, 0, ${Math.max(0, 0.25 - r / 1400)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(camX, camY, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i += 1) {
          const a = sim.titleOrbit * 1.1 + (i * Math.PI * 2) / 8;
          const dx = camX + Math.cos(a) * 230;
          const dy = camY + Math.sin(a) * 160;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 63, 94, 0.5)' : 'rgba(168, 85, 247, 0.5)';
          ctx.beginPath();
          ctx.arc(dx, dy, 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // XP Shards
      for (const s of sim.shards) {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 6);
        ctx.lineTo(s.x + 5, s.y);
        ctx.lineTo(s.x, s.y + 6);
        ctx.lineTo(s.x - 5, s.y);
        ctx.closePath();
        ctx.fill();
      }

      // Solar Nova rings
      for (const n of sim.novas) {
        ctx.strokeStyle = `rgba(250, 204, 21, ${Math.min(1, n.life * 3)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Chain Lightning arcs
      for (const arc of sim.arcs) {
        ctx.strokeStyle = arc.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        arc.points.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px + (Math.random() - 0.5) * 10, py + (Math.random() - 0.5) * 10);
        });
        ctx.stroke();
      }

      // Enemies & Telegraphs
      for (const e of sim.enemies) {
        const alpha = e.koTimer > 0 ? Math.max(0, e.koTimer / 0.28) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;

        // Visible attack telegraph before sniper laser or juggernaut charge
        if (e.telegraphTimer > 0 && e.koTimer <= 0) {
          ctx.strokeStyle = e.kind === 'sniper' ? 'rgba(232, 121, 249, 0.78)' : 'rgba(250, 204, 21, 0.8)';
          ctx.lineWidth = e.kind === 'sniper' ? 2 : 5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(
            e.x + Math.cos(e.aimAngle) * (e.kind === 'sniper' ? 380 : 210),
            e.y + Math.sin(e.aimAngle) * (e.kind === 'sniper' ? 380 : 210)
          );
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.translate(e.x, e.y);
        if (e.koTimer > 0) {
          const s = 1 + (1 - alpha) * 0.45;
          ctx.scale(s, s);
        }

        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.5;

        if (e.kind === 'swarmer') {
          ctx.beginPath();
          ctx.moveTo(e.radius, 0);
          ctx.lineTo(-e.radius * 0.8, -e.radius * 0.85);
          ctx.lineTo(-e.radius * 0.4, 0);
          ctx.lineTo(-e.radius * 0.8, e.radius * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.kind === 'sniper') {
          ctx.beginPath();
          for (let k = 0; k < 6; k += 1) {
            const a = (k * Math.PI) / 3;
            const px = Math.cos(a) * e.radius;
            const py = Math.sin(a) * e.radius;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Juggernaut / Boss armored octagon
          ctx.beginPath();
          for (let k = 0; k < 8; k += 1) {
            const a = (k * Math.PI) / 4 + Math.PI / 8;
            const px = Math.cos(a) * e.radius;
            const py = Math.sin(a) * e.radius;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Core glow
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.arc(0, 0, e.radius * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // HP bar on damaged multi-hit enemies
        if (e.hp < e.maxHp && e.koTimer <= 0) {
          const bw = e.radius * 2.1;
          ctx.fillStyle = 'rgba(0,0,0,0.8)';
          ctx.fillRect(-bw / 2, -e.radius - 10, bw, 4);
          ctx.fillStyle = e.color;
          ctx.fillRect(-bw / 2, -e.radius - 10, bw * (e.hp / e.maxHp), 4);
        }

        ctx.restore();
      }

      // Bolts
      for (const b of sim.bolts) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Orbital Saw Blades
      if (!isTitle && sim.loadout.bladeCount > 0) {
        const orbitR = 76;
        for (let b = 0; b < sim.loadout.bladeCount; b += 1) {
          const ang = sim.bladeAngle + (b * Math.PI * 2) / sim.loadout.bladeCount;
          const bx = sim.playerX + Math.cos(ang) * orbitR;
          const by = sim.playerY + Math.sin(ang) * orbitR;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(sim.bladeAngle * 4);
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          for (let k = 0; k < 8; k += 1) {
            const a = (k * Math.PI) / 4;
            const r = k % 2 === 0 ? 13 : 6;
            if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Player Mech Ship
      if (!isTitle) {
        ctx.save();
        ctx.translate(sim.playerX, sim.playerY);
        ctx.rotate(sim.playerAngle);

        // Dash aura ring
        if (sim.dashTimer > 0) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.stroke();
        }

        const blinking = sim.invulnTimer > 0 && Math.floor(sim.invulnTimer * 18) % 2 === 0;
        ctx.fillStyle = blinking ? '#ffffff' : '#ff5a00';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-14, -14);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cockpit visor
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(4, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Pooled particles
      for (const p of sim.particles) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // Critical Low-HP peripheral vignette
      if (!isTitle && sim.loadout.hp < sim.loadout.maxHp * 0.3) {
        const grad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.25,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.65
        );
        grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
        grad.addColorStop(1, 'rgba(220, 38, 38, 0.32)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      rafId = window.requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (phaseRef.current === 'playing' && !upgradeOpenRef.current) {
        stepSimulation(dt);
      }
      render(dt);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [emitParticles]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      ref={containerRef}
      data-testid="apex-survivor-stage"
      className="relative w-full h-full min-h-[480px] bg-[#07070c] overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* PLAYING HUD — World-matched, zero backdrop-blur, >=85% clear viewport */}
      {phase !== 'title' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left: Vitality Bar + XP Bar */}
            <div className="flex flex-col gap-2 min-w-[200px] sm:min-w-[240px]">
              <div className="rounded-xl bg-[#0b0b12]/90 border border-white/15 px-3 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.85)]">
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <span className="text-[10px] font-display font-bold uppercase tracking-[0.18em] text-zinc-400">
                    HULL HP
                  </span>
                  <span className="font-mono-num text-sm font-black text-white">
                    {hud.hp}/{hud.maxHp}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-black border border-white/10 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-300/65 transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.trailHp / hud.maxHp) * 100))}%` }}
                  />
                  <div
                    className="relative h-full bg-gradient-to-r from-[#ff2229] via-[#ff5a00] to-[#ff8a2b]"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-[10px] font-display font-bold uppercase tracking-[0.16em] text-emerald-300">
                    LVL {hud.level}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-black overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpNext)) * 100))}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] font-bold text-zinc-400">
                    W{hud.wave} · {formatTimer(hud.elapsedSec)}
                  </span>
                </div>
              </div>
            </div>

            {/* Center Boss Bar (only when boss is alive) */}
            {hud.bossHpRatio !== null && (
              <div className="hidden md:flex flex-col items-center gap-1 min-w-[260px] rounded-xl bg-[#16080c]/95 border border-red-500/50 px-3.5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.9)]">
                <span className="text-[10px] font-display font-extrabold uppercase tracking-[0.2em] text-red-400">
                  DREADNOUGHT BOSS
                </span>
                <div className="w-full h-2 rounded-full bg-black overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-amber-400"
                    style={{ width: `${Math.max(0, Math.min(100, hud.bossHpRatio * 100))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Top-Right: Score + Utility Controls */}
            <div className="flex items-start gap-2">
              <div className="rounded-xl bg-[#0b0b12]/90 border border-white/15 px-3.5 py-2 text-right shadow-[0_10px_24px_rgba(0,0,0,0.85)]">
                <div className="text-[10px] font-display font-bold uppercase tracking-[0.18em] text-zinc-400">
                  SCORE · {hud.kills} KILLS
                </div>
                <div className="font-mono-num text-xl font-black text-white leading-none mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    const next = !soundFx.enabled;
                    soundFx.enabled = next;
                    setMuted(!next);
                  }}
                  aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                  title="Mute [M]"
                  className="w-9 h-9 rounded-xl bg-[#0b0b12]/90 border border-white/15 hover:border-[#ff8a2b] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    togglePause();
                  }}
                  aria-label="Pause game (P)"
                  title="Pause [P]"
                  className="w-9 h-9 rounded-xl bg-[#0b0b12]/90 border border-white/15 hover:border-[#ff8a2b] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startGame();
                  }}
                  aria-label="Restart run (R)"
                  title="Restart [R]"
                  className="w-9 h-9 rounded-xl bg-[#0b0b12]/90 border border-white/15 hover:border-[#ff8a2b] text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom-Left Compact Dash Meter */}
          <div className="flex items-end justify-between">
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#0b0b12]/90 border border-white/15 px-3 py-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.85)]">
              <Zap className={`w-3.5 h-3.5 ${hud.dashReadyRatio >= 1 ? 'text-sky-400' : 'text-zinc-500'}`} />
              <span className="text-[10px] font-display font-bold uppercase tracking-[0.14em] text-zinc-300">
                DASH [SPACE]
              </span>
              <div className="w-16 h-1.5 rounded-full bg-black overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{ width: `${Math.round(hud.dashReadyRatio * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {phase === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-between py-10 px-6 bg-gradient-to-b from-[#07070c]/55 via-[#07070c]/30 to-[#07070c]/88">
          <div />
          <div className="flex flex-col items-center text-center gap-5 max-w-md">
            <svg viewBox="0 0 380 86" className="w-[290px] sm:w-[360px] h-auto" aria-label="Apex Survivor">
              <defs>
                <linearGradient id="apexTitleGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ff2229" />
                  <stop offset="55%" stopColor="#ff6a00" />
                  <stop offset="100%" stopColor="#facc15" />
                </linearGradient>
              </defs>
              <polygon points="18,18 36,10 30,28 14,32" fill="#ff5a00" />
              <polygon points="362,18 344,10 350,28 366,32" fill="#facc15" />
              <text
                x="190"
                y="46"
                textAnchor="middle"
                fill="url(#apexTitleGrad)"
                stroke="#050508"
                strokeWidth="7"
                paintOrder="stroke fill"
                style={{ fontFamily: 'Oxanium, sans-serif', fontWeight: 800, fontSize: 42, letterSpacing: '0.06em' }}
              >
                APEX SURVIVOR
              </text>
              <text
                x="190"
                y="72"
                textAnchor="middle"
                fill="#e4e4e7"
                style={{ fontFamily: 'DM Sans, sans-serif', fontWeight: 700, fontSize: 13, letterSpacing: '0.26em' }}
              >
                BULLET-HEAVEN ARENA
              </text>
            </svg>

            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-xl bg-[#ff5a00] hover:bg-[#ff7315] text-white font-display font-extrabold text-base tracking-[0.12em] uppercase shadow-[0_14px_34px_-6px_rgba(255,90,0,0.72)] transition-transform active:scale-95 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              PLAY NOW
            </button>
          </div>

          <p className="text-xs font-medium tracking-wide text-zinc-300/90 text-center">
            WASD / Arrows Move · Auto-Fire Plasma · Space Phase Dash · P Pause
          </p>
        </div>
      )}

      {/* MID-RUN LEVEL-UP UPGRADE PICKER */}
      {upgradeChoices && phase === 'playing' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-black/78">
          <div className="w-full max-w-2xl rounded-2xl bg-[#101016] border border-[#ff8a2b]/50 p-6 shadow-[0_28px_70px_rgba(0,0,0,0.95)] space-y-5">
            <div className="text-center space-y-1">
              <div className="text-xs font-display font-extrabold uppercase tracking-[0.22em] text-amber-300">
                LEVEL {hud.level} REACHED
              </div>
              <h2 className="font-display text-2xl font-black text-white">Choose One Upgrade</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {upgradeChoices.map((u, idx) => {
                const nextRank = (simRef.current.loadout.ranks[u.id] ?? 0) + 1;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => selectUpgrade(u.id)}
                    className="group flex flex-col justify-between text-left rounded-xl bg-[#171720] hover:bg-[#1f1f2c] border border-white/15 hover:border-[#ff8a2b] p-4 transition-all hover:-translate-y-1 cursor-pointer"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[10px] font-display font-extrabold tracking-[0.16em]"
                          style={{ color: u.accent }}
                        >
                          {u.tag} · LV {nextRank}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-zinc-400">
                          [{idx + 1}]
                        </span>
                      </div>
                      <div className="font-display text-base font-extrabold text-white">{u.name}</div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{u.description}</p>
                    </div>
                    <div
                      className="mt-4 h-1 w-full rounded-full opacity-75 group-hover:opacity-100"
                      style={{ backgroundColor: u.accent }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-sm rounded-2xl bg-[#101016] border border-white/15 p-6 text-center space-y-5 shadow-[0_26px_64px_rgba(0,0,0,0.95)]">
            <h2 className="font-display text-2xl font-black text-white tracking-wide uppercase">Paused</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Score</div>
                <div className="font-mono-num text-lg font-black text-white">{hud.score.toLocaleString()}</div>
              </div>
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Wave</div>
                <div className="font-mono-num text-lg font-black text-amber-300">{hud.wave}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-3 rounded-xl bg-[#ff5a00] hover:bg-[#ff7315] text-white font-display font-extrabold text-sm tracking-wider uppercase cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startGame}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 font-semibold text-sm cursor-pointer"
              >
                Restart Run
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {phase === 'gameover' && finalSnapshot && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-md rounded-2xl bg-[#101016] border border-red-500/45 p-6 text-center space-y-5 shadow-[0_28px_72px_rgba(0,0,0,0.96)]">
            <div>
              <div className="text-xs font-display font-extrabold uppercase tracking-[0.2em] text-red-400">
                HULL BREACHED
              </div>
              <h2 className="font-display text-3xl font-black text-white mt-1">Run Complete</h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Score</div>
                <div className="font-mono-num text-lg font-black text-white">
                  {finalSnapshot.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Best</div>
                <div className="font-mono-num text-lg font-black text-amber-300">
                  {finalSnapshot.best.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Kills</div>
                <div className="font-mono-num text-lg font-black text-emerald-300">
                  {finalSnapshot.kills}
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-400">
              Reached Wave {finalSnapshot.wave} · Level {finalSnapshot.level} · Survived{' '}
              {formatTimer(finalSnapshot.elapsedSec)}
            </p>

            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="w-full py-3.5 rounded-xl bg-[#ff5a00] hover:bg-[#ff7315] text-white font-display font-extrabold text-sm tracking-[0.14em] uppercase shadow-[0_12px_28px_-6px_rgba(255,90,0,0.65)] cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
