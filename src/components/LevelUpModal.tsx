import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, PartyPopper, Trophy, User, Volume2, VolumeX, X } from 'lucide-react';
import {
  ConfettiParticle,
  createConfettiBurst,
  LevelUpEvent,
  stepConfettiParticles,
} from '../utils/rankCelebration';
import { soundFx } from '../utils/sound';

interface LevelUpModalProps {
  event: LevelUpEvent;
  username: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onClose: () => void;
  onOpenProfile: () => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  event,
  username,
  soundEnabled,
  onToggleSound,
  onClose,
  onOpenProfile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const startLoopRef = useRef<(() => void) | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const [burstCount, setBurstCount] = useState(1);

  const spawnCelebrationWave = useCallback((mode: 'initial' | 'replay') => {
    const w = window.innerWidth || 1440;
    const h = window.innerHeight || 900;
    const cannons = createConfettiBurst(mode === 'initial' ? 96 : 80, w, h, 'cannons');
    const crown = createConfettiBurst(mode === 'initial' ? 54 : 44, w, h, 'crown');
    particlesRef.current = [...particlesRef.current.slice(-80), ...cannons, ...crown];
    startLoopRef.current?.();
  }, []);

  // Auto-focus Continue button & handle Escape key
  useEffect(() => {
    continueBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.click();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  // High-DPI Full-Viewport Confetti Particle Engine (demand-driven RAF)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const drawParticles = (list: ConfettiParticle[]) => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const tumble = Math.cos(p.flip);
        ctx.scale(1, Math.abs(tumble) < 0.16 ? 0.16 : tumble);
        ctx.fillStyle = p.color;

        if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size * 0.5, -p.size * p.aspect * 0.5, p.size, p.size * p.aspect);
        } else if (p.shape === 'diamond') {
          const half = p.size * 0.65;
          ctx.beginPath();
          ctx.moveTo(0, -half);
          ctx.lineTo(half, 0);
          ctx.lineTo(0, half);
          ctx.lineTo(-half, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'spark') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * p.aspect * 0.5, p.size, p.size * p.aspect);
        }
        ctx.restore();
      }
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      particlesRef.current = stepConfettiParticles(particlesRef.current, dt, window.innerHeight);
      drawParticles(particlesRef.current);
      if (particlesRef.current.length > 0) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const ensureRunning = () => {
      if (prefersReducedMotion) {
        for (let i = 0; i < 18; i++) {
          particlesRef.current = stepConfettiParticles(particlesRef.current, 1 / 60, window.innerHeight);
        }
        drawParticles(particlesRef.current);
        return;
      }
      if (!rafId && particlesRef.current.length > 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
      }
    };

    startLoopRef.current = ensureRunning;
    particlesRef.current = [];
    spawnCelebrationWave('initial');

    const secondWaveTimer = window.setTimeout(() => {
      if (!prefersReducedMotion) {
        const w = window.innerWidth || 1440;
        const h = window.innerHeight || 900;
        particlesRef.current = [
          ...particlesRef.current,
          ...createConfettiBurst(64, w, h, 'crown'),
        ];
        ensureRunning();
      }
    }, 340);

    return () => {
      startLoopRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(secondWaveTimer);
      window.removeEventListener('resize', resize);
    };
  }, [event.timestamp, spawnCelebrationWave]);

  const handleReplayConfetti = () => {
    setBurstCount((c) => c + 1);
    spawnCelebrationWave('replay');
    soundFx.confettiPop();
  };

  const xpToNext = Math.max(0, event.nextLevelXp - event.currentLevelXp);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-black/78 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-modal-title"
      onClick={() => {
        soundFx.click();
        onClose();
      }}
    >
      {/* Full-Viewport Confetti Particle Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="levelup-confetti-canvas"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
      />

      {/* Anodized Obsidian Celebration Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="hub-levelup-enter relative z-20 w-full max-w-[490px] rounded-3xl hub-cabinet overflow-hidden text-center"
      >
        {/* Top Crimson-Gold Trim Line */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${event.rankTier.accentFrom} 28%, ${event.rankTier.accentTo} 72%, transparent 100%)`,
          }}
        />

        {/* Ambient Radial Ember Halo behind Rank Crest */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl opacity-35"
          style={{
            background: `radial-gradient(circle, ${event.rankTier.accentTo} 0%, ${event.rankTier.accentFrom} 48%, transparent 72%)`,
          }}
        />

        {/* Top Corner Utility Controls (Audio Mute Toggle & Close) */}
        <div className="relative z-10 flex items-center justify-between px-5 pt-4">
          <button
            type="button"
            onClick={() => {
              onToggleSound();
            }}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close level up celebration"
            className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Hero Content */}
        <div className="relative z-10 px-6 sm:px-9 pt-1 pb-7 sm:pb-8 flex flex-col items-center">
          {/* Interactive Sculpted Hexagonal Rank Crest */}
          <button
            type="button"
            onClick={handleReplayConfetti}
            title="Click for extra confetti burst"
            aria-label={`Rank Level ${event.newLevel} crest — click to launch more confetti`}
            className="hub-crest-pop relative mb-5 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a18] rounded-full"
          >
            <svg
              width="124"
              height="124"
              viewBox="0 0 124 124"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="drop-shadow-[0_14px_34px_rgba(255,82,20,0.52)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
            >
              <defs>
                <linearGradient id="rankCrestGrad" x1="18" y1="10" x2="106" y2="114" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor={event.rankTier.accentFrom} />
                  <stop offset="100%" stopColor={event.rankTier.accentTo} />
                </linearGradient>
                <linearGradient id="rankCrestInner" x1="62" y1="16" x2="62" y2="108" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1b1824" />
                  <stop offset="100%" stopColor="#09080e" />
                </linearGradient>
              </defs>
              {/* Outer chamfered hexagon */}
              <path
                d="M62 6L108 32.5V85.5L62 112L16 85.5V32.5L62 6Z"
                fill="url(#rankCrestGrad)"
              />
              {/* Inner dark milled face */}
              <path
                d="M62 12.5L102 35.5V82.5L62 105.5L22 82.5V35.5L62 12.5Z"
                fill="url(#rankCrestInner)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              {/* Subtle top accent crown chevron */}
              <path
                d="M47 32L62 23L77 32"
                stroke={event.rankTier.accentTo}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pt-1.5 pointer-events-none">
              <span className="font-mono-num text-[11px] font-bold tracking-[0.2em] text-zinc-400">
                RANK
              </span>
              <span className="font-display font-extrabold text-[44px] leading-none text-white tabular-nums">
                {event.newLevel}
              </span>
            </div>
          </button>

          {/* Clean Unboxed Kicker & Headline */}
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#ff9248] mb-2">
            <span>{event.promotedRankTier ? 'New Hub Rank Unlocked' : 'Hub Level Reached'}</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono-num text-zinc-300">
              Level {event.prevLevel} → Level {event.newLevel}
            </span>
          </div>

          <h2
            id="levelup-modal-title"
            className="font-display text-3xl sm:text-4xl text-white tracking-[-0.03em] leading-tight text-balance"
          >
            {event.newRankTitle}
          </h2>

          <p className="mt-2 text-sm text-zinc-400 max-w-sm leading-relaxed">
            {event.promotedRankTier
              ? `${username} advanced from ${event.prevRankTitle} to ${event.newRankTitle}.`
              : `${username} climbed to Level ${event.newLevel} in the ${event.newRankTitle} division.`}
          </p>

          {/* Subtle Trigger Context Metadata */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
            <span>{event.source}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-zinc-300">{event.totalXp.toLocaleString()} total XP</span>
          </div>

          {/* Hairline-Separated XP Progress Telemetry */}
          <div className="w-full mt-6 pt-5 border-t border-white/[0.08] space-y-2.5 text-left">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-200">
                Progress to Level {event.newLevel + 1}
              </span>
              <span className="font-mono-num font-bold text-[#ff8a2b]">
                {event.currentLevelXp.toLocaleString()} / {event.nextLevelXp.toLocaleString()} XP
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-black/75 overflow-hidden ring-1 ring-white/10 p-0.5">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${event.progressPercent > 0 ? Math.max(5, event.progressPercent) : 0}%`,
                  background: `linear-gradient(90deg, ${event.rankTier.accentFrom}, ${event.rankTier.accentTo})`,
                  boxShadow: `0 0 14px ${event.rankTier.accentFrom}`,
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span>{xpToNext.toLocaleString()} XP to Level {event.newLevel + 1}</span>
              {event.nextTier ? (
                <span className="inline-flex items-center gap-1 text-zinc-300">
                  <Trophy className="w-3 h-3 text-[#ff8a2b]" />
                  Next Tier: {event.nextTier.title} (Lvl {event.nextTier.minLevel})
                </span>
              ) : (
                <span className="text-[#fde047] font-semibold">Max Rank Division</span>
              )}
            </div>
          </div>

          {/* Primary & Secondary Action Row */}
          <div className="w-full mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              ref={continueBtnRef}
              type="button"
              onClick={() => {
                soundFx.click();
                onClose();
              }}
              className="sm:flex-1 h-11 px-5 rounded-xl hub-crimson-cta font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0c14]"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.nav();
                onOpenProfile();
              }}
              className="h-11 px-4 rounded-xl hub-glass-btn font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <User className="w-4 h-4" />
              <span>View Profile</span>
            </button>

            <button
              type="button"
              onClick={handleReplayConfetti}
              aria-label="Launch confetti again"
              title={`Launch confetti again (${burstCount})`}
              className="h-11 px-3.5 rounded-xl hub-glass-btn font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <PartyPopper className="w-4 h-4 text-[#ff8a2b]" />
              <span className="sm:hidden">More Confetti</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
