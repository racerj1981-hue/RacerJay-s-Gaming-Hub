import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameLevelProgress } from '../types';
import {
  TD_COLS,
  TD_MAX_WAVES,
  TD_PATH_TILE_SET,
  TD_PATH_WAYPOINTS,
  TD_ROWS,
  TD_STARTING_LIVES,
  TD_STARTING_SCRAP,
  TOWER_BLUEPRINTS,
  TdWaveSpawnSpec,
  TowerTypeId,
  buildWaveEnemyQueue,
  canBuildOnTile,
  computeWaveClearBonus,
  getTowerBlueprint,
  getTowerEffectiveStats,
  getTowerSellRefund,
  getTowerUpgradeCost,
  selectFirstTargetInRange,
} from '../utils/bastionTdLogic';
import { FastForward, Pause, Play, RotateCcw, Shield, Sparkles, Trash2, ArrowUpCircle } from 'lucide-react';

interface BastionTdGameProps {
  onScoreChange?: (score: number) => void;
  onRunEnd?: (score: number) => void;
  onLevelProgress?: (progress: GameLevelProgress) => void;
  soundEnabled: boolean;
  bestScore?: number;
  autostart?: boolean;
}

type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

interface PlacedTower {
  id: number;
  col: number;
  row: number;
  type: TowerTypeId;
  level: number;
  invested: number;
  cooldown: number;
  angle: number;
  recoil: number;
}

interface ActiveEnemy {
  id: number;
  kind: TdWaveSpawnSpec['kind'];
  x: number; // grid units (center of tile is col + 0.5)
  y: number;
  waypointIdx: number;
  progress: number;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  damageToBase: number;
  radius: number;
  color: string;
  slowFactor: number;
  slowTimer: number;
  hitFlash: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number;
  damage: number;
  color: string;
  life: number;
}

interface BeamEffect {
  points: [number, number][];
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

interface RingEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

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

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface HudState {
  scrap: number;
  lives: number;
  wave: number;
  score: number;
  best: number;
  waveActive: boolean;
  speedMult: 1 | 2;
  selectedBuildType: TowerTypeId;
  selectedTower: {
    id: number;
    type: TowerTypeId;
    name: string;
    level: number;
    damage: number;
    range: number;
    upgradeCost: number | null;
    sellRefund: number;
  } | null;
  banner: string | null;
}

const TILE = 60;
const CANVAS_W = TD_COLS * TILE;
const CANVAS_H = TD_ROWS * TILE;
const PARTICLE_POOL = 180;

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

export const BastionTdGame: React.FC<BastionTdGameProps> = ({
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
  const [hud, setHud] = useState<HudState>({
    scrap: TD_STARTING_SCRAP,
    lives: TD_STARTING_LIVES,
    wave: 0,
    score: 0,
    best: bestScore,
    waveActive: false,
    speedMult: 1,
    selectedBuildType: 'pulse',
    selectedTower: null,
    banner: null,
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

  const worldRef = useRef({
    scrap: TD_STARTING_SCRAP,
    lives: TD_STARTING_LIVES,
    wave: 0,
    score: 0,
    speedMult: 1 as 1 | 2,
    selectedBuildType: 'pulse' as TowerTypeId,
    selectedTowerId: null as number | null,
    hoverTile: null as { col: number; row: number } | null,
    towers: [] as PlacedTower[],
    enemies: [] as ActiveEnemy[],
    spawnQueue: [] as TdWaveSpawnSpec[],
    spawnTimer: 0,
    waveActive: false,
    nextEntityId: 1,
    projectiles: [] as Projectile[],
    beams: [] as BeamEffect[],
    rings: [] as RingEffect[],
    floats: [] as FloatingText[],
    particles: Array.from({ length: PARTICLE_POOL }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      color: '#ff6a00',
      life: 0,
      maxLife: 0.35,
    })),
    bannerText: null as string | null,
    bannerTimer: 0,
    shakeTime: 0,
    shakeMag: 0,
    time: 0,
  });

  const playTone = useCallback(
    (freq: number, dur: number, type: OscillatorType = 'triangle', gainVal = 0.06, endFreq?: number) => {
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
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    },
    []
  );

  const spawnParticles = useCallback((px: number, py: number, color: string, count: number, speed = 130) => {
    const pool = worldRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i += 1) {
      const p = pool[i];
      if (!p.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 28 + Math.random() * speed;
        p.active = true;
        p.x = px;
        p.y = py;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.size = 2.2 + Math.random() * 3.2;
        p.color = color;
        p.maxLife = 0.22 + Math.random() * 0.26;
        p.life = p.maxLife;
        spawned += 1;
      }
    }
  }, []);

  const syncHud = useCallback(() => {
    const w = worldRef.current;
    const best = Math.max(bestScoreRef.current, w.score);
    bestScoreRef.current = best;

    const sel = w.selectedTowerId !== null ? w.towers.find((t) => t.id === w.selectedTowerId) ?? null : null;
    let selectedTower: HudState['selectedTower'] = null;
    if (sel) {
      const bp = getTowerBlueprint(sel.type);
      const eff = getTowerEffectiveStats(sel.type, sel.level);
      selectedTower = {
        id: sel.id,
        type: sel.type,
        name: bp.name,
        level: sel.level,
        damage: eff.damage,
        range: eff.range,
        upgradeCost: getTowerUpgradeCost(sel.type, sel.level),
        sellRefund: getTowerSellRefund(sel.invested),
      };
    }

    setHud({
      scrap: w.scrap,
      lives: w.lives,
      wave: w.wave,
      score: w.score,
      best,
      waveActive: w.waveActive,
      speedMult: w.speedMult,
      selectedBuildType: w.selectedBuildType,
      selectedTower,
      banner: w.bannerTimer > 0 ? w.bannerText : null,
    });
  }, []);

  const showBanner = useCallback((text: string, duration = 1.6) => {
    const w = worldRef.current;
    w.bannerText = text;
    w.bannerTimer = duration;
    syncHud();
  }, [syncHud]);

  const endRun = useCallback(
    (won: boolean) => {
      const w = worldRef.current;
      if (won) {
        w.score += w.lives * 50 + w.scrap;
      }
      const nextPhase: GamePhase = won ? 'victory' : 'gameover';
      phaseRef.current = nextPhase;
      setPhase(nextPhase);
      playTone(won ? 520 : 190, 0.35, won ? 'triangle' : 'sawtooth', 0.09, won ? 880 : 65);
      onScoreChangeRef.current?.(w.score);
      onRunEndRef.current?.(w.score);
      syncHud();
    },
    [playTone, syncHud]
  );

  const startGame = useCallback(() => {
    const w = worldRef.current;
    w.scrap = TD_STARTING_SCRAP;
    w.lives = TD_STARTING_LIVES;
    w.wave = 0;
    w.score = 0;
    w.speedMult = 1;
    w.selectedBuildType = 'pulse';
    w.selectedTowerId = null;
    w.towers = [];
    w.enemies = [];
    w.spawnQueue = [];
    w.spawnTimer = 0;
    w.waveActive = false;
    w.nextEntityId = 1;
    w.projectiles = [];
    w.beams = [];
    w.rings = [];
    w.floats = [];
    w.bannerText = 'DEPLOY TURRETS & CALL WAVE 1';
    w.bannerTimer = 2.0;
    w.shakeTime = 0;
    for (const p of w.particles) p.active = false;

    phaseRef.current = 'playing';
    setPhase('playing');
    onLevelProgressRef.current?.({
      unlockedLevel: 1,
      currentLevel: 1,
      highestLevel: 1,
      label: 'Wave',
    });
    playTone(360, 0.14, 'triangle', 0.075, 580);
    syncHud();
  }, [playTone, syncHud]);

  const callNextWave = useCallback(() => {
    const w = worldRef.current;
    if (phaseRef.current !== 'playing') return;
    if (w.wave >= TD_MAX_WAVES) return;

    // Allow early wave call if spawn queue is already empty (grants a small scrap bonus!)
    if (w.waveActive) {
      if (w.spawnQueue.length > 0) return;
      w.scrap += 20;
      w.floats.push({
        x: CANVAS_W * 0.5,
        y: 64,
        text: '+20 EARLY CALL',
        color: '#facc15',
        life: 1.0,
        maxLife: 1.0,
      });
    }

    w.wave += 1;
    const queue = buildWaveEnemyQueue(w.wave);
    w.spawnQueue.push(...queue);
    w.spawnTimer = 0.15;
    w.waveActive = true;

    onLevelProgressRef.current?.({
      unlockedLevel: w.wave,
      currentLevel: w.wave,
      highestLevel: w.wave,
      label: 'Wave',
    });

    if (w.wave % 5 === 0) {
      showBanner(`WAVE ${w.wave} — DREADNOUGHT BOSS!`, 2.2);
      playTone(160, 0.3, 'sawtooth', 0.08, 110);
    } else {
      showBanner(`WAVE ${w.wave} / ${TD_MAX_WAVES}`, 1.35);
      playTone(460, 0.12, 'triangle', 0.07, 640);
    }
    syncHud();
  }, [playTone, showBanner, syncHud]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      phaseRef.current = 'paused';
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      phaseRef.current = 'playing';
      setPhase('playing');
    }
  }, []);

  const toggleSpeed = useCallback(() => {
    const w = worldRef.current;
    w.speedMult = w.speedMult === 1 ? 2 : 1;
    playTone(w.speedMult === 2 ? 620 : 380, 0.06, 'sine', 0.045);
    syncHud();
  }, [playTone, syncHud]);

  const selectBuildType = useCallback((type: TowerTypeId) => {
    const w = worldRef.current;
    w.selectedBuildType = type;
    w.selectedTowerId = null;
    syncHud();
  }, [syncHud]);

  const upgradeSelectedTower = useCallback(() => {
    const w = worldRef.current;
    if (w.selectedTowerId === null) return;
    const tower = w.towers.find((t) => t.id === w.selectedTowerId);
    if (!tower) return;
    const cost = getTowerUpgradeCost(tower.type, tower.level);
    if (cost === null || w.scrap < cost) return;
    w.scrap -= cost;
    tower.level += 1;
    tower.invested += cost;
    const cx = (tower.col + 0.5) * TILE;
    const cy = (tower.row + 0.5) * TILE;
    spawnParticles(cx, cy, '#facc15', 14, 150);
    w.floats.push({
      x: cx,
      y: cy - 18,
      text: `LV ${tower.level}!`,
      color: '#fde047',
      life: 0.9,
      maxLife: 0.9,
    });
    playTone(540, 0.14, 'triangle', 0.08, 840);
    syncHud();
  }, [playTone, spawnParticles, syncHud]);

  const sellSelectedTower = useCallback(() => {
    const w = worldRef.current;
    if (w.selectedTowerId === null) return;
    const idx = w.towers.findIndex((t) => t.id === w.selectedTowerId);
    if (idx === -1) return;
    const [tower] = w.towers.splice(idx, 1);
    const refund = getTowerSellRefund(tower.invested);
    w.scrap += refund;
    w.selectedTowerId = null;
    const cx = (tower.col + 0.5) * TILE;
    const cy = (tower.row + 0.5) * TILE;
    spawnParticles(cx, cy, '#34d399', 10, 110);
    w.floats.push({
      x: cx,
      y: cy - 12,
      text: `+${refund}`,
      color: '#34d399',
      life: 0.85,
      maxLife: 0.85,
    });
    playTone(300, 0.09, 'sine', 0.06, 480);
    syncHud();
  }, [playTone, spawnParticles, syncHud]);

  // Autostart support
  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (autostart || params?.get('autostart') === '1') {
      startGame();
    }
  }, [autostart, startGame]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key;
      const lower = key.toLowerCase();

      if (phaseRef.current === 'title' || phaseRef.current === 'gameover' || phaseRef.current === 'victory') {
        if (key === 'Enter' || key === ' ') {
          e.preventDefault();
          startGame();
        }
        return;
      }

      if (lower === 'p' || key === 'Escape') {
        e.preventDefault();
        if (worldRef.current.selectedTowerId !== null && key === 'Escape') {
          worldRef.current.selectedTowerId = null;
          syncHud();
          return;
        }
        togglePause();
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (key === '1') selectBuildType('pulse');
      else if (key === '2') selectBuildType('cryo');
      else if (key === '3') selectBuildType('rail');
      else if (key === '4') selectBuildType('tesla');
      else if (key === ' ') {
        e.preventDefault();
        callNextWave();
      } else if (lower === 'f') {
        toggleSpeed();
      } else if (lower === 'u') {
        upgradeSelectedTower();
      } else if (key === 'Backspace' || lower === 'x') {
        sellSelectedTower();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    callNextWave,
    selectBuildType,
    sellSelectedTower,
    startGame,
    syncHud,
    togglePause,
    toggleSpeed,
    upgradeSelectedTower,
  ]);

  const getCanvasTile = (e: React.MouseEvent<HTMLCanvasElement>): { col: number; row: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const col = Math.floor(((e.clientX - rect.left) * scaleX) / TILE);
    const row = Math.floor(((e.clientY - rect.top) * scaleY) / TILE);
    if (col < 0 || col >= TD_COLS || row < 0 || row >= TD_ROWS) return null;
    return { col, row };
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    worldRef.current.hoverTile = getCanvasTile(e);
  };

  const handleCanvasLeave = () => {
    worldRef.current.hoverTile = null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    const tile = getCanvasTile(e);
    if (!tile) return;

    const w = worldRef.current;
    const existing = w.towers.find((t) => t.col === tile.col && t.row === tile.row);
    if (existing) {
      w.selectedTowerId = w.selectedTowerId === existing.id ? null : existing.id;
      playTone(420, 0.04, 'sine', 0.04);
      syncHud();
      return;
    }

    if (!canBuildOnTile(tile.col, tile.row)) {
      w.selectedTowerId = null;
      syncHud();
      return;
    }

    const bp = getTowerBlueprint(w.selectedBuildType);
    if (w.scrap < bp.cost) {
      showBanner(`NEED ${bp.cost} SCRAP FOR ${bp.name.toUpperCase()}`, 1.1);
      playTone(170, 0.08, 'square', 0.05, 130);
      return;
    }

    w.scrap -= bp.cost;
    const placed: PlacedTower = {
      id: w.nextEntityId++,
      col: tile.col,
      row: tile.row,
      type: bp.id,
      level: 1,
      invested: bp.cost,
      cooldown: 0,
      angle: 0,
      recoil: 0,
    };
    w.towers.push(placed);
    w.selectedTowerId = placed.id;

    const cx = (tile.col + 0.5) * TILE;
    const cy = (tile.row + 0.5) * TILE;
    spawnParticles(cx, cy, bp.color, 12, 120);
    w.rings.push({
      x: cx,
      y: cy,
      radius: 8,
      maxRadius: TILE * 0.72,
      color: bp.color,
      life: 0.25,
      maxLife: 0.25,
    });
    playTone(340, 0.09, 'triangle', 0.075, 520);
    syncHud();
  };

  // Main 60fps tactical simulation + Canvas2D renderer
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const damageEnemy = (enemy: ActiveEnemy, dmg: number) => {
      const w = worldRef.current;
      enemy.hp -= dmg;
      enemy.hitFlash = 0.1;
      if (enemy.hp <= 0) {
        w.scrap += enemy.reward;
        const pts = enemy.kind === 'boss' ? 400 : enemy.kind === 'tank' ? 85 : 35;
        w.score += pts;
        onScoreChangeRef.current?.(w.score);
        const px = enemy.x * TILE;
        const py = enemy.y * TILE;
        spawnParticles(px, py, enemy.color, enemy.kind === 'boss' ? 28 : 11, enemy.kind === 'boss' ? 210 : 130);
        w.floats.push({
          x: px,
          y: py - 10,
          text: `+${enemy.reward}`,
          color: '#fbbf24',
          life: 0.7,
          maxLife: 0.7,
        });
        if (enemy.kind === 'boss') {
          w.shakeMag = 7;
          w.shakeTime = 0.24;
          playTone(120, 0.28, 'sawtooth', 0.09, 48);
        } else {
          playTone(260, 0.055, 'triangle', 0.04, 150);
        }
        return true;
      }
      return false;
    };

    const tick = (now: number) => {
      const rawDt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const w = worldRef.current;
      w.time += rawDt;

      let hudDirty = false;

      if (phaseRef.current === 'playing') {
        const dt = rawDt * w.speedMult;

        // Spawning enemies
        if (w.spawnQueue.length > 0) {
          w.spawnTimer -= dt;
          if (w.spawnTimer <= 0) {
            const spec = w.spawnQueue.shift()!;
            const [sx, sy] = TD_PATH_WAYPOINTS[0];
            w.enemies.push({
              id: w.nextEntityId++,
              kind: spec.kind,
              x: sx + 0.5,
              y: sy + 0.5,
              waypointIdx: 1,
              progress: 0,
              hp: spec.hp,
              maxHp: spec.hp,
              speed: spec.speed,
              reward: spec.reward,
              damageToBase: spec.damageToBase,
              radius: spec.radius,
              color: spec.color,
              slowFactor: 1,
              slowTimer: 0,
              hitFlash: 0,
            });
            w.spawnTimer = spec.kind === 'boss' ? 1.3 : spec.kind === 'scout' ? 0.52 : 0.74;
          }
        }

        // Move enemies along waypoints
        for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
          const e = w.enemies[i];
          if (e.hp <= 0) {
            w.enemies.splice(i, 1);
            continue;
          }
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - rawDt);
          if (e.slowTimer > 0) {
            e.slowTimer -= dt;
            if (e.slowTimer <= 0) e.slowFactor = 1;
          }

          let remainingMove = e.speed * e.slowFactor * dt;
          while (remainingMove > 0 && e.waypointIdx < TD_PATH_WAYPOINTS.length) {
            const [wx, wy] = TD_PATH_WAYPOINTS[e.waypointIdx];
            const tx = wx + 0.5;
            const ty = wy + 0.5;
            const dx = tx - e.x;
            const dy = ty - e.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= remainingMove) {
              e.x = tx;
              e.y = ty;
              e.progress += dist;
              remainingMove -= dist;
              e.waypointIdx += 1;
            } else {
              e.x += (dx / dist) * remainingMove;
              e.y += (dy / dist) * remainingMove;
              e.progress += remainingMove;
              remainingMove = 0;
            }
          }

          // Reached Bastion Core
          if (e.waypointIdx >= TD_PATH_WAYPOINTS.length) {
            w.lives = Math.max(0, w.lives - e.damageToBase);
            w.shakeMag = 6;
            w.shakeTime = 0.2;
            const [bx, by] = TD_PATH_WAYPOINTS[TD_PATH_WAYPOINTS.length - 1];
            spawnParticles((bx + 0.5) * TILE, (by + 0.5) * TILE, '#ef4444', 14, 160);
            playTone(140, 0.2, 'sawtooth', 0.08, 70);
            w.enemies.splice(i, 1);
            hudDirty = true;
            if (w.lives <= 0) {
              endRun(false);
              break;
            }
          }
        }

        // Towers target & fire
        if (phaseRef.current === 'playing') {
          for (const tower of w.towers) {
            if (tower.recoil > 0) tower.recoil = Math.max(0, tower.recoil - dt * 5);
            if (tower.cooldown > 0) {
              tower.cooldown -= dt;
              continue;
            }

            const bp = getTowerBlueprint(tower.type);
            const stats = getTowerEffectiveStats(tower.type, tower.level);
            const tx = tower.col + 0.5;
            const ty = tower.row + 0.5;

            const target = selectFirstTargetInRange(tx, ty, stats.range, w.enemies);
            if (!target) continue;

            const enemyObj = w.enemies.find((e) => e.id === target.id);
            if (!enemyObj) continue;

            tower.angle = Math.atan2(enemyObj.y - ty, enemyObj.x - tx);
            tower.cooldown = 1 / stats.fireRate;
            tower.recoil = 1;

            if (tower.type === 'pulse') {
              const spd = 12.5;
              const dx = enemyObj.x - tx;
              const dy = enemyObj.y - ty;
              const d = Math.max(0.01, Math.hypot(dx, dy));
              w.projectiles.push({
                x: tx + Math.cos(tower.angle) * 0.34,
                y: ty + Math.sin(tower.angle) * 0.34,
                vx: (dx / d) * spd,
                vy: (dy / d) * spd,
                targetId: enemyObj.id,
                damage: stats.damage,
                color: bp.accent,
                life: 0.7,
              });
              playTone(540, 0.04, 'triangle', 0.03, 360);
            } else if (tower.type === 'cryo') {
              // Frost AoE burst around tower
              w.rings.push({
                x: tx * TILE,
                y: ty * TILE,
                radius: 10,
                maxRadius: stats.range * TILE,
                color: '#38bdf8',
                life: 0.34,
                maxLife: 0.34,
              });
              const r2 = stats.range * stats.range;
              for (const candidate of w.enemies) {
                if (candidate.hp <= 0) continue;
                const d2 = (candidate.x - tx) ** 2 + (candidate.y - ty) ** 2;
                if (d2 <= r2) {
                  candidate.slowFactor = Math.min(candidate.slowFactor, bp.slowFactor ?? 0.55);
                  candidate.slowTimer = Math.max(candidate.slowTimer, bp.slowDurationSec ?? 2.2);
                  if (damageEnemy(candidate, stats.damage)) {
                    hudDirty = true;
                  }
                }
              }
              playTone(760, 0.09, 'sine', 0.04, 420);
            } else if (tower.type === 'rail') {
              // Instant high-damage sniper beam
              w.beams.push({
                points: [
                  [(tx + Math.cos(tower.angle) * 0.35) * TILE, (ty + Math.sin(tower.angle) * 0.35) * TILE],
                  [enemyObj.x * TILE, enemyObj.y * TILE],
                ],
                color: '#fef08a',
                width: 4.2,
                life: 0.18,
                maxLife: 0.18,
              });
              spawnParticles(enemyObj.x * TILE, enemyObj.y * TILE, '#facc15', 7, 130);
              if (damageEnemy(enemyObj, stats.damage)) {
                hudDirty = true;
              }
              playTone(880, 0.12, 'sawtooth', 0.045, 220);
            } else if (tower.type === 'tesla') {
              // Chain lightning across up to chainCount targets
              const hitIds = new Set<number>([enemyObj.id]);
              const chainPoints: [number, number][] = [
                [tx * TILE, ty * TILE],
                [enemyObj.x * TILE, enemyObj.y * TILE],
              ];
              if (damageEnemy(enemyObj, stats.damage)) hudDirty = true;

              let current = enemyObj;
              const maxChains = Math.max(1, stats.chainCount);
              for (let c = 1; c < maxChains; c += 1) {
                let nextTarget: ActiveEnemy | null = null;
                let bestDist2 = 2.6 * 2.6;
                for (const cand of w.enemies) {
                  if (cand.hp <= 0 || hitIds.has(cand.id)) continue;
                  const d2 = (cand.x - current.x) ** 2 + (cand.y - current.y) ** 2;
                  if (d2 <= bestDist2) {
                    bestDist2 = d2;
                    nextTarget = cand;
                  }
                }
                if (!nextTarget) break;
                hitIds.add(nextTarget.id);
                chainPoints.push([nextTarget.x * TILE, nextTarget.y * TILE]);
                if (damageEnemy(nextTarget, Math.round(stats.damage * 0.85))) hudDirty = true;
                current = nextTarget;
              }
              w.beams.push({
                points: chainPoints,
                color: '#c084fc',
                width: 3,
                life: 0.19,
                maxLife: 0.19,
              });
              playTone(680, 0.075, 'square', 0.035, 940);
            }
          }

          // Update projectiles
          for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
            const proj = w.projectiles[i];
            proj.life -= dt;
            const target = w.enemies.find((e) => e.id === proj.targetId && e.hp > 0);
            if (target) {
              const dx = target.x - proj.x;
              const dy = target.y - proj.y;
              const dist = Math.hypot(dx, dy);
              const step = 12.5 * dt;
              if (dist <= step + target.radius * 0.6) {
                spawnParticles(target.x * TILE, target.y * TILE, proj.color, 4, 85);
                if (damageEnemy(target, proj.damage)) hudDirty = true;
                w.projectiles.splice(i, 1);
                continue;
              }
              proj.x += (dx / dist) * step;
              proj.y += (dy / dist) * step;
            } else {
              proj.x += proj.vx * dt;
              proj.y += proj.vy * dt;
            }
            if (proj.life <= 0) {
              w.projectiles.splice(i, 1);
            }
          }

          // Clean up slain enemies & check wave completion
          for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
            if (w.enemies[i].hp <= 0) {
              w.enemies.splice(i, 1);
              hudDirty = true;
            }
          }

          if (w.waveActive && w.spawnQueue.length === 0 && w.enemies.length === 0) {
            w.waveActive = false;
            const bonus = computeWaveClearBonus(w.wave);
            w.scrap += bonus;
            w.score += w.wave * 120;
            onScoreChangeRef.current?.(w.score);
            hudDirty = true;

            if (w.wave >= TD_MAX_WAVES) {
              endRun(true);
            } else {
              w.bannerText = `WAVE ${w.wave} CLEARED  +${bonus} SCRAP`;
              w.bannerTimer = 1.9;
              playTone(520, 0.2, 'triangle', 0.08, 780);
            }
          }
        }
      }

      // VFX timers
      if (w.shakeTime > 0) w.shakeTime = Math.max(0, w.shakeTime - rawDt);
      if (w.bannerTimer > 0) {
        w.bannerTimer = Math.max(0, w.bannerTimer - rawDt);
        if (w.bannerTimer === 0) hudDirty = true;
      }
      for (let i = w.beams.length - 1; i >= 0; i -= 1) {
        w.beams[i].life -= rawDt;
        if (w.beams[i].life <= 0) w.beams.splice(i, 1);
      }
      for (let i = w.rings.length - 1; i >= 0; i -= 1) {
        const r = w.rings[i];
        r.life -= rawDt;
        const t = 1 - Math.max(0, r.life / r.maxLife);
        r.radius = 8 + (r.maxRadius - 8) * t;
        if (r.life <= 0) w.rings.splice(i, 1);
      }
      for (let i = w.floats.length - 1; i >= 0; i -= 1) {
        const f = w.floats[i];
        f.life -= rawDt;
        f.y -= 28 * rawDt;
        if (f.life <= 0) w.floats.splice(i, 1);
      }
      for (const p of w.particles) {
        if (!p.active) continue;
        p.life -= rawDt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }

      if (hudDirty) {
        syncHud();
      }

      // Render Canvas2D Tactical Battlefield
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          if (w.shakeTime > 0) {
            ctx.translate((Math.random() - 0.5) * 2 * w.shakeMag, (Math.random() - 0.5) * 2 * w.shakeMag);
          }

          // Obsidian grid floor
          ctx.fillStyle = '#0c0f17';
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

          for (let r = 0; r < TD_ROWS; r += 1) {
            for (let c = 0; c < TD_COLS; c += 1) {
              const isPath = TD_PATH_TILE_SET.has(`${c},${r}`);
              const x = c * TILE;
              const y = r * TILE;
              if (isPath) {
                ctx.fillStyle = '#181c29';
                ctx.fillRect(x, y, TILE, TILE);
              } else {
                ctx.fillStyle = (c + r) % 2 === 0 ? '#0f131e' : '#111622';
                ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
                ctx.strokeStyle = 'rgba(255,255,255,0.035)';
                ctx.lineWidth = 1;
                ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
                // Corner build-pad rivets
                ctx.fillStyle = 'rgba(255,255,255,0.09)';
                ctx.fillRect(x + 6, y + 6, 2, 2);
                ctx.fillRect(x + TILE - 8, y + TILE - 8, 2, 2);
              }
            }
          }

          // Energy road center conduit & animated flow pulse
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          TD_PATH_WAYPOINTS.forEach(([wx, wy], idx) => {
            const px = (wx + 0.5) * TILE;
            const py = (wy + 0.5) * TILE;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = 'rgba(255, 106, 0, 0.2)';
          ctx.lineWidth = 22;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 145, 55, 0.55)';
          ctx.lineWidth = 3;
          ctx.setLineDash([12, 16]);
          ctx.lineDashOffset = -w.time * 48;
          ctx.stroke();
          ctx.restore();

          // Entry Portal & Bastion Reactor Core
          const [startX, startY] = TD_PATH_WAYPOINTS[0];
          const [endX, endY] = TD_PATH_WAYPOINTS[TD_PATH_WAYPOINTS.length - 1];
          const pulse = 0.78 + Math.sin(w.time * 4.2) * 0.22;

          // Spawn gate
          ctx.save();
          ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
          ctx.beginPath();
          ctx.arc((startX + 0.5) * TILE, (startY + 0.5) * TILE, 21 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();

          // Bastion Reactor Core
          ctx.save();
          const coreX = (endX + 0.5) * TILE;
          const coreY = (endY + 0.5) * TILE;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.beginPath();
          ctx.arc(coreX, coreY, 23 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(coreX, coreY, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Hover placement preview
          if (phaseRef.current === 'playing' && w.hoverTile) {
            const { col, row } = w.hoverTile;
            const occupied = w.towers.some((t) => t.col === col && t.row === row);
            if (!occupied && canBuildOnTile(col, row)) {
              const bp = getTowerBlueprint(w.selectedBuildType);
              const affordable = w.scrap >= bp.cost;
              const cx = (col + 0.5) * TILE;
              const cy = (row + 0.5) * TILE;
              ctx.save();
              ctx.beginPath();
              ctx.arc(cx, cy, bp.range * TILE, 0, Math.PI * 2);
              ctx.fillStyle = affordable ? 'rgba(56, 189, 248, 0.08)' : 'rgba(239, 68, 68, 0.08)';
              ctx.fill();
              ctx.strokeStyle = affordable ? bp.color : '#ef4444';
              ctx.lineWidth = 1.5;
              ctx.setLineDash([6, 5]);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = affordable ? `${bp.color}44` : 'rgba(239,68,68,0.28)';
              ctx.fillRect(col * TILE + 6, row * TILE + 6, TILE - 12, TILE - 12);
              ctx.restore();
            }
          }

          // Selected tower range ring
          if (w.selectedTowerId !== null) {
            const sel = w.towers.find((t) => t.id === w.selectedTowerId);
            if (sel) {
              const bp = getTowerBlueprint(sel.type);
              const stats = getTowerEffectiveStats(sel.type, sel.level);
              const cx = (sel.col + 0.5) * TILE;
              const cy = (sel.row + 0.5) * TILE;
              ctx.save();
              ctx.beginPath();
              ctx.arc(cx, cy, stats.range * TILE, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
              ctx.fill();
              ctx.strokeStyle = bp.accent;
              ctx.lineWidth = 1.8;
              ctx.stroke();
              ctx.restore();
            }
          }

          // Draw Placed Towers
          for (const tower of w.towers) {
            const bp = getTowerBlueprint(tower.type);
            const cx = (tower.col + 0.5) * TILE;
            const cy = (tower.row + 0.5) * TILE;

            ctx.save();
            // Base pedestal
            ctx.fillStyle = '#1b2030';
            ctx.strokeStyle = w.selectedTowerId === tower.id ? '#ffffff' : bp.color;
            ctx.lineWidth = w.selectedTowerId === tower.id ? 2.4 : 1.8;
            ctx.beginPath();
            ctx.roundRect(cx - 21, cy - 21, 42, 42, 8);
            ctx.fill();
            ctx.stroke();

            // Rotating weapon assembly
            ctx.translate(cx, cy);
            ctx.rotate(tower.angle);
            const recoilOffset = tower.recoil * 4;

            if (tower.type === 'pulse') {
              ctx.fillStyle = bp.color;
              ctx.fillRect(2 - recoilOffset, -7, 19, 5);
              ctx.fillRect(2 - recoilOffset, 2, 19, 5);
              ctx.fillStyle = bp.accent;
              ctx.beginPath();
              ctx.arc(0, 0, 10, 0, Math.PI * 2);
              ctx.fill();
            } else if (tower.type === 'cryo') {
              ctx.fillStyle = bp.color;
              ctx.beginPath();
              for (let s = 0; s < 6; s += 1) {
                const ang = (s * Math.PI) / 3;
                const rx = Math.cos(ang) * 14;
                const ry = Math.sin(ang) * 14;
                if (s === 0) ctx.moveTo(rx, ry);
                else ctx.lineTo(rx, ry);
              }
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#e0f2fe';
              ctx.beginPath();
              ctx.arc(0, 0, 6, 0, Math.PI * 2);
              ctx.fill();
            } else if (tower.type === 'rail') {
              ctx.fillStyle = '#272c3f';
              ctx.fillRect(-6, -7, 16, 14);
              ctx.fillStyle = bp.color;
              ctx.fillRect(4 - recoilOffset, -3.2, 24, 6.4);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(10 - recoilOffset, -1, 16, 2);
            } else {
              // Tesla coil
              ctx.strokeStyle = bp.accent;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.arc(0, 0, 12, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = bp.color;
              ctx.beginPath();
              ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            // Level pips (1..3)
            for (let lvl = 0; lvl < tower.level; lvl += 1) {
              ctx.fillStyle = '#facc15';
              ctx.fillRect(cx - 12 + lvl * 9, cy + 14, 6, 3.5);
            }
          }

          // Shockwave & Frost Rings
          for (const r of w.rings) {
            const alpha = Math.max(0, r.life / r.maxLife);
            ctx.save();
            ctx.strokeStyle = r.color;
            ctx.globalAlpha = alpha * 0.75;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Enemies
          for (const e of w.enemies) {
            const px = e.x * TILE;
            const py = e.y * TILE;
            const rad = e.radius * TILE;

            ctx.save();
            if (e.slowTimer > 0) {
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.arc(px, py, rad + 4, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
            ctx.beginPath();
            if (e.kind === 'boss') {
              for (let s = 0; s < 8; s += 1) {
                const ang = (s * Math.PI) / 4 + w.time * 0.8;
                const rVal = s % 2 === 0 ? rad : rad * 0.76;
                const x = px + Math.cos(ang) * rVal;
                const y = py + Math.sin(ang) * rVal;
                if (s === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.closePath();
            } else if (e.kind === 'tank') {
              ctx.roundRect(px - rad, py - rad, rad * 2, rad * 2, 5);
            } else {
              ctx.arc(px, py, rad, 0, Math.PI * 2);
            }
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.45)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Health bar
            if (e.hp < e.maxHp || e.kind === 'boss') {
              const bw = Math.max(24, rad * 2.1);
              const ratio = Math.max(0, e.hp / e.maxHp);
              ctx.fillStyle = 'rgba(0,0,0,0.75)';
              ctx.fillRect(px - bw * 0.5, py - rad - 9, bw, 4.5);
              ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#facc15' : '#ef4444';
              ctx.fillRect(px - bw * 0.5, py - rad - 9, bw * ratio, 4.5);
            }
            ctx.restore();
          }

          // Projectiles
          for (const proj of w.projectiles) {
            ctx.fillStyle = proj.color;
            ctx.beginPath();
            ctx.arc(proj.x * TILE, proj.y * TILE, 4.2, 0, Math.PI * 2);
            ctx.fill();
          }

          // Laser & Chain Lightning Beams
          for (const b of w.beams) {
            const alpha = Math.max(0, b.life / b.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = b.width;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            b.points.forEach(([bx, by], idx) => {
              if (idx === 0) ctx.moveTo(bx, by);
              else {
                // Slight jagged lightning offset for Tesla chains
                const prev = b.points[idx - 1];
                const midX = (prev[0] + bx) * 0.5 + (Math.random() - 0.5) * 10;
                const midY = (prev[1] + by) * 0.5 + (Math.random() - 0.5) * 10;
                ctx.lineTo(midX, midY);
                ctx.lineTo(bx, by);
              }
            });
            ctx.stroke();
            ctx.restore();
          }

          // Particles
          for (const p of w.particles) {
            if (!p.active) continue;
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
          ctx.globalAlpha = 1;

          // Floating texts
          ctx.font = '800 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          for (const f of w.floats) {
            ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y);
          }
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [endRun, playTone, spawnParticles, syncHud]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#07090f] p-3 select-none">
      {/* Top Compact Tactical HUD */}
      <div className="mb-2 flex w-full max-w-[860px] items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d111b] px-3.5 py-2 text-xs text-white">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Scrap </span>
            <span className="font-black tabular-nums text-amber-400">{hud.scrap}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Core </span>
            <span className="font-black tabular-nums text-cyan-300">{hud.lives}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Wave </span>
            <span className="font-black tabular-nums text-white">{hud.wave}/{TD_MAX_WAVES}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Score </span>
            <span className="font-black tabular-nums text-emerald-300">{hud.score.toLocaleString()}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {phase === 'playing' && (
            <>
              <button
                type="button"
                onClick={callNextWave}
                disabled={hud.wave >= TD_MAX_WAVES}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white transition hover:brightness-110 disabled:opacity-40"
              >
                <Play className="h-3 w-3 fill-current" />
                {hud.wave === 0 ? 'Start Wave 1' : hud.waveActive ? 'Next Wave' : `Call Wave ${hud.wave + 1}`}
              </button>
              <button
                type="button"
                onClick={toggleSpeed}
                className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                  hud.speedMult === 2
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <FastForward className="h-3 w-3" />
                {hud.speedMult}x
              </button>
              <button
                type="button"
                onClick={togglePause}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-300 hover:bg-white/10"
              >
                <Pause className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Tactical Grid Canvas */}
      <div className="relative flex aspect-[14/9] max-h-[calc(100%-108px)] w-full max-w-[860px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e16] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onMouseMove={handleCanvasMove}
          onMouseLeave={handleCanvasLeave}
          onClick={handleCanvasClick}
          className="h-full w-full cursor-crosshair object-contain"
        />

        {/* Wave / Action Banner */}
        {hud.banner && phase === 'playing' && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <div className="rounded-lg border border-amber-400/40 bg-[#0c0f17]/90 px-4 py-1 text-xs font-black uppercase tracking-widest text-amber-300 shadow-lg">
              {hud.banner}
            </div>
          </div>
        )}

        {/* Title Overlay */}
        {phase === 'title' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 px-6 text-center">
            <svg
              viewBox="0 0 360 90"
              className="mb-3 h-20 w-80 drop-shadow-[0_6px_20px_rgba(56,189,248,0.4)]"
              aria-label="Bastion TD"
            >
              <defs>
                <linearGradient id="bastionTitleGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="50%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#ff7a18" />
                </linearGradient>
              </defs>
              <text
                x="180"
                y="46"
                textAnchor="middle"
                fill="url(#bastionTitleGrad)"
                fontFamily="system-ui, sans-serif"
                fontWeight="900"
                fontSize="38"
                letterSpacing="5"
              >
                BASTION
              </text>
              <text
                x="180"
                y="76"
                textAnchor="middle"
                fill="#ff8a2b"
                fontFamily="system-ui, sans-serif"
                fontWeight="900"
                fontSize="20"
                letterSpacing="9"
              >
                TOWER DEFENSE
              </text>
            </svg>
            <p className="mb-5 text-xs font-medium text-zinc-300">
              4 Turrets • Lv 1–3 Upgrades • 15 Waves with Dreadnought Bosses
            </p>
            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-7 py-3 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_24px_rgba(56,189,248,0.45)] transition hover:brightness-110 active:scale-95"
            >
              <Shield className="h-4 w-4" />
              Deploy Defense
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {phase === 'paused' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 px-6 text-center">
            <div className="text-2xl font-black uppercase tracking-widest text-white">Paused</div>
            <div className="mt-1 text-xs text-zinc-400">
              Wave {hud.wave}/{TD_MAX_WAVES} • Core Integrity {hud.lives}
            </div>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-cyan-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={startGame}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-zinc-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            </div>
          </div>
        )}

        {/* Victory / Game Over Overlay */}
        {(phase === 'gameover' || phase === 'victory') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 px-6 text-center">
            <div
              className={`text-xs font-black uppercase tracking-[0.25em] ${
                phase === 'victory' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {phase === 'victory' ? 'Bastion Secured' : 'Core Breached'}
            </div>
            <div className="mt-1 text-3xl font-black tabular-nums text-white">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-2 flex items-center gap-4 text-xs text-zinc-300">
              <span>Wave <strong className="text-amber-300">{hud.wave}/{TD_MAX_WAVES}</strong></span>
              <span>Best <strong className="text-cyan-300">{hud.best.toLocaleString()}</strong></span>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={startGame}
              className="mt-6 flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* Bottom Build / Inspector Dock */}
      <div className="mt-2 flex w-full max-w-[860px] flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d111b] px-3 py-2 text-white">
        <div className="flex flex-wrap items-center gap-2">
          {TOWER_BLUEPRINTS.map((bp) => {
            const active = hud.selectedBuildType === bp.id && !hud.selectedTower;
            const affordable = hud.scrap >= bp.cost;
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() => selectBuildType(bp.id)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                } ${affordable ? 'opacity-100' : 'opacity-55'}`}
              >
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-black text-black"
                  style={{ backgroundColor: bp.color }}
                >
                  {bp.hotkey}
                </span>
                <div>
                  <div className="text-[11px] font-bold leading-tight text-white">{bp.name}</div>
                  <div className="text-[10px] font-semibold text-amber-300">{bp.cost} Scrap</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Tower Upgrade / Sell Bar */}
        {hud.selectedTower ? (
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs">
            <div className="pr-1">
              <div className="text-[11px] font-bold text-white">
                {hud.selectedTower.name}{' '}
                <span className="text-amber-300">Lv {hud.selectedTower.level}</span>
              </div>
              <div className="text-[10px] text-zinc-400">
                DMG {hud.selectedTower.damage} • RNG {hud.selectedTower.range}
              </div>
            </div>
            {hud.selectedTower.upgradeCost !== null ? (
              <button
                type="button"
                onClick={upgradeSelectedTower}
                disabled={hud.scrap < hud.selectedTower.upgradeCost}
                className="flex cursor-pointer items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-black text-black transition hover:bg-amber-400 disabled:opacity-40"
              >
                <ArrowUpCircle className="h-3.5 w-3.5" />
                Up ({hud.selectedTower.upgradeCost})
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-black uppercase text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Max
              </span>
            )}
            <button
              type="button"
              onClick={sellSelectedTower}
              className="flex cursor-pointer items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-300 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3 w-3" />+{hud.selectedTower.sellRefund}
            </button>
          </div>
        ) : (
          <div className="text-[11px] text-zinc-400">
            Click grid tile to build • <strong className="text-zinc-200">[1-4]</strong> Turret •{' '}
            <strong className="text-zinc-200">[Space]</strong> Wave
          </div>
        )}
      </div>
    </div>
  );
};
