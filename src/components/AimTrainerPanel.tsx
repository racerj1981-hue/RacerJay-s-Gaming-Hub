import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, RotateCcw, Trophy, Zap } from 'lucide-react';
import {
  AIM_DIFFICULTIES,
  AIM_TARGET_COUNTS,
  AimDifficulty,
  AimTargetCount,
  computeAimAccuracy,
  computeAimScore,
  computeAimXpReward,
  computeAverageHitMs,
  generateNextTargetPosition,
  getAimTier,
  TargetPoint,
} from '../utils/aimStats';
import { soundFx } from '../utils/sound';

interface AimTrainerPanelProps {
  bestAimScore: number | null;
  onCompleteAim: (score: number, xpReward: number) => void;
}

interface HitRipple {
  id: number;
  xPct: number;
  yPct: number;
  kind: 'hit' | 'miss';
}

export const AimTrainerPanel: React.FC<AimTrainerPanelProps> = ({
  bestAimScore,
  onCompleteAim,
}) => {
  const [difficulty, setDifficulty] = useState<AimDifficulty>('standard');
  const [targetGoal, setTargetGoal] = useState<AimTargetCount>(15);
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hitTimesMs, setHitTimesMs] = useState<number[]>([]);
  const [target, setTarget] = useState<TargetPoint>({ xPct: 50, yPct: 50 });
  const [ripples, setRipples] = useState<HitRipple[]>([]);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [wasNewPb, setWasNewPb] = useState(false);

  const spawnAtRef = useRef<number>(0);
  const rippleIdRef = useRef<number>(0);
  const rippleTimersRef = useRef<number[]>([]);

  const clearRippleTimers = useCallback(() => {
    for (const id of rippleTimersRef.current) window.clearTimeout(id);
    rippleTimersRef.current = [];
  }, []);

  useEffect(() => clearRippleTimers, [clearRippleTimers]);

  const pushRipple = useCallback((xPct: number, yPct: number, kind: 'hit' | 'miss') => {
    rippleIdRef.current += 1;
    const id = rippleIdRef.current;
    setRipples((prev) => [...prev.slice(-4), { id, xPct, yPct, kind }]);
    const tid = window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 360);
    rippleTimersRef.current.push(tid);
  }, []);

  const resetRun = useCallback(() => {
    clearRippleTimers();
    setPhase('idle');
    setHits(0);
    setMisses(0);
    setStreak(0);
    setBestStreak(0);
    setHitTimesMs([]);
    setRipples([]);
    setFinalScore(null);
    setWasNewPb(false);
    setTarget({ xPct: 50, yPct: 50 });
  }, [clearRippleTimers]);

  const startRun = () => {
    soundFx.uiClick();
    clearRippleTimers();
    const first = generateNextTargetPosition(null);
    setPhase('running');
    setHits(0);
    setMisses(0);
    setStreak(0);
    setBestStreak(0);
    setHitTimesMs([]);
    setRipples([]);
    setFinalScore(null);
    setWasNewPb(false);
    setTarget(first);
    spawnAtRef.current = performance.now();
  };

  const handleTargetHit = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (phase !== 'running') return;

    const elapsed = Math.max(40, Math.round(performance.now() - spawnAtRef.current));
    const nextHits = hits + 1;
    const nextStreak = streak + 1;
    const nextBestStreak = Math.max(bestStreak, nextStreak);
    const nextTimes = [...hitTimesMs, elapsed];

    pushRipple(target.xPct, target.yPct, 'hit');
    setHits(nextHits);
    setStreak(nextStreak);
    setBestStreak(nextBestStreak);
    setHitTimesMs(nextTimes);

    if (nextHits >= targetGoal) {
      const avgMs = computeAverageHitMs(nextTimes);
      const score = computeAimScore({
        hits: nextHits,
        misses,
        avgHitMs: avgMs,
        bestStreak: nextBestStreak,
        difficulty,
      });
      const acc = computeAimAccuracy(nextHits, misses);
      const xp = computeAimXpReward(score, acc, nextHits);
      const beatPb = bestAimScore === null || score > bestAimScore;
      setFinalScore(score);
      setWasNewPb(beatPb);
      setPhase('done');
      if (beatPb && score > 0) soundFx.newBest();
      else soundFx.score();
      onCompleteAim(score, xp);
      return;
    }

    soundFx.uiClick();
    const nextPos = generateNextTargetPosition(target, 20);
    setTarget(nextPos);
    spawnAtRef.current = performance.now();
  };

  const handleArenaMiss = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'running') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const xPct = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100));
      pushRipple(xPct, yPct, 'miss');
    }
    soundFx.hit();
    setMisses((prev) => prev + 1);
    setStreak(0);
  };

  const accuracyPct = computeAimAccuracy(hits, misses);
  const avgMs = computeAverageHitMs(hitTimesMs);
  const diffConfig = AIM_DIFFICULTIES[difficulty];

  return (
    <div data-aim-trainer="true" className="p-6 sm:p-8 space-y-6">
      {/* Mode Controls & Live Telemetry */}
      <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Select Aim Trainer target size"
            className="inline-flex items-center p-1 rounded-xl hub-recessed-well"
          >
            {(['standard', 'precision'] as AimDifficulty[]).map((mode) => {
              const active = difficulty === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    soundFx.uiNav();
                    setDifficulty(mode);
                    resetRun();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active ? 'hub-segment-active text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {AIM_DIFFICULTIES[mode].label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Select target count"
            className="inline-flex items-center p-1 rounded-xl hub-recessed-well"
          >
            {AIM_TARGET_COUNTS.map((count) => {
              const active = targetGoal === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    soundFx.uiNav();
                    setTargetGoal(count);
                    resetRun();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active ? 'hub-segment-active text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {count} Targets
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-5 font-mono-num text-xs">
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Remaining</div>
            <div className="text-sm font-bold text-white tabular-nums">
              {Math.max(0, targetGoal - hits)} / {targetGoal}
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Accuracy</div>
            <div className="text-sm font-bold text-emerald-300 tabular-nums">
              {hits + misses > 0 ? `${accuracyPct}%` : '—'}
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Avg Speed</div>
            <div className="text-sm font-bold text-zinc-200 tabular-nums">
              {avgMs !== null ? `${avgMs}ms` : '—'}
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Best Score</div>
            <div className="text-sm font-bold text-[var(--hub-accent-bright)] tabular-nums">
              {bestAimScore !== null ? bestAimScore.toLocaleString() : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Recessed Obsidian Calibration Arena */}
      <div
        data-aim-arena="true"
        onPointerDown={handleArenaMiss}
        className="relative max-w-3xl mx-auto h-[320px] sm:h-[360px] rounded-2xl hub-recessed-well overflow-hidden select-none cursor-crosshair"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(var(--hub-accent-glow), 0.12), transparent 62%), linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      >
        {/* Hit / Miss Feedback Ripples */}
        {ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full animate-ping ${
              r.kind === 'hit'
                ? 'w-10 h-10 border-2 border-[var(--hub-accent-bright)] bg-[var(--hub-accent)]/20'
                : 'w-6 h-6 border border-rose-500/80 bg-rose-500/20'
            }`}
            style={{ left: `${r.xPct}%`, top: `${r.yPct}%` }}
          />
        ))}

        {/* Active Target Node */}
        {phase === 'running' && (
          <button
            type="button"
            data-aim-target="true"
            onPointerDown={handleTargetHit}
            aria-label={`Hit target ${hits + 1} of ${targetGoal}`}
            style={{
              left: `${target.xPct}%`,
              top: `${target.yPct}%`,
              width: `${diffConfig.targetSizePx}px`,
              height: `${diffConfig.targetSizePx}px`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center cursor-crosshair active:scale-90 transition-transform duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span
              className="absolute inset-0 rounded-full border-2 border-[var(--hub-accent-bright)] shadow-[0_0_24px_rgba(var(--hub-accent-glow),0.75)]"
              style={{
                background:
                  'radial-gradient(circle, #ffffff 0%, var(--hub-accent-bright) 28%, var(--hub-accent) 62%, rgba(9,9,14,0.85) 100%)',
              }}
            />
            <span className="relative w-2 h-2 rounded-full bg-white shadow" />
          </button>
        )}

        {/* Idle Overlay */}
        {phase === 'idle' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3 bg-black/25">
            <span className="w-12 h-12 rounded-2xl bg-[rgba(var(--hub-accent-glow),0.15)] border border-[var(--hub-accent-border)] flex items-center justify-center">
              <Crosshair className="w-6 h-6 text-[var(--hub-accent-bright)]" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-2xl sm:text-3xl font-black text-white">
                Apex Aim Trainer
              </h3>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-md">
                {diffConfig.hint}. Hit {targetGoal} glowing targets as quickly and accurately as possible to earn Skill XP.
              </p>
            </div>
            <button
              type="button"
              data-aim-start="true"
              onClick={startRun}
              className="mt-1 inline-flex items-center gap-2 px-6 py-3 rounded-xl hub-crimson-cta text-sm font-display font-black uppercase tracking-wider text-white cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
              Start Calibration
            </button>
          </div>
        )}

        {/* Result Overlay */}
        {phase === 'done' && finalScore !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3 bg-[#06060b]/88 backdrop-blur-sm">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              {wasNewPb ? <Trophy className="w-3.5 h-3.5 text-amber-300" /> : <Zap className="w-3.5 h-3.5" />}
              <span>
                {wasNewPb ? 'New Personal Best · ' : ''}
                {getAimTier(finalScore)}
              </span>
            </div>
            <div className="font-mono-num text-4xl sm:text-5xl font-black text-white tabular-nums">
              {finalScore.toLocaleString()}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-mono-num text-zinc-300">
              <span>{accuracyPct}% accuracy</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>{avgMs ?? 0}ms avg</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>Best streak {bestStreak}</span>
              {computeAimXpReward(finalScore, accuracyPct, hits) > 0 && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-emerald-300 font-bold">
                    +{computeAimXpReward(finalScore, accuracyPct, hits)} XP
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={startRun}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hub-crimson-cta text-xs font-bold text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Run Again
            </button>
          </div>
        )}
      </div>

      {/* Benchmark Scale */}
      <div className="max-w-3xl mx-auto pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-zinc-400 font-mono-num">
        <span>800+ pts Steady (+10 XP)</span>
        <span aria-hidden="true" className="text-zinc-700">·</span>
        <span>2,200+ pts Sharpshooter (+18 XP)</span>
        <span aria-hidden="true" className="text-zinc-700">·</span>
        <span>3,800+ pts Apex Marksman (+28 XP)</span>
      </div>
    </div>
  );
};
