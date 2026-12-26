import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  PartyPopper,
  Sparkles,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ConfettiParticle,
  createConfettiBurst,
  HUB_RANK_TIERS,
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

interface ShockwaveRing {
  radius: number;
  maxRadius: number;
  opacity: number;
  lineWidth: number;
  color: string;
}

const SHORT_TIER_LABELS: Record<string, string> = {
  'Rookie Driver': 'Rookie',
  'Street Runner': 'Street',
  'Drift Specialist': 'Drift',
  'Track Specialist': 'Track',
  'Apex Contender': 'Apex',
  'Turbo Ace': 'Turbo',
  'Pro Circuit Driver': 'Pro',
  'Velocity Master': 'Velocity',
  'Grand Prix Legend': 'Legend',
  'Hypernova Champion': 'Hypernova',
  'Obsidian Overlord': 'Overlord',
  'Immortal Apex': 'Immortal',
};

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
  const shockwavesRef = useRef<ShockwaveRing[]>([]);
  const startLoopRef = useRef<(() => void) | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const roadmapScrollRef = useRef<HTMLDivElement | null>(null);
  const activeNodeRef = useRef<HTMLDivElement | null>(null);
  const [burstCount, setBurstCount] = useState(1);
  const [displayLevel, setDisplayLevel] = useState(event.prevLevel);
  const [levelBumped, setLevelBumped] = useState(false);

  const spawnCelebrationWave = useCallback(
    (mode: 'initial' | 'replay') => {
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      const cannons = createConfettiBurst(mode === 'initial' ? 110 : 90, w, h, 'cannons');
      const crown = createConfettiBurst(mode === 'initial' ? 66 : 52, w, h, 'crown');
      particlesRef.current = [...particlesRef.current.slice(-90), ...cannons, ...crown];

      const maxR = Math.min(w, h) * 0.52;
      shockwavesRef.current = [
        ...shockwavesRef.current.slice(-4),
        {
          radius: 56,
          maxRadius: maxR,
          opacity: 0.72,
          lineWidth: 3.5,
          color: event.rankTier.accentTo,
        },
        {
          radius: 28,
          maxRadius: maxR * 0.78,
          opacity: 0.55,
          lineWidth: 2,
          color: event.rankTier.accentFrom,
        },
      ];
      startLoopRef.current?.();
    },
    [event.rankTier.accentFrom, event.rankTier.accentTo]
  );

  // Smooth rolling level counter (prevLevel -> newLevel)
  useEffect(() => {
    setDisplayLevel(event.prevLevel);
    setLevelBumped(false);

    if (event.newLevel <= event.prevLevel) {
      setDisplayLevel(event.newLevel);
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setDisplayLevel(event.newLevel);
      return;
    }

    const totalSteps = Math.min(6, event.newLevel - event.prevLevel);
    const timers: number[] = [];
    for (let step = 1; step <= totalSteps; step += 1) {
      const value =
        step === totalSteps
          ? event.newLevel
          : Math.round(event.prevLevel + ((event.newLevel - event.prevLevel) * step) / totalSteps);
      const t = window.setTimeout(() => {
        setDisplayLevel(value);
        if (step === totalSteps) {
          setLevelBumped(true);
        }
      }, 210 + step * 95);
      timers.push(t);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [event.prevLevel, event.newLevel, event.timestamp]);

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

  // High-DPI Full-Viewport Confetti & Shockwave Canvas Engine (demand-driven RAF)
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

    const drawScene = (list: ConfettiParticle[], rings: ShockwaveRing[]) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Expanding radial shockwaves centered behind the crest
      const cx = w * 0.5;
      const cy = h * 0.42;
      for (let i = 0; i < rings.length; i += 1) {
        const ring = rings[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, ring.opacity);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lineWidth;
        ctx.shadowColor = ring.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(cx, cy, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Crisp tumbling confetti ribbons, diamonds, and sparks
      for (let i = 0; i < list.length; i += 1) {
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

      const nextRings: ShockwaveRing[] = [];
      for (let i = 0; i < shockwavesRef.current.length; i += 1) {
        const ring = shockwavesRef.current[i];
        ring.radius += dt * 540;
        const progress = ring.radius / Math.max(1, ring.maxRadius);
        ring.opacity = Math.max(0, (1 - progress) * 0.72);
        ring.lineWidth = Math.max(0.6, 3.5 * (1 - progress * 0.75));
        if (progress < 1 && ring.opacity > 0.01) {
          nextRings.push(ring);
        }
      }
      shockwavesRef.current = nextRings;

      drawScene(particlesRef.current, shockwavesRef.current);
      if (particlesRef.current.length > 0 || shockwavesRef.current.length > 0) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const ensureRunning = () => {
      if (prefersReducedMotion) {
        for (let i = 0; i < 18; i += 1) {
          particlesRef.current = stepConfettiParticles(
            particlesRef.current,
            1 / 60,
            window.innerHeight
          );
        }
        shockwavesRef.current = [];
        drawScene(particlesRef.current, []);
        return;
      }
      if (!rafId && (particlesRef.current.length > 0 || shockwavesRef.current.length > 0)) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
      }
    };

    startLoopRef.current = ensureRunning;
    particlesRef.current = [];
    shockwavesRef.current = [];
    spawnCelebrationWave('initial');

    const secondWaveTimer = window.setTimeout(() => {
      if (!prefersReducedMotion) {
        const w = window.innerWidth || 1440;
        const h = window.innerHeight || 900;
        particlesRef.current = [
          ...particlesRef.current,
          ...createConfettiBurst(68, w, h, 'crown'),
        ];
        ensureRunning();
      }
    }, 360);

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
  const activeTierIndex = Math.max(
    0,
    HUB_RANK_TIERS.findIndex((tier) => tier.title === event.rankTier.title)
  );
  const trackFillPercent =
    HUB_RANK_TIERS.length > 1
      ? Math.round((activeTierIndex / (HUB_RANK_TIERS.length - 1)) * 100)
      : 100;

  // Auto-center the active rank node inside the horizontally scrollable 12-tier roadmap
  useEffect(() => {
    const container = roadmapScrollRef.current;
    const node = activeNodeRef.current;
    if (!container || !node) return;
    const targetLeft = Math.max(0, node.offsetLeft - (container.clientWidth - node.offsetWidth) / 2);
    container.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }, [activeTierIndex]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3.5 sm:p-6 bg-black/82 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-modal-title"
      onClick={() => {
        soundFx.click();
        onClose();
      }}
    >
      {/* Full-Viewport Confetti & Shockwave Particle Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="levelup-confetti-canvas"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
      />

      {/* Cinematic Esports / Motorsport Rank Promotion Cabinet */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="hub-levelup-enter relative z-20 w-full max-w-[568px] max-h-[90vh] overflow-y-auto my-auto rounded-[28px] hub-cabinet text-center border border-white/[0.13]"
        style={{
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.14), 0 38px 96px -18px rgba(0,0,0,0.98), 0 0 80px -28px ${event.rankTier.accentFrom}88`,
        }}
      >
        {/* Top Rank-Tinted Laser Edge */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${event.rankTier.accentFrom} 24%, ${event.rankTier.accentTo} 76%, transparent 100%)`,
          }}
        />

        {/* Rotating Telemetry Sunburst Rays behind the Crest */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[440px] h-[440px] opacity-25"
          style={{
            maskImage: 'radial-gradient(circle, black 0%, black 34%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(circle, black 0%, black 34%, transparent 70%)',
          }}
        >
          <div
            className="w-full h-full hub-orbit-cw"
            style={{
              background: `repeating-conic-gradient(from 0deg, ${event.rankTier.accentTo}55 0deg 10deg, transparent 10deg 30deg)`,
            }}
          />
        </div>

        {/* Ambient Radial Ember Glow */}
        <div
          aria-hidden="true"
          className="hub-aura-breathe pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl"
          style={{
            background: `radial-gradient(circle, ${event.rankTier.accentTo}66 0%, ${event.rankTier.accentFrom}38 45%, transparent 72%)`,
          }}
        />

        {/* Subtle Architectural Grid Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
            maskImage: 'linear-gradient(180deg, black 0%, transparent 62%)',
            WebkitMaskImage: 'linear-gradient(180deg, black 0%, transparent 62%)',
          }}
        />

        {/* Top Utility Bar (Audio Mute · Kicker · Close) */}
        <div className="relative z-10 flex items-center justify-between px-5 pt-4">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2 text-[11px] font-display font-bold uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5" style={{ color: event.rankTier.accentTo }} />
            <span style={{ color: event.rankTier.accentTo }}>
              {event.promotedRankTier ? 'Division Promoted' : 'Rank Level Up'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close level up celebration"
            className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Centerpiece Content */}
        <div className="relative z-10 px-5 sm:px-8 pt-2 pb-6 sm:pb-7 flex flex-col items-center">
          {/* Interactive Triple-Ring Sculpted Hexagonal Rank Crest */}
          <button
            type="button"
            onClick={handleReplayConfetti}
            title="Click crest for extra confetti & shockwave"
            aria-label={`Rank Level ${event.newLevel} crest — click to launch more confetti`}
            className="hub-crest-pop relative mb-4 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a18] rounded-full"
          >
            <svg
              width="156"
              height="156"
              viewBox="0 0 156 156"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
              style={{
                filter: `drop-shadow(0 16px 36px ${event.rankTier.accentFrom}75)`,
              }}
            >
              <defs>
                <linearGradient
                  id="rankCrestGrad"
                  x1="24"
                  y1="16"
                  x2="132"
                  y2="140"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor={event.rankTier.accentFrom} />
                  <stop offset="52%" stopColor={event.rankTier.accentTo} />
                  <stop offset="100%" stopColor={event.rankTier.accentFrom} />
                </linearGradient>
                <linearGradient
                  id="rankCrestInner"
                  x1="78"
                  y1="24"
                  x2="78"
                  y2="132"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#1e1a28" />
                  <stop offset="100%" stopColor="#08070d" />
                </linearGradient>
              </defs>

              {/* Outer Counter-Rotating Telemetry Halo */}
              <g className="hub-orbit-cw">
                <circle
                  cx="78"
                  cy="78"
                  r="72"
                  stroke={event.rankTier.accentTo}
                  strokeOpacity="0.42"
                  strokeWidth="1.4"
                  strokeDasharray="10 8 3 8"
                />
              </g>
              <g className="hub-orbit-ccw">
                <circle
                  cx="78"
                  cy="78"
                  r="64"
                  stroke={event.rankTier.accentFrom}
                  strokeOpacity="0.34"
                  strokeWidth="1"
                  strokeDasharray="4 10"
                />
              </g>

              {/* Outer Chamfered Metallic Hexagon */}
              <path
                d="M78 18L128 47V109L78 138L28 109V47L78 18Z"
                fill="url(#rankCrestGrad)"
              />
              {/* Inner Milled Obsidian Shield */}
              <path
                d="M78 24.5L122 50V106L78 131.5L34 106V50L78 24.5Z"
                fill="url(#rankCrestInner)"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.25"
              />
              {/* Precision Inner Etch Line */}
              <path
                d="M78 30.5L116.5 52.8V103.2L78 125.5L39.5 103.2V52.8L78 30.5Z"
                stroke={event.rankTier.accentTo}
                strokeOpacity="0.22"
                strokeWidth="1"
              />
              {/* Crown Twin Chevrons */}
              <path
                d="M64 46L78 37.5L92 46"
                stroke={event.rankTier.accentTo}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M70 52L78 47L86 52"
                stroke="rgba(255,255,255,0.6)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Bottom Accent Bar */}
              <line
                x1="64"
                y1="114"
                x2="92"
                y2="114"
                stroke={event.rankTier.accentFrom}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Centered Rolling Level Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-2 pointer-events-none">
              <span className="font-mono-num text-[10px] font-bold tracking-[0.26em] text-zinc-400">
                LEVEL
              </span>
              <span
                key={displayLevel}
                className={`${
                  levelBumped ? 'hub-level-bump' : ''
                } font-display font-black text-[48px] leading-none text-white tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]`}
              >
                {displayLevel}
              </span>
            </div>
          </button>

          {/* Clean Level Delta + Sculpted Metallic Rank Title */}
          <div className="flex items-center justify-center gap-2 text-xs font-mono-num font-bold text-zinc-300 mb-1.5">
            <span className="text-zinc-500">LVL {event.prevLevel}</span>
            <ArrowRight className="w-3.5 h-3.5" style={{ color: event.rankTier.accentTo }} />
            <span style={{ color: event.rankTier.accentTo }}>LVL {event.newLevel}</span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span className="text-zinc-400 font-sans font-medium">{event.source}</span>
          </div>

          <h2
            id="levelup-modal-title"
            className="font-display text-3xl sm:text-[40px] font-black tracking-[-0.025em] leading-[1.06] text-balance bg-clip-text text-transparent"
            style={{
              backgroundImage: `linear-gradient(115deg, #ffffff 15%, ${event.rankTier.accentTo} 68%, ${event.rankTier.accentFrom} 100%)`,
            }}
          >
            {event.newRankTitle}
          </h2>

          <p className="mt-2 text-sm text-zinc-300/90 max-w-md leading-relaxed">
            {event.promotedRankTier
              ? `${username} promoted from ${event.prevRankTitle} into the ${event.newRankTitle} division.`
              : `${username} climbed to Level ${event.newLevel} with ${event.totalXp.toLocaleString()} total Hub XP.`}
          </p>

          {/* 12-Tier Horizontally Scrollable Rank Division Roadmap */}
          <div className="w-full mt-5 pt-4 border-t border-white/[0.08]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 mb-3">
              <span className="uppercase tracking-[0.14em] text-zinc-500">
                Hub Rank Roadmap · Tier {activeTierIndex + 1}/{HUB_RANK_TIERS.length}
              </span>
              <span className="font-mono-num text-zinc-300 tabular-nums">
                {event.totalXp.toLocaleString()} total XP
              </span>
            </div>

            <div
              ref={roadmapScrollRef}
              className="w-full overflow-x-auto pb-2"
            >
              <div className="relative min-w-[740px] px-3">
                {/* Connecting Base & Active Fill Line */}
                <div
                  aria-hidden="true"
                  className="absolute top-[11px] left-7 right-7 h-[2px] bg-white/[0.1] rounded-full overflow-hidden"
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${trackFillPercent}%`,
                      background: `linear-gradient(90deg, ${event.rankTier.accentFrom}, ${event.rankTier.accentTo})`,
                    }}
                  />
                </div>

                <div className="relative grid grid-cols-12 gap-1">
                  {HUB_RANK_TIERS.map((tier, idx) => {
                    const isCleared = idx < activeTierIndex;
                    const isCurrent = idx === activeTierIndex;
                    const shortName = SHORT_TIER_LABELS[tier.title] ?? tier.title;

                    return (
                      <div
                        key={tier.title}
                        ref={isCurrent ? activeNodeRef : undefined}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono-num font-bold transition-all ${
                            isCurrent
                              ? 'text-[#08070d] scale-110 ring-4 ring-white/10'
                              : isCleared
                              ? 'text-white'
                              : 'bg-[#12111a] border border-white/15 text-zinc-500'
                          }`}
                          style={
                            isCurrent
                              ? {
                                  background: `linear-gradient(135deg, ${tier.accentFrom}, ${tier.accentTo})`,
                                  boxShadow: `0 0 18px ${tier.accentTo}99`,
                                }
                              : isCleared
                              ? {
                                  background: `linear-gradient(135deg, ${tier.accentFrom}, ${tier.accentTo})`,
                                }
                              : undefined
                          }
                        >
                          {isCleared ? <Check className="w-3 h-3 stroke-[3]" /> : tier.minLevel}
                        </div>
                        <span
                          title={tier.title}
                          className={`text-[10px] font-display font-bold leading-tight truncate max-w-full ${
                            isCurrent
                              ? 'text-white'
                              : isCleared
                              ? 'text-zinc-300'
                              : 'text-zinc-500'
                          }`}
                        >
                          {shortName}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Shimmering Next-Level XP Bar */}
          <div className="w-full mt-5 pt-4 border-t border-white/[0.08] space-y-2 text-left">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-200">
                Progress to Level {event.newLevel + 1}
              </span>
              <span className="font-mono-num font-bold" style={{ color: event.rankTier.accentTo }}>
                {event.currentLevelXp.toLocaleString()} / {event.nextLevelXp.toLocaleString()} XP
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-black/80 overflow-hidden ring-1 ring-white/12 p-0.5">
              <div
                className="relative h-full rounded-full overflow-hidden transition-all duration-500"
                style={{
                  width: `${event.progressPercent > 0 ? Math.max(6, event.progressPercent) : 0}%`,
                  background: `linear-gradient(90deg, ${event.rankTier.accentFrom}, ${event.rankTier.accentTo})`,
                  boxShadow: `0 0 14px ${event.rankTier.accentFrom}`,
                }}
              >
                <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span>{xpToNext.toLocaleString()} XP until Level {event.newLevel + 1}</span>
              {event.nextTier ? (
                <span className="inline-flex items-center gap-1 text-zinc-300">
                  <Trophy className="w-3 h-3" style={{ color: event.rankTier.accentTo }} />
                  Next Division: {event.nextTier.title} (Lvl {event.nextTier.minLevel})
                </span>
              ) : (
                <span className="text-[#fde047] font-semibold">Max Division Reached</span>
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
              className="relative overflow-hidden sm:flex-1 h-11 px-5 rounded-xl hub-crimson-cta font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0c14]"
            >
              <span
                aria-hidden="true"
                className="hub-cta-glint pointer-events-none absolute inset-y-0 left-0 w-16"
              />
              <span className="relative z-10">Continue Playing</span>
              <ArrowRight className="relative z-10 w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.nav();
                onOpenProfile();
              }}
              className="h-11 px-4 rounded-xl hub-glass-btn font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <User className="w-4 h-4 text-[#ff8a2b]" />
              <span>Racer Profile</span>
            </button>

            <button
              type="button"
              onClick={handleReplayConfetti}
              aria-label="Launch confetti again"
              title={`Launch confetti & shockwave (${burstCount})`}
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
