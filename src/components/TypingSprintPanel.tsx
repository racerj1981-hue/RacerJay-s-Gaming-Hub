import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, RotateCcw, SkipForward, Trophy, Zap } from 'lucide-react';
import {
  TYPING_PASSAGES,
  computeTypingMetrics,
  computeTypingSkillReward,
  getTypingTier,
  pickNextPassageIndex,
} from '../utils/typingStats';

interface TypingSprintPanelProps {
  bestWpm: number | null;
  onCompleteSprint: (wpm: number, accuracy: number, reward: { xp: number }) => void;
}

export const TypingSprintPanel: React.FC<TypingSprintPanelProps> = ({
  bestWpm,
  onCompleteSprint,
}) => {
  const [passageIdx, setPassageIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [lastReward, setLastReward] = useState<{ xp: number } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const targetText = TYPING_PASSAGES[passageIdx] ?? TYPING_PASSAGES[0];
  const isRunning = startedAt !== null && finishedAt === null;

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const elapsedMs = useMemo(() => {
    if (startedAt === null) return 0;
    const end = finishedAt ?? nowMs;
    return Math.max(0, end - startedAt);
  }, [startedAt, finishedAt, nowMs]);

  const metrics = useMemo(
    () => computeTypingMetrics(targetText, typed, elapsedMs),
    [targetText, typed, elapsedMs]
  );

  const tier = useMemo(() => getTypingTier(metrics.netWpm), [metrics.netWpm]);

  const resetSprint = (nextIdx?: number) => {
    if (nextIdx !== undefined) setPassageIdx(nextIdx);
    setTyped('');
    setStartedAt(null);
    setFinishedAt(null);
    setLastReward(null);
    setNowMs(Date.now());
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (finishedAt !== null) return;
    const nextVal = e.target.value.slice(0, targetText.length);
    const ts = Date.now();
    let effectiveStart = startedAt;
    if (effectiveStart === null && nextVal.length > 0) {
      effectiveStart = ts;
      setStartedAt(ts);
    }
    setNowMs(ts);
    setTyped(nextVal);

    if (nextVal.length === targetText.length) {
      setFinishedAt(ts);
      const finalElapsed = effectiveStart !== null ? Math.max(500, ts - effectiveStart) : 1000;
      const finalMetrics = computeTypingMetrics(targetText, nextVal, finalElapsed);
      const reward = computeTypingSkillReward(finalMetrics.netWpm, finalMetrics.accuracy);
      setLastReward(reward);
      onCompleteSprint(finalMetrics.netWpm, finalMetrics.accuracy, reward);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-lg font-black text-white">
            <Keyboard className="h-5 w-5 text-amber-400" />
            <span>Typing Sprint</span>
            <span
              className="rounded-md border border-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: tier.color, backgroundColor: 'rgba(255,255,255,0.04)' }}
            >
              {tier.label}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Type the passage cleanly at 80%+ accuracy to earn Hub XP.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetSprint()}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-zinc-200 transition hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => resetSprint(pickNextPassageIndex(passageIdx))}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Next Passage
          </button>
        </div>
      </div>

      {/* Live Telemetry Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Net WPM</div>
          <div className="mt-0.5 text-2xl font-black tabular-nums text-amber-400">
            {startedAt ? metrics.netWpm : 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Accuracy</div>
          <div className="mt-0.5 text-2xl font-black tabular-nums text-emerald-300">
            {metrics.accuracy}%
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Progress</div>
          <div className="mt-0.5 text-2xl font-black tabular-nums text-cyan-300">
            {metrics.progressPercent}%
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
            <Trophy className="h-3 w-3 text-amber-400" />
            Best WPM
          </div>
          <div className="mt-0.5 text-2xl font-black tabular-nums text-white">
            {bestWpm !== null ? bestWpm : '—'}
          </div>
        </div>
      </div>

      {/* Interactive Passage Display */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="cursor-text rounded-2xl border border-white/10 bg-[#0b0d14] p-5 font-mono text-base leading-relaxed tracking-wide shadow-inner"
      >
        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-100"
            style={{ width: `${metrics.progressPercent}%` }}
          />
        </div>
        <p className="select-none break-words">
          {targetText.split('').map((ch, idx) => {
            let cls = 'text-zinc-500';
            if (idx < typed.length) {
              cls =
                typed[idx] === ch
                  ? 'text-emerald-300'
                  : 'rounded bg-rose-500/30 text-rose-200 underline decoration-rose-400';
            } else if (idx === typed.length && finishedAt === null) {
              cls = 'rounded bg-amber-400/25 text-white ring-1 ring-amber-400/70';
            }
            return (
              <span key={idx} className={cls}>
                {ch}
              </span>
            );
          })}
        </p>

        <input
          ref={inputRef}
          type="text"
          value={typed}
          onChange={handleChange}
          aria-label="Typing Sprint Input"
          placeholder="Click here and start typing the passage above..."
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          className="mt-4 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 font-mono text-sm text-white placeholder-zinc-500 focus:border-amber-400/60 focus:outline-none"
        />
      </div>

      {/* Completion Banner */}
      {finishedAt !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-200">
            <Zap className="h-4 w-4 text-amber-300" />
            <span>
              Sprint Complete! <strong className="text-white">{metrics.netWpm} WPM</strong> at{' '}
              <strong className="text-white">{metrics.accuracy}%</strong> accuracy
              {lastReward && lastReward.xp > 0
                ? ` (+${lastReward.xp} XP)`
                : ' (Hit 80%+ accuracy & 15+ WPM to earn XP)'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => resetSprint(pickNextPassageIndex(passageIdx))}
            className="cursor-pointer rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-amber-400"
          >
            Next Sprint
          </button>
        </div>
      )}
    </div>
  );
};
