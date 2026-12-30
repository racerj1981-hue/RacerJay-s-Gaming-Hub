import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  Gamepad2,
  Gift,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { DailyQuestProgressState } from '../types';
import {
  DailyQuestMetric,
  evaluateDailyQuests,
  formatTimeUntilLocalMidnight,
} from '../utils/dailyQuests';
import { soundFx } from '../utils/sound';

interface DailyQuestsPanelProps {
  dailyQuests: DailyQuestProgressState | undefined;
  variant: 'section' | 'modal';
  open?: boolean;
  onClose?: () => void;
  onClaimQuest: (questId: string) => void;
  onClaimSweep: () => void;
}

function QuestMetricIcon({ metric, completed }: { metric: DailyQuestMetric; completed: boolean }) {
  const colorClass = completed ? 'text-emerald-300' : 'text-[var(--hub-accent-bright)]';
  if (metric === 'playSeconds') return <Clock className={`w-4 h-4 ${colorClass}`} />;
  if (metric === 'uniqueGames') return <Gamepad2 className={`w-4 h-4 ${colorClass}`} />;
  if (metric === 'sessions') return <Flame className={`w-4 h-4 ${colorClass}`} />;
  return <Trophy className={`w-4 h-4 ${colorClass}`} />;
}

export const DailyQuestsPanel: React.FC<DailyQuestsPanelProps> = ({
  dailyQuests,
  variant,
  open = true,
  onClose,
  onClaimQuest,
  onClaimSweep,
}) => {
  const evaluated = useMemo(() => evaluateDailyQuests(dailyQuests), [dailyQuests]);
  const [resetLabel, setResetLabel] = useState(() => formatTimeUntilLocalMidnight());

  useEffect(() => {
    setResetLabel(formatTimeUntilLocalMidnight());
    const id = window.setInterval(() => {
      setResetLabel(formatTimeUntilLocalMidnight());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (variant !== 'modal' || !open || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundFx.uiClose();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, open, onClose]);

  if (variant === 'modal' && !open) return null;

  const content = (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-[var(--hub-accent-border)] flex items-center justify-center shrink-0">
            <Target className="w-4.5 h-4.5 text-[var(--hub-accent-bright)]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-black text-white tracking-[-0.02em] leading-tight">
              Daily Quests
            </h2>
            <p className="text-xs text-zinc-400">
              3 fresh missions every day · Resets in{' '}
              <span className="font-mono-num text-zinc-200 font-semibold">{resetLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {evaluated.quests.filter((q) => q.claimable).length >= 2 && (
            <button
              type="button"
              onClick={() => {
                for (const item of evaluated.quests) {
                  if (item.claimable) {
                    onClaimQuest(item.quest.id);
                  }
                }
              }}
              className="px-3 py-1.5 rounded-xl hub-crimson-cta font-bold text-xs text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Claim All ({evaluated.quests.filter((q) => q.claimable).length})
            </button>
          )}
          <span className="font-mono-num text-xs font-bold text-zinc-300 tabular-nums">
            {evaluated.claimedCount} / {evaluated.quests.length} claimed
          </span>
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={() => {
                soundFx.uiClose();
                onClose();
              }}
              aria-label="Close Daily Quests"
              className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3 Rotating Daily Quest Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {evaluated.quests.map((item) => {
          const { quest, progressPercent, progressLabel, completed, claimed, claimable } = item;
          return (
            <div
              key={quest.id}
              data-daily-quest-id={quest.id}
              className={`relative rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                claimable
                  ? 'bg-gradient-to-br from-amber-500/15 via-[#14131c] to-[#ff5a1f]/12 border border-amber-400/60 shadow-[0_14px_30px_-16px_rgba(251,191,36,0.45)]'
                  : claimed
                  ? 'bg-emerald-500/[0.06] border border-emerald-400/30'
                  : 'hub-card-glass'
              }`}
            >
              <div
                aria-hidden="true"
                className={`h-[2px] w-full bg-gradient-to-r ${
                  claimed
                    ? 'from-emerald-400 to-emerald-400/20'
                    : claimable
                    ? 'from-amber-300 via-[#ff8a2b] to-transparent'
                    : 'from-white/15 to-transparent'
                }`}
              />

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                          completed
                            ? 'bg-emerald-500/15 border-emerald-400/40'
                            : 'bg-white/[0.05] border-white/10'
                        }`}
                      >
                        <QuestMetricIcon metric={quest.metric} completed={completed} />
                      </div>
                      <h3 className="font-display font-extrabold text-[15px] text-white truncate">
                        {quest.title}
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{quest.description}</p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="text-zinc-300 font-semibold tabular-nums">{progressLabel}</span>
                    <span className="text-[var(--hub-accent-bright)] font-bold shrink-0">
                      +{quest.xpReward} XP
                    </span>
                  </div>

                  <div className="h-1.5 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/[0.08]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPercent}%`,
                        background:
                          claimed || completed
                            ? '#34d399'
                            : 'linear-gradient(90deg, var(--hub-red), var(--hub-accent-bright))',
                      }}
                    />
                  </div>

                  {claimable ? (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(quest.id)}
                      className="w-full py-2 px-3 rounded-xl hub-crimson-cta font-bold text-xs text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Claim Reward
                    </button>
                  ) : claimed ? (
                    <div className="w-full py-1.5 px-3 rounded-xl bg-emerald-500/12 border border-emerald-400/25 text-emerald-300 font-semibold text-xs inline-flex items-center justify-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      Claimed Today
                    </div>
                  ) : (
                    <div className="text-[11px] font-mono-num text-zinc-500 text-right tabular-nums">
                      {progressPercent}% complete
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* All-3 Daily Sweep Bonus Chest */}
      <div
        data-daily-sweep-chest="true"
        className={`rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border transition-all ${
          evaluated.sweepClaimable
            ? 'bg-gradient-to-r from-amber-500/18 via-[#19141d] to-[#ff5a1f]/18 border-amber-400/65 shadow-[0_14px_34px_-14px_rgba(251,191,36,0.45)]'
            : evaluated.sweepClaimed
            ? 'bg-emerald-500/[0.06] border-emerald-400/30'
            : 'bg-white/[0.03] border-white/[0.08]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              evaluated.sweepClaimable
                ? 'bg-amber-400/20 border-amber-300/60 text-amber-300'
                : evaluated.sweepClaimed
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-white/[0.05] border-white/10 text-zinc-400'
            }`}
          >
            <Gift className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-extrabold text-base text-white">
                Daily Sweep Chest
              </h3>
              <span className="font-mono-num text-xs font-bold text-amber-300">
                +{evaluated.sweepXpReward} XP
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {evaluated.sweepClaimed
                ? 'All 3 daily missions swept! Come back tomorrow for a fresh set.'
                : evaluated.sweepClaimable
                ? 'All 3 missions claimed — pop open your bonus chest now!'
                : `Claim all 3 daily missions (${evaluated.claimedCount}/3 claimed) to unlock this bonus chest.`}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {evaluated.sweepClaimable ? (
            <button
              type="button"
              onClick={onClaimSweep}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-[#ff7a18] hover:brightness-110 text-black font-display font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              Open Chest
            </button>
          ) : evaluated.sweepClaimed ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-emerald-300 text-xs font-bold whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              Chest Opened
            </span>
          ) : (
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className={`w-6 h-2 rounded-full transition-colors ${
                    idx < evaluated.claimedCount
                      ? 'bg-emerald-400'
                      : idx < evaluated.completedCount
                      ? 'bg-amber-300'
                      : 'bg-white/10'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === 'section') {
    return (
      <section aria-label="Daily Quests" className="rounded-3xl hub-card-glass p-5 sm:p-6">
        {content}
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Quests"
      onClick={() => {
        soundFx.uiClose();
        onClose?.();
      }}
    >
      <div
        className="hub-pop-enter w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl hub-cabinet border border-white/12 p-5 sm:p-6 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.95)]"
        onClick={(e) => e.stopPropagation()}
      >
        {content}
      </div>
    </div>
  );
};
