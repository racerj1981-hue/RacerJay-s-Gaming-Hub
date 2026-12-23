import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { soundFx } from '../utils/sound';

interface SlopeLiteCanvasProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
}

interface SlopeSegment {
  z: number;
  centerX: number;
  halfWidth: number;
  gap?: boolean;
  obstacles: Array<{ x: number; width: number; moving?: boolean; phase: number }>;
  boosterX?: number;
}

export const SlopeLiteCanvas: React.FC<SlopeLiteCanvasProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  isPausedExternally = false,
  soundEnabled = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(110);

  const onScoreRef = useRef(onScoreChange);
  onScoreRef.current = onScoreChange;
  const onRunEndRef = useRef(onRunEnd);
  onRunEndRef.current = onRunEnd;
  const pausedRef = useRef(isPausedExternally);
  pausedRef.current = isPausedExternally;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const resetFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const keys = { left: false, right: false };
    let rafId = 0;
    let lastTs = performance.now();

    let ballX = 0;
    let ballVx = 0;
    let ballY = 0;
    let ballVy = 0;
    let distance = 0;
    let speed = 26;
    let dead = false;
    let lastReportedScore = -1;
    let segments: SlopeSegment[] = [];
    let nextZ = 0;
    let trackCenter = 0;
    let trackDrift = 0;

    const SEG_LEN = 6;

    const pushSegment = () => {
      const difficulty = Math.min(1, nextZ / 900);
      if (nextZ > 30) {
        trackDrift += (Math.random() - 0.5) * (0.45 + difficulty * 0.5);
        trackDrift = Math.max(-1.3, Math.min(1.3, trackDrift));
        trackCenter += trackDrift;
        trackCenter = Math.max(-7, Math.min(7, trackCenter));
      }
      const halfWidth = Math.max(2.6, 4.4 - difficulty * 1.15);
      const isGap = nextZ > 72 && nextZ % 48 === 0 && Math.random() < 0.35 + difficulty * 0.2;
      const obstacles: SlopeSegment['obstacles'] = [];
      if (!isGap && nextZ > 24 && Math.random() < 0.45 + difficulty * 0.35) {
        const count = difficulty > 0.45 && Math.random() < 0.4 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const w = 0.85 + Math.random() * 0.55;
          const ox = trackCenter + (Math.random() * 2 - 1) * (halfWidth - w * 0.7);
          obstacles.push({
            x: ox,
            width: w,
            moving: difficulty > 0.35 && Math.random() < 0.35,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
      const boosterX =
        !isGap && nextZ > 42 && Math.random() < 0.12
          ? trackCenter + (Math.random() * 2 - 1) * (halfWidth - 1.0)
          : undefined;
      segments.push({ z: nextZ, centerX: trackCenter, halfWidth, gap: isGap, obstacles, boosterX });
      nextZ += SEG_LEN;
    };

    const resetRun = () => {
      ballX = 0;
      ballVx = 0;
      ballY = 0;
      ballVy = 0;
      distance = 0;
      speed = 26;
      dead = false;
      lastReportedScore = 0;
      segments = [];
      nextZ = 0;
      trackCenter = 0;
      trackDrift = 0;
      for (let i = 0; i < 42; i++) pushSegment();
      setScore(0);
      setSpeedKmh(110);
      setGameOver(false);
      onScoreRef.current(0);
    };

    resetFnRef.current = resetRun;
    resetRun();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keys.left = true;
        e.preventDefault();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keys.right = true;
        e.preventDefault();
      } else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') && dead) {
        e.preventDefault();
        resetRun();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(parent.clientWidth * dpr));
      canvas.height = Math.max(240, Math.floor(parent.clientHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const project = (wx: number, wy: number, wz: number, w: number, h: number, camX: number) => {
      const dz = wz - distance;
      if (dz <= 0.6) return null;
      const fov = Math.min(w, h) * 0.78;
      const scale = fov / (dz + 5.2);
      const sx = w * 0.5 + (wx - camX) * scale;
      // Downhill slope pitch illusion
      const sy = h * 0.34 + (dz * 0.24 - wy + 2.4) * scale * 0.65;
      return { x: sx, y: sy, s: scale, dz };
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!pausedRef.current && !dead) {
        speed = Math.min(64, speed + dt * 0.85);
        distance += speed * dt;

        const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        ballVx += steer * 42 * dt;
        ballVx *= Math.pow(0.04, dt);
        ballX += ballVx * dt;

        while (segments.length > 0 && segments[0].z < distance - SEG_LEN * 2) {
          segments.shift();
        }
        while (segments.length < 44) {
          pushSegment();
        }

        const currentSeg = segments.find((s) => distance >= s.z && distance < s.z + SEG_LEN);
        if (currentSeg) {
          const onTrack = !currentSeg.gap && Math.abs(ballX - currentSeg.centerX) <= currentSeg.halfWidth + 0.25;
          if (!onTrack && ballY <= 0.05) {
            ballVy -= 36 * dt;
            ballY += ballVy * dt;
          } else if (ballY > 0) {
            ballVy -= 34 * dt;
            ballY = Math.max(0, ballY + ballVy * dt);
            if (ballY === 0) ballVy = 0;
          } else {
            ballY = 0;
            ballVy = 0;
          }

          if (ballY < -2.6) {
            dead = true;
            setGameOver(true);
            if (soundRef.current) soundFx.tone(160, 0.22, 'sawtooth', 0.14);
            onRunEndRef.current(Math.max(0, Math.floor(distance / 4)));
          }

          // Booster pad
          if (currentSeg.boosterX !== undefined && Math.abs(ballX - currentSeg.boosterX) < 0.8 && ballY < 0.4) {
            speed = Math.min(68, speed + 3.5);
            ballVy = 9.5;
            if (soundRef.current) soundFx.tone(620, 0.1, 'triangle', 0.1);
            currentSeg.boosterX = undefined;
          }

          // Obstacles
          for (const ob of currentSeg.obstacles) {
            const ox = ob.moving ? ob.x + Math.sin(now * 0.004 + ob.phase) * 1.15 : ob.x;
            if (
              Math.abs(distance - (currentSeg.z + SEG_LEN * 0.5)) < 1.1 &&
              Math.abs(ballX - ox) < ob.width * 0.55 + 0.35 &&
              ballY < 1.1
            ) {
              dead = true;
              setGameOver(true);
              if (soundRef.current) soundFx.tone(140, 0.24, 'sawtooth', 0.16);
              onRunEndRef.current(Math.max(0, Math.floor(distance / 4)));
              break;
            }
          }
        }

        const nextScore = Math.max(0, Math.floor(distance / 4));
        if (nextScore !== lastReportedScore) {
          lastReportedScore = nextScore;
          setScore(nextScore);
          setSpeedKmh(Math.round(speed * 4.2));
          onScoreRef.current(nextScore);
        }
      }

      // Render neon downhill track
      const w = canvas.width;
      const h = canvas.height;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#020605');
      grad.addColorStop(0.38, '#04140d');
      grad.addColorStop(1, '#020906');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Horizon glow
      const hGlow = ctx.createRadialGradient(w * 0.5, h * 0.32, 10, w * 0.5, h * 0.32, w * 0.55);
      hGlow.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
      hGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, 0, w, h);

      const camX = ballX * 0.72;

      // Draw segments back-to-front
      for (let i = segments.length - 1; i >= 1; i--) {
        const sFar = segments[i];
        const sNear = segments[i - 1];
        if (sFar.gap) continue;
        const pFL = project(sFar.centerX - sFar.halfWidth, 0, sFar.z + SEG_LEN, w, h, camX);
        const pFR = project(sFar.centerX + sFar.halfWidth, 0, sFar.z + SEG_LEN, w, h, camX);
        const pNL = project(sNear.centerX - sNear.halfWidth, 0, sFar.z, w, h, camX);
        const pNR = project(sNear.centerX + sNear.halfWidth, 0, sFar.z, w, h, camX);
        if (!pFL || !pFR || !pNL || !pNR) continue;

        const fade = Math.max(0.08, Math.min(1, 1 - pFL.dz / 210));
        ctx.beginPath();
        ctx.moveTo(pNL.x, pNL.y);
        ctx.lineTo(pNR.x, pNR.y);
        ctx.lineTo(pFR.x, pFR.y);
        ctx.lineTo(pFL.x, pFL.y);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? `rgba(6, 40, 26, ${0.9 * fade})` : `rgba(4, 28, 19, ${0.9 * fade})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(16, 185, 129, ${0.62 * fade})`;
        ctx.lineWidth = Math.max(1, pNL.s * 0.04);
        ctx.stroke();

        // Booster chevron
        if (sFar.boosterX !== undefined) {
          const bp = project(sFar.boosterX, 0.05, sFar.z + SEG_LEN * 0.5, w, h, camX);
          if (bp) {
            ctx.fillStyle = `rgba(56, 189, 248, ${0.9 * fade})`;
            ctx.fillRect(bp.x - bp.s * 0.45, bp.y - bp.s * 0.14, bp.s * 0.9, bp.s * 0.28);
          }
        }

        // Crimson obstacle blocks
        for (const ob of sFar.obstacles) {
          const ox = ob.moving ? ob.x + Math.sin(now * 0.004 + ob.phase) * 1.15 : ob.x;
          const obBase = project(ox, 0, sFar.z + SEG_LEN * 0.5, w, h, camX);
          const obTop = project(ox, 1.25, sFar.z + SEG_LEN * 0.5, w, h, camX);
          if (!obBase || !obTop) continue;
          const bw = ob.width * obBase.s;
          const bh = Math.max(6, obBase.y - obTop.y);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.92 * fade})`;
          ctx.fillRect(obBase.x - bw * 0.5, obTop.y, bw, bh);
          ctx.strokeStyle = `rgba(254, 202, 202, ${0.8 * fade})`;
          ctx.lineWidth = Math.max(1, obBase.s * 0.045);
          ctx.strokeRect(obBase.x - bw * 0.5, obTop.y, bw, bh);
        }
      }

      // Draw player neon emerald sphere
      const bp = project(ballX, ballY + 0.42, distance + 4.5, w, h, camX);
      if (bp) {
        const radius = Math.max(10, bp.s * 0.44);
        const ballGrad = ctx.createRadialGradient(
          bp.x - radius * 0.3,
          bp.y - radius * 0.3,
          radius * 0.12,
          bp.x,
          bp.y,
          radius
        );
        ballGrad.addColorStop(0, '#d1fae5');
        ballGrad.addColorStop(0.45, '#10b981');
        ballGrad.addColorStop(1, '#064e3b');
        ctx.save();
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = ballGrad;
        ctx.fill();
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#020605] overflow-hidden select-none">
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Minimal HUD */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
        <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-emerald-500/35 backdrop-blur-md">
          <span className="text-[10px] uppercase tracking-widest text-emerald-300/80 block font-bold">Score</span>
          <span className="font-mono-num text-lg font-extrabold text-white">{score}</span>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-black/70 border border-white/12 backdrop-blur-md">
          <span className="text-[10px] uppercase tracking-widest text-zinc-400 block font-bold">Best</span>
          <span className="font-mono-num text-lg font-extrabold text-emerald-300">{Math.max(bestScore, score)}</span>
        </div>
        <div className="hidden sm:block px-3 py-1.5 rounded-xl bg-black/70 border border-white/12 backdrop-blur-md">
          <span className="text-[10px] uppercase tracking-widest text-zinc-400 block font-bold">Speed</span>
          <span className="font-mono-num text-sm font-bold text-zinc-200">{speedKmh} km/h</span>
        </div>
      </div>

      {gameOver && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#090d0c]/95 border border-emerald-500/40 p-6 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-400">Off Track</p>
            <h3 className="font-display text-3xl font-extrabold text-white mt-1">Score: {score}</h3>
            <p className="text-xs text-zinc-400 mt-1">Best: {Math.max(bestScore, score)}</p>
            <button
              type="button"
              onClick={() => resetFnRef.current?.()}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-display font-extrabold text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again (Space)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
