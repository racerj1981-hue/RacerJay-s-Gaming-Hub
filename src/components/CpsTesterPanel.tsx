import React, { useEffect, useRef, useState } from 'react';
import { MousePointerClick, RotateCcw, Zap } from 'lucide-react';
import {
  computeCps,
  computeCpsXpReward,
  CPS_DURATIONS,
  CpsDurationSec,
  formatCps,
  getCpsTier,
} from '../utils/cpsStats';
import { soundFx } from '../utils/sound';

interface CpsTesterPanelProps {
  bestCps: number | null;
  onCompleteCps: (cps: number, xpReward: number) => void;
}

export const CpsTesterPanel: React.FC<CpsTesterPanelProps> = ({
  bestCps,
  onCompleteCps,
}) => {
  const [durationSec, setDurationSec] = useState<CpsDurationSec>(5);
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [clicks, setClicks] = useState(0);
  const [remainingMs, setRemainingMs] = useState(5000);
  const [finalCps, setFinalCps] = useState<number | null>(null);
  const [wasNewPb, setWasNewPb] = useState(false);

  const phaseRef = useRef<'idle' | 'running' | 'done'>('idle');
  const clicksRef = useRef(0);
  const startTimeRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return clearTimer;
  }, []);

  const resetRun = (nextDuration: CpsDurationSec = durationSec) => {
    clearTimer();
    phaseRef.current = 'idle';
    clicksRef.current = 0;
    setPhase('idle');
    setClicks(0);
    setRemainingMs(nextDuration * 1000);
    setFinalCps(null);
    setWasNewPb(false);
  };

  const finishRun = (dur: CpsDurationSec) => {
    clearTimer();
    phaseRef.current = 'done';
    const cps = computeCps(clicksRef.current, dur);
    const beatPb = bestCps === null || cps > bestCps;
    const xp = computeCpsXpReward(cps);
    setPhase('done');
    setRemainingMs(0);
    setFinalCps(cps);
    setWasNewPb(beatPb);
    if (beatPb && cps > 0) soundFx.newBest();
    else soundFx.score();
    onCompleteCps(cps, xp);
  };

  const finishRunRef = useRef(finishRun);
  finishRunRef.current = finishRun;

  const handlePadClick = () => {
    if (phaseRef.current === 'done') return;

    if (phaseRef.current === 'idle') {
      phaseRef.current = 'running';
      clicksRef.current = 1;
      setClicks(1);
      setPhase('running');
      setFinalCps(null);
      setWasNewPb(false);
      startTimeRef.current = performance.now();
      const targetDuration = durationSec;
      const targetMs = targetDuration * 1000;
      setRemainingMs(targetMs);
      soundFx.uiClick();

      clearTimer();
      timerRef.current = window.setInterval(() => {
        const elapsed = performance.now() - startTimeRef.current;
        const left = Math.max(0, targetMs - elapsed);
        setRemainingMs(left);
        if (left <= 0) {
          finishRunRef.current(targetDuration);
        }
      }, 40);
      return;
    }

    clicksRef.current += 1;
    setClicks(clicksRef.current);
    soundFx.uiHover();
  };

  const elapsedSec = (durationSec * 1000 - remainingMs) / 1000;
  const liveCps =
    phase === 'running'
      ? elapsedSec < 0.25
        ? 0
        : computeCps(clicks, elapsedSec)
      : phase === 'done' && finalCps !== null
      ? finalCps
      : 0;

  return (
    <div data-cps-tester="true" className="p-6 sm:p-10 space-y-7 text-center">
      {/* Duration Switcher & Live Telemetry */}
      <div className="max-w-xl mx-auto flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Select CPS test duration"
          className="inline-flex items-center p-1 rounded-xl hub-recessed-well"
        >
          {CPS_DURATIONS.map((sec) => {
            const active = durationSec === sec;
            return (
              <button
                key={sec}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  soundFx.uiNav();
                  setDurationSec(sec);
                  resetRun(sec);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active ? 'hub-segment-active text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {sec}s Test
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-5 font-mono-num text-xs">
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Timer</div>
            <div className="text-sm font-bold text-white tabular-nums">
              {(remainingMs / 1000).toFixed(2)}s
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Live Speed</div>
            <div className="text-sm font-bold text-[var(--hub-accent-bright)] tabular-nums">
              {liveCps.toFixed(1)} CPS
            </div>
          </div>
          <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">Best CPS</div>
            <div className="text-sm font-bold text-amber-300 tabular-nums">
              {formatCps(bestCps)}
            </div>
          </div>
        </div>
      </div>

      {/* Big Tactile Click Pad */}
      <button
        type="button"
        data-cps-pad="true"
        onClick={handlePadClick}
        onKeyDown={(e) => {
          if (e.repeat && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
          }
        }}
        className={`w-full max-w-xl mx-auto min-h-[210px] py-8 px-6 rounded-2xl font-display transition-all active:scale-[0.985] cursor-pointer flex flex-col items-center justify-center gap-2 select-none ${
          phase === 'running'
            ? 'bg-gradient-to-br from-white/[0.08] via-[#111019] to-[rgba(var(--hub-accent-glow),0.18)] border-2 border-[var(--hub-accent-bright)] shadow-[0_0_40px_-10px_rgba(var(--hub-accent-glow),0.65)]'
            : phase === 'done'
            ? 'bg-white/[0.04] border border-emerald-400/40 cursor-default'
            : 'hub-recessed-well hover:bg-[#12111a] hover:border-[var(--hub-accent-border)] shadow-[0_22px_44px_-18px_rgba(0,0,0,0.95),inset_0_2px_12px_rgba(0,0,0,0.7)]'
        }`}
      >
        {phase === 'idle' && (
          <>
            <MousePointerClick className="w-8 h-8 text-[var(--hub-accent-bright)] mb-1" />
            <span className="text-2xl sm:text-3xl font-extrabold text-white">
              Click Fast to Start ({durationSec}s)
            </span>
            <span className="text-xs font-sans font-medium text-zinc-400">
              Timer starts on your very first click · Beat 6.0 CPS to earn Skill XP
            </span>
          </>
        )}

        {phase === 'running' && (
          <>
            <span className="font-mono-num text-5xl sm:text-6xl font-black text-white tabular-nums">
              {clicks}
            </span>
            <span className="text-sm font-sans font-bold text-[var(--hub-accent-bright)]">
              Keep clicking · {liveCps.toFixed(1)} CPS
            </span>
          </>
        )}

        {phase === 'done' && finalCps !== null && (
          <>
            <span className="inline-flex items-center gap-1.5 text-xs font-sans font-bold uppercase tracking-wider text-emerald-300">
              <Zap className="w-3.5 h-3.5" />
              {wasNewPb ? 'New Personal Best · ' : ''}
              {getCpsTier(finalCps)}
            </span>
            <span className="font-mono-num text-4xl sm:text-5xl font-black text-white tabular-nums">
              {finalCps.toFixed(1)} CPS
            </span>
            <span className="text-xs font-sans text-zinc-400">
              {clicks} clicks in {durationSec} seconds
              {computeCpsXpReward(finalCps) > 0 ? ` · +${computeCpsXpReward(finalCps)} XP earned` : ''}
            </span>
          </>
        )}
      </button>

      {phase === 'done' && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              soundFx.uiClick();
              resetRun(durationSec);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hub-crimson-cta text-xs font-bold text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Run Again
          </button>
        </div>
      )}

      {/* Clean Benchmark Scale */}
      <div className="max-w-xl mx-auto pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-zinc-400 font-mono-num">
        <span>6.0+ CPS Quick Trigger (+10 XP)</span>
        <span aria-hidden="true" className="text-zinc-700">·</span>
        <span>8.5+ CPS Track Turbo (+18 XP)</span>
        <span aria-hidden="true" className="text-zinc-700">·</span>
        <span>11.0+ CPS Overclocked (+28 XP)</span>
      </div>
    </div>
  );
};
