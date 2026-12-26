import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import {
  DRIVE_MAD_STAGES,
  DriveMadWorld,
  computeStageProgress,
  createDriveMadWorld,
  stepDriveMadWorld,
} from '../utils/driveMadEngine';
import { soundFx } from '../utils/sound';

import { GameLevelProgress } from '../types';

interface DriveMadGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  onEarnBonusXp?: (amount: number, reason: string) => void;
  levelProgress?: GameLevelProgress | null;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  autostart?: boolean;
  isPausedExternally?: boolean;
}

type UiPhase = 'title' | 'playing' | 'paused' | 'stage_clear' | 'wrecked' | 'victory';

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

const PARTICLE_POOL_SIZE = 72;

export const DriveMadGame: React.FC<DriveMadGameProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  onEarnBonusXp,
  levelProgress,
  onLevelProgress,
  autostart = false,
  isPausedExternally = false,
}) => {
  const initialUnlockedIdx = Math.min(
    DRIVE_MAD_STAGES.length - 1,
    Math.max(
      0,
      Math.floor(bestScore / 100),
      (levelProgress?.unlockedLevel ?? 1) - 1
    )
  );
  const initialStageIdx = Math.min(
    initialUnlockedIdx,
    Math.max(0, (levelProgress?.currentLevel ?? initialUnlockedIdx + 1) - 1)
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<DriveMadWorld>(createDriveMadWorld(initialStageIdx));
  const phaseRef = useRef<UiPhase>(autostart ? 'playing' : 'title');
  const keysRef = useRef<Set<string>>(new Set());
  const pedalRef = useRef<number>(0); // -1 rev, 0 none, +1 gas
  const camRef = useRef<{ x: number; y: number }>({
    x: worldRef.current.truck.x + 120,
    y: worldRef.current.truck.y - 30,
  });
  const scoreRef = useRef<number>(0);
  const stagesClearedRef = useRef<number>(0);
  const unlockedStageRef = useRef<number>(initialUnlockedIdx);
  const callbacksRef = useRef({ onScoreChange, onRunEnd, onEarnBonusXp, onLevelProgress });
  callbacksRef.current = { onScoreChange, onRunEnd, onEarnBonusXp, onLevelProgress };

  const particlesRef = useRef<Particle[]>(
    Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      color: '#ffffff',
      life: 0,
      maxLife: 1,
    }))
  );
  const particleCursorRef = useRef(0);

  const [phase, setPhase] = useState<UiPhase>(autostart ? 'playing' : 'title');
  const [stageIdx, setStageIdx] = useState(initialStageIdx);
  const [unlockedMax, setUnlockedMax] = useState(initialUnlockedIdx);
  const [completedStages, setCompletedStages] = useState<number[]>(
    () => levelProgress?.completedLevels ?? []
  );
  const [activePedal, setActivePedal] = useState<-1 | 0 | 1>(0);
  const [clearStats, setClearStats] = useState<{
    timeSec: number;
    stagePoints: number;
    totalScore: number;
    xpBonus: number;
  }>({ timeSec: 0, stagePoints: 100, totalScore: 0, xpBonus: 15 });
  const [wreckReason, setWreckReason] = useState<'flipped' | 'water'>('flipped');

  const spawnParticle = useCallback(
    (x: number, y: number, vx: number, vy: number, size: number, color: string, maxLife: number) => {
      const pool = particlesRef.current;
      const p = pool[particleCursorRef.current];
      particleCursorRef.current = (particleCursorRef.current + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.color = color;
      p.life = maxLife;
      p.maxLife = maxLife;
    },
    []
  );

  const setPhaseSynced = useCallback((next: UiPhase) => {
    phaseRef.current = next;
    setPhase(next);
    const bodyState =
      next === 'title'
        ? 'title'
        : next === 'playing'
        ? 'playing'
        : next === 'paused'
        ? 'paused'
        : 'gameover';
    document.body.dataset.state = bodyState;
  }, []);

  const loadStage = useCallback(
    (idx: number, startPlaying: boolean) => {
      const clamped = Math.max(0, Math.min(DRIVE_MAD_STAGES.length - 1, idx));
      const fresh = createDriveMadWorld(clamped);
      worldRef.current = fresh;
      camRef.current = { x: fresh.truck.x + 120, y: fresh.truck.y - 30 };
      keysRef.current.clear();
      pedalRef.current = 0;
      setActivePedal(0);
      setStageIdx(clamped);
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = 'scaleX(0)';
      }
      if (startPlaying) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        setPhaseSynced('playing');
      }
    },
    [setPhaseSynced]
  );

  const startStageFromTitle = useCallback(
    (idx: number) => {
      soundFx.click();
      if (scoreRef.current > 0) {
        callbacksRef.current.onRunEnd(scoreRef.current);
      }
      scoreRef.current = 0;
      stagesClearedRef.current = 0;
      callbacksRef.current.onScoreChange(0);
      loadStage(idx, true);
    },
    [loadStage]
  );

  const retryCurrentStage = useCallback(() => {
    soundFx.click();
    loadStage(worldRef.current.stageIndex, true);
  }, [loadStage]);

  const advanceToNextStage = useCallback(() => {
    soundFx.click();
    const nextIdx = worldRef.current.stageIndex + 1;
    if (nextIdx >= DRIVE_MAD_STAGES.length) {
      loadStage(0, true);
    } else {
      loadStage(nextIdx, true);
    }
  }, [loadStage]);

  useEffect(() => {
    setPhaseSynced(autostart ? 'playing' : 'title');
    if (autostart) {
      loadStage(initialStageIdx, true);
    }
    return () => {
      delete document.body.dataset.state;
    };
  }, [autostart, initialStageIdx, loadStage, setPhaseSynced]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (phaseRef.current === 'title' && (code === 'Space' || code === 'Enter')) {
        startStageFromTitle(stageIdx);
        return;
      }

      if (phaseRef.current === 'stage_clear' && (code === 'Space' || code === 'Enter')) {
        advanceToNextStage();
        return;
      }

      if (phaseRef.current === 'wrecked' && (code === 'KeyR' || code === 'Space' || code === 'Enter')) {
        retryCurrentStage();
        return;
      }

      if (phaseRef.current === 'victory' && (code === 'Space' || code === 'Enter')) {
        startStageFromTitle(0);
        return;
      }

      if (code === 'KeyR' && (phaseRef.current === 'playing' || phaseRef.current === 'paused')) {
        retryCurrentStage();
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && (phaseRef.current === 'playing' || phaseRef.current === 'paused')) {
        e.preventDefault();
        keysRef.current.clear();
        pedalRef.current = 0;
        setActivePedal(0);
        setPhaseSynced(phaseRef.current === 'playing' ? 'paused' : 'playing');
        return;
      }

      keysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const clearInputs = () => {
      keysRef.current.clear();
      pedalRef.current = 0;
      setActivePedal(0);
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
  }, [advanceToNextStage, retryCurrentStage, setPhaseSynced, stageIdx, startStageFromTitle]);

  // Main 60 FPS simulation & voxel Canvas2D renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let exhaustTimer = 0;
    let titleClock = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.max(320, Math.floor(w * dpr));
      canvas.height = Math.max(240, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const drawVoxelTerrain = (
      world: DriveMadWorld,
      width: number,
      height: number,
      camX: number,
      camY: number,
      timeSec: number
    ) => {
      const { stage } = world;
      // 1. Daylight sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, stage.skyTop);
      skyGrad.addColorStop(0.75, stage.skyBottom);
      skyGrad.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Parallax voxel clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let i = 0; i < 8; i += 1) {
        const cx = ((i * 290 - camX * 0.14 + timeSec * 8) % (width + 260)) - 130;
        const cy = 54 + (i % 3) * 34;
        ctx.fillRect(cx, cy, 86, 22);
        ctx.fillRect(cx + 16, cy - 14, 52, 16);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.fillRect(cx + 4, cy + 16, 82, 6);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      }

      // 3. Distant blocky voxel hills (2 parallax layers)
      const hillBaseY = height * 0.72;
      ctx.fillStyle = 'rgba(30, 64, 110, 0.16)';
      for (let i = -2; i < 14; i += 1) {
        const hx = i * 190 - ((camX * 0.22) % 190);
        const hh = 75 + ((i * 53) & 63);
        ctx.fillRect(hx, hillBaseY - hh, 150, hh + 240);
        ctx.fillRect(hx + 24, hillBaseY - hh - 22, 102, 24);
      }

      ctx.save();
      const shakeAmt = world.shake * world.shake * 11;
      const sx = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
      const sy = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
      const offsetX = width * 0.34 - camX + sx;
      const offsetY = height * 0.58 - camY + sy;
      ctx.translate(offsetX, offsetY);

      // 4. Sparkling water plane (behind bridges, visible in every gap)
      const waterLeft = camX - width;
      const waterW = width * 2.6;
      const waterGrad = ctx.createLinearGradient(0, stage.waterY, 0, stage.waterY + 260);
      waterGrad.addColorStop(0, '#0284c7');
      waterGrad.addColorStop(0.35, '#0369a1');
      waterGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(waterLeft, stage.waterY, waterW, 340);

      // Shimmering water surface wave bars
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.fillRect(waterLeft, stage.waterY, waterW, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let wx = Math.floor(waterLeft / 80) * 80; wx < waterLeft + waterW; wx += 80) {
        const waveShift = Math.sin(timeSec * 3.2 + wx * 0.02) * 10;
        ctx.fillRect(wx + waveShift, stage.waterY + 14, 34, 4);
        ctx.fillRect(wx - waveShift + 22, stage.waterY + 34, 24, 3);
      }

      // 5. Solid 2.5D Voxel Terrain Segments
      const depthX = 12;
      const depthY = -8;
      for (const seg of stage.segments) {
        const topColor =
          seg.surface === 'grass'
            ? '#4ade80'
            : seg.surface === 'sand'
            ? '#fbbf24'
            : seg.surface === 'wood'
            ? '#d97706'
            : '#94a3b8';
        const lipColor =
          seg.surface === 'grass'
            ? '#16a34a'
            : seg.surface === 'sand'
            ? '#d97706'
            : seg.surface === 'wood'
            ? '#92400e'
            : '#64748b';
        const bodyColor =
          seg.surface === 'grass'
            ? '#7c4a26'
            : seg.surface === 'sand'
            ? '#b45309'
            : seg.surface === 'wood'
            ? '#78350f'
            : '#475569';
        const darkBody =
          seg.surface === 'grass'
            ? '#5c341a'
            : seg.surface === 'sand'
            ? '#92400e'
            : seg.surface === 'wood'
            ? '#451a03'
            : '#334155';

        // 3D Top Bevel Face (isometric extrusion back-right)
        ctx.fillStyle = topColor;
        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x1 + depthX, seg.y1 + depthY);
        ctx.lineTo(seg.x0 + depthX, seg.y0 + depthY);
        ctx.closePath();
        ctx.fill();

        // Main Cliff Side Face
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x1, stage.waterY + 260);
        ctx.lineTo(seg.x0, stage.waterY + 260);
        ctx.closePath();
        ctx.fill();

        // Chunky Voxel Grid Shading Stripes on Cliff (strictly clipped inside segment)
        ctx.fillStyle = darkBody;
        for (let bx = Math.ceil(seg.x0 / 48) * 48; bx < seg.x1 - 24; bx += 48) {
          const t = (bx - seg.x0) / Math.max(1, seg.x1 - seg.x0);
          const by = seg.y0 + (seg.y1 - seg.y0) * t;
          ctx.fillRect(bx, by + 26, 22, 18);
          if (bx + 44 < seg.x1) {
            ctx.fillRect(bx + 18, by + 62, 24, 20);
          }
        }

        // Front Grass/Sand/Stone Top Lip
        ctx.strokeStyle = lipColor;
        ctx.lineWidth = 10;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0 + 4);
        ctx.lineTo(seg.x1, seg.y1 + 4);
        ctx.stroke();

        // Crisp Highlight Edge
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
        ctx.stroke();
      }

      // 6. Sagging Wooden Plank Suspension Bridges
      for (const b of stage.bridges) {
        // Timber support pylons at each bridge end
        for (const px of [b.x0, b.x1]) {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(px - 6, b.y - 44, 12, 180);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(px - 4, b.y - 44, 5, 180);
        }
        // Suspension Rope Cable + Vertical Hanger Ropes
        const midX = (b.x0 + b.x1) * 0.5;
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.55)';
        ctx.lineWidth = 1.5;
        for (let r = 1; r < b.planks; r += 1) {
          const rt = r / b.planks;
          const rx = b.x0 + (b.x1 - b.x0) * rt;
          const cableY =
            (1 - rt) * (1 - rt) * (b.y - 38) +
            2 * (1 - rt) * rt * (b.y + 6) +
            rt * rt * (b.y - 38);
          ctx.beginPath();
          ctx.moveTo(rx, cableY);
          ctx.lineTo(rx, b.y);
          ctx.stroke();
        }
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(b.x0, b.y - 38);
        ctx.quadraticCurveTo(midX, b.y + 6, b.x1, b.y - 38);
        ctx.stroke();
      }

      for (const p of world.bridgePlanks) {
        const py = p.baseY + p.sagY;
        const pw = p.x1 - p.x0 - 3;
        // 3D top bevel
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(p.x0 + 1, py);
        ctx.lineTo(p.x0 + 1 + pw, py);
        ctx.lineTo(p.x0 + 1 + pw + 8, py - 6);
        ctx.lineTo(p.x0 + 1 + 8, py - 6);
        ctx.closePath();
        ctx.fill();

        // Front wood slat
        ctx.fillStyle = '#b45309';
        ctx.fillRect(p.x0 + 1, py, pw, 12);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(p.x0 + 1, py + 8, pw, 4);
      }

      // 7. Tilting Physics Seesaw Beams
      for (const s of world.seesaws) {
        // Concrete triangular pivot base
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(s.pivotX - 26, stage.waterY + 60);
        ctx.lineTo(s.pivotX, s.pivotY + 8);
        ctx.lineTo(s.pivotX + 26, stage.waterY + 60);
        ctx.closePath();
        ctx.fill();

        // Rotating wooden-and-steel plank
        ctx.save();
        ctx.translate(s.pivotX, s.pivotY);
        ctx.rotate(s.angle);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-s.halfLen, -5, s.halfLen * 2, 6);
        ctx.fillStyle = '#c2410c';
        ctx.fillRect(-s.halfLen, 1, s.halfLen * 2, 11);
        // Steel stripe markers
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-s.halfLen + 14, -5, 16, 17);
        ctx.fillRect(s.halfLen - 30, -5, 16, 17);
        ctx.restore();

        // Center hinge bolt
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(s.pivotX, s.pivotY + 4, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(s.pivotX, s.pivotY + 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Checkered Racing Finish Arch
      const fx = stage.finishX;
      const fy = stage.finishY;
      // Glowing finish column beam
      const beamGrad = ctx.createLinearGradient(fx, fy - 150, fx, fy);
      beamGrad.addColorStop(0, 'rgba(255, 106, 0, 0)');
      beamGrad.addColorStop(1, 'rgba(255, 106, 0, 0.22)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(fx - 14, fy - 150, 28, 150);

      // Left & right checkered pillars
      ctx.fillStyle = '#18181b';
      ctx.fillRect(fx - 6, fy - 118, 12, 118);
      ctx.fillStyle = '#ffffff';
      for (let cy = 0; cy < 6; cy += 1) {
        ctx.fillRect(fx - 6, fy - 118 + cy * 18, 6, 9);
        ctx.fillRect(fx, fy - 109 + cy * 18, 6, 9);
      }

      // Overhead checkered banner
      ctx.fillStyle = '#09090b';
      ctx.fillRect(fx - 38, fy - 140, 76, 24);
      for (let bx = 0; bx < 8; bx += 1) {
        ctx.fillStyle = bx % 2 === 0 ? '#ffffff' : '#ff3b1f';
        ctx.fillRect(fx - 36 + bx * 9, fy - 138, 9, 10);
        ctx.fillStyle = bx % 2 === 1 ? '#ffffff' : '#18181b';
        ctx.fillRect(fx - 36 + bx * 9, fy - 128, 9, 10);
      }

      // 9. Draw Chunky Voxel Monster Truck (unless shattered in wreck)
      if (world.status !== 'wrecked') {
        const truck = world.truck;
        const idleBob = phaseRef.current === 'title' ? Math.sin(timeSec * 6.5) * 1.4 : 0;
        const primaryColor =
          stage.vehicle === 'baja-orange'
            ? '#f97316'
            : stage.vehicle === 'heavy-crimson'
            ? '#dc2626'
            : '#ef4444';
        const accentColor =
          stage.vehicle === 'baja-orange'
            ? '#fde047'
            : stage.vehicle === 'heavy-crimson'
            ? '#fb923c'
            : '#ff7a1a';
        const darkTrim = '#18181b';

        ctx.save();
        ctx.translate(truck.x, truck.y + idleBob);
        ctx.rotate(truck.angle);

        const halfWB = truck.wheelBase * 0.5;
        const rearWheelY = truck.wheelOffsetY - truck.rearCompression * 8;
        const frontWheelY = truck.wheelOffsetY - truck.frontCompression * 8;

        // Visible coil suspension springs
        const drawSpring = (wx: number, wy: number) => {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(wx, 2);
          const coils = 4;
          for (let c = 1; c <= coils; c += 1) {
            const cy = 2 + ((wy - 2) * c) / (coils + 1);
            ctx.lineTo(wx + (c % 2 === 0 ? -5 : 5), cy);
          }
          ctx.lineTo(wx, wy);
          ctx.stroke();
        };
        drawSpring(-halfWB, rearWheelY);
        drawSpring(halfWB, frontWheelY);

        // Truck Chassis & Voxel Pickup Cab
        // Underbody frame
        ctx.fillStyle = darkTrim;
        ctx.fillRect(-halfWB - 10, -4, truck.wheelBase + 20, 12);

        // Main lower truck body
        ctx.fillStyle = primaryColor;
        ctx.fillRect(-halfWB - 14, -20, truck.wheelBase + 28, 20);
        // 3D Hood Top Highlight
        ctx.fillStyle = accentColor;
        ctx.fillRect(-halfWB - 12, -20, truck.wheelBase + 24, 5);

        // Racing Stripe
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-halfWB - 12, -11, truck.wheelBase + 24, 3);

        // Pickup Cab + Roll Cage
        ctx.fillStyle = primaryColor;
        ctx.fillRect(-20, -40, 38, 22);
        // Cab roof highlight
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(-18, -40, 34, 4);
        // Tinted windshield & side window
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-13, -35, 27, 13);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.fillRect(3, -34, 9, 11);

        // Rear Roll Bar & Exhaust Stack
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(-26, -34, 5, 16);
        ctx.fillStyle = '#d4d4d8';
        ctx.fillRect(-29, -37, 6, 4);

        // Front Bumper & Glowing Headlight
        ctx.fillStyle = '#52525b';
        ctx.fillRect(halfWB + 12, -12, 8, 12);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(halfWB + 10, -18, 6, 7);

        // Rear Taillight
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(-halfWB - 16, -17, 4, 7);

        // Chunky Spinning Monster Tires
        const drawTire = (wx: number, wy: number) => {
          ctx.save();
          ctx.translate(wx, wy);
          ctx.rotate(truck.wheelSpin);
          // Outer rubber
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(0, 0, truck.wheelRadius, 0, Math.PI * 2);
          ctx.fill();
          // Chunky voxel tread lugs
          ctx.fillStyle = '#27272a';
          for (let lug = 0; lug < 8; lug += 1) {
            const la = (lug * Math.PI) / 4;
            ctx.save();
            ctx.rotate(la);
            ctx.fillRect(-3.5, -truck.wheelRadius - 2.5, 7, 4.5);
            ctx.restore();
          }
          // Metallic wheel rim
          ctx.fillStyle = '#e4e4e7';
          ctx.beginPath();
          ctx.arc(0, 0, truck.wheelRadius * 0.52, 0, Math.PI * 2);
          ctx.fill();
          // Molten hub center + spokes
          ctx.fillStyle = '#ff5a00';
          ctx.fillRect(-truck.wheelRadius * 0.45, -2.5, truck.wheelRadius * 0.9, 5);
          ctx.fillRect(-2.5, -truck.wheelRadius * 0.45, 5, truck.wheelRadius * 0.9);
          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawTire(-halfWB, rearWheelY);
        drawTire(halfWB, frontWheelY);
        ctx.restore();
      }

      // 10. Wreck Voxel Debris
      for (const d of world.debris) {
        if (d.life <= 0) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, d.life * 1.4);
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.fillStyle = d.color;
        ctx.fillRect(-d.size * 0.5, -d.size * 0.5, d.size, d.size);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(-d.size * 0.5, -d.size * 0.5, d.size, 3);
        ctx.restore();
      }

      // 11. Pooled Dust / Exhaust / Confetti Particles
      for (const p of particlesRef.current) {
        if (!p.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      titleClock += rawDt;

      const world = worldRef.current;
      const keys = keysRef.current;

      // Determine live throttle from keyboard + touch pedals
      let throttle = pedalRef.current;
      const gasKey =
        keys.has('KeyD') || keys.has('ArrowRight') || keys.has('KeyW') || keys.has('ArrowUp');
      const revKey =
        keys.has('KeyA') || keys.has('ArrowLeft') || keys.has('KeyS') || keys.has('ArrowDown');
      if (gasKey && !revKey) throttle = 1;
      else if (revKey && !gasKey) throttle = -1;

      if (phaseRef.current === 'playing' && !isPausedExternally) {
        const events = stepDriveMadWorld(world, { throttle }, rawDt);

        // Exhaust smoke when revving
        exhaustTimer += rawDt;
        if (throttle !== 0 && exhaustTimer > 0.065) {
          exhaustTimer = 0;
          const cos = Math.cos(world.truck.angle);
          const sin = Math.sin(world.truck.angle);
          const ex = world.truck.x - 28 * cos + 30 * sin;
          const ey = world.truck.y - 28 * sin - 30 * cos;
          spawnParticle(
            ex,
            ey,
            -35 + (Math.random() - 0.5) * 20,
            -55 - Math.random() * 25,
            7,
            'rgba(244,244,245,0.75)',
            0.45
          );
        }

        if (events.landedHard) {
          soundFx.bounce();
          for (let i = 0; i < 8; i += 1) {
            spawnParticle(
              world.truck.x + (Math.random() - 0.5) * 44,
              world.truck.y + 34,
              (Math.random() - 0.5) * 140,
              -40 - Math.random() * 75,
              5,
              '#e5e7eb',
              0.38
            );
          }
        }

        if (events.wrecked) {
          soundFx.crash();
          setWreckReason(world.wreckReason ?? 'flipped');
        }

        if (events.cleared) {
          soundFx.victory();
          stagesClearedRef.current += 1;
          const timeBonus = Math.max(10, Math.round(50 - world.elapsed * 2.5));
          const stagePoints = 100 + timeBonus;
          scoreRef.current += stagePoints;
          callbacksRef.current.onScoreChange(scoreRef.current);
          callbacksRef.current.onEarnBonusXp?.(15, `Stage ${world.stage.id} Clear`);

          const nextUnlock = Math.min(
            DRIVE_MAD_STAGES.length - 1,
            Math.max(unlockedStageRef.current, world.stageIndex + 1)
          );
          unlockedStageRef.current = nextUnlock;
          setUnlockedMax(nextUnlock);
          setCompletedStages((prev) =>
            prev.includes(world.stage.id) ? prev : [...prev, world.stage.id].sort((a, b) => a - b)
          );
          callbacksRef.current.onLevelProgress?.({
            unlockedLevel: nextUnlock + 1,
            currentLevel: Math.min(DRIVE_MAD_STAGES.length, world.stageIndex + 2),
            highestLevel: nextUnlock + 1,
            completedLevel: world.stage.id,
            label: 'Stage',
          });

          setClearStats({
            timeSec: world.elapsed,
            stagePoints,
            totalScore: scoreRef.current,
            xpBonus: 15,
          });

          // Victory confetti shower around checkered arch
          const confetti = ['#ff1e2d', '#ff6a00', '#facc15', '#4ade80', '#38bdf8', '#ffffff'];
          for (let i = 0; i < 28; i += 1) {
            spawnParticle(
              world.stage.finishX + (Math.random() - 0.5) * 50,
              world.stage.finishY - 120 + (Math.random() - 0.5) * 30,
              (Math.random() - 0.5) * 220,
              -120 - Math.random() * 140,
              7,
              confetti[i % confetti.length],
              1.1
            );
          }
        }

        // Show Wrecked or Stage Clear modal after brief dramatic beat
        if (world.status === 'wrecked' && world.wreckDelay >= 0.52) {
          setPhaseSynced('wrecked');
        } else if (world.status === 'cleared' && world.clearDelay >= 0.45) {
          if (world.stageIndex >= DRIVE_MAD_STAGES.length - 1) {
            callbacksRef.current.onRunEnd(scoreRef.current);
            setPhaseSynced('victory');
          } else {
            setPhaseSynced('stage_clear');
          }
        }

        // Update top-left stage progress bar via ref (zero React re-renders at 60Hz)
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${computeStageProgress(world).toFixed(3)})`;
        }
      }

      // Update particles
      for (const p of particlesRef.current) {
        if (!p.active) continue;
        p.life -= rawDt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.vy += 260 * rawDt;
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
      }

      // Smooth damped camera tracking truck + look-ahead
      const targetCamX = world.truck.x + 125 + Math.max(-40, Math.min(90, world.truck.vx * 0.22));
      const targetCamY = Math.min(world.stage.waterY - 95, world.truck.y - 16);
      const damp = 1 - Math.exp(-6.5 * rawDt);
      camRef.current.x += (targetCamX - camRef.current.x) * damp;
      camRef.current.y += (targetCamY - camRef.current.y) * damp;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      drawVoxelTerrain(
        world,
        canvas.width / dpr,
        canvas.height / dpr,
        camRef.current.x,
        camRef.current.y,
        titleClock
      );

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isPausedExternally, setPhaseSynced, spawnParticle]);

  const currentStage = DRIVE_MAD_STAGES[stageIdx] ?? DRIVE_MAD_STAGES[0];

  const handlePedalPress = (val: -1 | 1) => {
    pedalRef.current = val;
    setActivePedal(val);
  };

  const handlePedalRelease = () => {
    pedalRef.current = 0;
    setActivePedal(0);
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0c4a6e]">
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Minimal World-Matched Playing HUD */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            {/* Stage Progress Cluster */}
            <div className="hub-hud-chip rounded-xl px-3.5 py-2.5 min-w-[210px] max-w-[280px]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono-num font-bold uppercase tracking-wider text-[#ff8a2b]">
                  Stage {currentStage.id}/{DRIVE_MAD_STAGES.length}
                </span>
                <span className="font-display text-xs font-bold text-white truncate">
                  {currentStage.name}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  ref={progressBarRef}
                  className="h-full w-full origin-left bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#facc15]"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>
            </div>

            {/* Compact Right Utility Buttons */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  retryCurrentStage();
                }}
                aria-label="Restart Stage"
                title="Restart Stage (R)"
                className="w-10 h-10 rounded-xl hub-hud-chip text-zinc-200 hover:text-[#ff8a2b] hover:border-[#ff6a00] flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setPhaseSynced('paused');
                }}
                aria-label="Pause Game"
                title="Pause (Esc)"
                className="w-10 h-10 rounded-xl hub-hud-chip text-zinc-200 hover:text-[#ff8a2b] hover:border-[#ff6a00] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom Touch / Mouse Drive Pedals */}
          <div className="flex items-end justify-between gap-4">
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={() => handlePedalPress(-1)}
              onPointerUp={handlePedalRelease}
              onPointerLeave={handlePedalRelease}
              onPointerCancel={handlePedalRelease}
              aria-label="Reverse and Tilt Forward"
              className={`pointer-events-auto px-5 py-3 rounded-2xl border font-display text-xs uppercase tracking-wider transition-all cursor-pointer ${
                activePedal === -1
                  ? 'hub-crimson-cta border-transparent scale-95'
                  : 'bg-[#09080d]/85 border-white/15 text-zinc-200 hover:border-[#ff6a00]'
              }`}
            >
              ← Reverse / Tilt
            </button>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={() => handlePedalPress(1)}
              onPointerUp={handlePedalRelease}
              onPointerLeave={handlePedalRelease}
              onPointerCancel={handlePedalRelease}
              aria-label="Gas and Wheelie"
              className={`pointer-events-auto px-6 py-3 rounded-2xl border font-display text-xs uppercase tracking-wider transition-all cursor-pointer ${
                activePedal === 1
                  ? 'hub-crimson-cta border-transparent scale-95'
                  : 'bg-[#09080d]/85 border-white/15 text-white hover:border-[#ff6a00]'
              }`}
            >
              Gas / Wheelie →
            </button>
          </div>
        </div>
      )}

      {/* Title Screen — Live World Below Centered Sky Lockup */}
      {phase === 'title' && (
        <div className="absolute inset-0 hub-title-vignette flex flex-col items-center justify-center pb-28 p-6 text-center">
          <div className="max-w-lg w-full space-y-5">
            {/* Custom Voxel Inline SVG Emblem */}
            <div className="flex flex-col items-center gap-2">
              <svg
                viewBox="0 0 340 68"
                className="w-72 sm:w-80 h-auto drop-shadow-[0_10px_24px_rgba(0,0,0,0.75)]"
                aria-label="Drive Mad"
              >
                <rect x="6" y="8" width="328" height="54" rx="14" fill="#09080d" fillOpacity="0.88" stroke="#ff6a00" strokeWidth="2.5" />
                <text
                  x="170"
                  y="46"
                  textAnchor="middle"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="900"
                  fontSize="36"
                  letterSpacing="2"
                  fill="#ffffff"
                >
                  DRIVE <tspan fill="#ff6a00">MAD</tspan>
                </text>
              </svg>
              <p className="text-sm text-zinc-100/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] max-w-md">
                {currentStage.subtitle}
              </p>
            </div>

            {/* Stage Selector Grid */}
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-2 rounded-2xl bg-[#09080d]/85 border border-white/12">
              {DRIVE_MAD_STAGES.map((st, idx) => {
                const locked = idx > unlockedMax;
                const selected = idx === stageIdx;
                const cleared = completedStages.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={locked}
                    title={
                      locked
                        ? `Clear Stage ${st.id - 1} to unlock`
                        : cleared
                        ? `Stage ${st.id}: ${st.name} (Cleared)`
                        : `Stage ${st.id}: ${st.name}`
                    }
                    onClick={() => {
                      soundFx.click();
                      setStageIdx(idx);
                      worldRef.current = createDriveMadWorld(idx);
                      camRef.current = { x: worldRef.current.truck.x + 120, y: worldRef.current.truck.y - 30 };
                      callbacksRef.current.onLevelProgress?.({
                        unlockedLevel: unlockedStageRef.current + 1,
                        currentLevel: idx + 1,
                        highestLevel: unlockedStageRef.current + 1,
                        label: 'Stage',
                      });
                    }}
                    className={`relative w-9 h-9 rounded-lg font-mono-num text-xs font-bold transition-all ${
                      selected
                        ? 'hub-crimson-cta cursor-pointer'
                        : locked
                        ? 'bg-white/[0.03] text-zinc-600 cursor-not-allowed'
                        : cleared
                        ? 'bg-emerald-500/18 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/28 cursor-pointer'
                        : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16] cursor-pointer'
                    }`}
                  >
                    {st.id}
                    {cleared && !selected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div>
              <button
                type="button"
                data-start="true"
                onClick={() => startStageFromTitle(stageIdx)}
                className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-xl hub-crimson-cta font-display text-base tracking-wide cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Stage {currentStage.id}
              </button>
            </div>

            <p className="text-xs font-medium text-zinc-200/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              D / → Gas & Wheelie · A / ← Reverse & Tilt · R Instant Retry · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4">
          <div className="hub-game-modal hub-pop-enter w-full max-w-sm rounded-2xl overflow-hidden text-center">
            <div aria-hidden="true" className="hub-energy-rail" />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">Paused</h3>
              <p className="text-xs text-zinc-400">
                Stage {currentStage.id}: {currentStage.name}
              </p>
              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPhaseSynced('playing')}
                  className="w-full py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={retryCurrentStage}
                  className="w-full py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
                >
                  Restart Stage
                </button>
                <button
                  type="button"
                  onClick={() => setPhaseSynced('title')}
                  className="w-full py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
                >
                  Stage Select
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wrecked Modal */}
      {phase === 'wrecked' && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4">
          <div className="hub-game-modal hub-pop-enter w-full max-w-sm rounded-2xl overflow-hidden text-center">
            <div aria-hidden="true" className="hub-energy-rail" />
            <div className="p-6 space-y-4">
              <h3 className="font-display text-2xl text-white">
                {wreckReason === 'water' ? 'Splashed Out!' : 'Truck Flipped!'}
              </h3>
              <p className="text-sm text-zinc-400">
                {wreckReason === 'water'
                  ? 'Keep your momentum steady across the gap and feather the throttle.'
                  : 'Tap A / ← in mid-air or on climbs to bring the nose back down flat.'}
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-start="true"
                  onClick={retryCurrentStage}
                  className="flex-1 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
                >
                  Retry Stage (R)
                </button>
                <button
                  type="button"
                  onClick={() => setPhaseSynced('title')}
                  className="px-4 py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
                >
                  Stages
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stage Clear Modal */}
      {phase === 'stage_clear' && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4">
          <div className="hub-game-modal hub-pop-enter w-full max-w-sm rounded-2xl overflow-hidden text-center">
            <div aria-hidden="true" className="hub-energy-rail" />
            <div className="p-6 space-y-4">
              <div className="w-12 h-12 rounded-2xl hub-crimson-cta flex items-center justify-center mx-auto">
                <Flag className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-display text-2xl text-white">Stage {currentStage.id} Clear!</h3>
                <p className="text-xs text-zinc-400 mt-0.5">{currentStage.name}</p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-black/60 border border-white/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">Time</div>
                  <div className="font-mono-num text-base font-bold text-white mt-0.5">
                    {clearStats.timeSec.toFixed(1)}s
                  </div>
                </div>
                <div className="rounded-xl bg-black/60 border border-white/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">Score</div>
                  <div className="font-mono-num text-base font-bold text-[#ff8a2b] mt-0.5">
                    +{clearStats.stagePoints}
                  </div>
                </div>
                <div className="rounded-xl bg-[#ff5a00]/15 border border-[#ff6a00]/45 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#ff9c47]">Live XP</div>
                  <div className="font-mono-num text-base font-bold text-white mt-0.5 inline-flex items-center gap-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#ff8a2b]" />+{clearStats.xpBonus}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-start="true"
                  onClick={advanceToNextStage}
                  className="flex-1 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
                >
                  Next Stage →
                </button>
                <button
                  type="button"
                  onClick={retryCurrentStage}
                  className="px-4 py-2.5 rounded-xl hub-wire-btn font-bold text-sm cursor-pointer"
                >
                  Replay
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Campaign Victory Modal */}
      {phase === 'victory' && (
        <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4">
          <div className="hub-game-modal hub-pop-enter w-full max-w-sm rounded-2xl overflow-hidden text-center">
            <div aria-hidden="true" className="hub-energy-rail" />
            <div className="p-6 space-y-4">
              <div className="w-14 h-14 rounded-2xl hub-crimson-cta flex items-center justify-center mx-auto">
                <Trophy className="w-7 h-7 text-white" />
              </div>
              <div>
                <h3 className="font-display text-2xl text-white">All 10 Stages Cleared!</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  You conquered every bridge, ramp, and seesaw in Drive Mad.
                </p>
              </div>
              <div className="rounded-xl bg-black/60 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Final Run Score</div>
                <div className="font-mono-num text-2xl font-bold text-[#ff8a2b] mt-0.5">
                  {clearStats.totalScore.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={() => startStageFromTitle(0)}
                className="w-full py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Play Campaign Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
