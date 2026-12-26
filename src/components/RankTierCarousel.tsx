import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Compass, Flame, Lock } from 'lucide-react';
import {
  getTierProgressSummary,
  HUB_RANK_TIERS,
  RankTier,
} from '../utils/rankCelebration';
import { soundFx } from '../utils/sound';
import { RankBadge } from './RankBadge';

interface RankTierCarouselProps {
  totalXp: number;
  activeTierIndex: number;
  rankTier: RankTier;
  totalGamesCount: number;
}

const SHORT_DIVISION_LABELS: Record<string, string> = {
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

export const RankTierCarousel: React.FC<RankTierCarouselProps> = ({
  totalXp,
  activeTierIndex,
  rankTier,
  totalGamesCount,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(activeTierIndex);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [activeOffscreen, setActiveOffscreen] = useState(false);

  // Sync selected tier whenever the player promotes to a new tier
  useEffect(() => {
    setSelectedIdx(activeTierIndex);
  }, [activeTierIndex]);

  const updateScrollAffordances = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft < maxScroll - 8);

    const activeCard = cardRefs.current[activeTierIndex];
    if (activeCard) {
      const cardLeft = activeCard.offsetLeft;
      const cardRight = cardLeft + activeCard.offsetWidth;
      const viewLeft = el.scrollLeft;
      const viewRight = viewLeft + el.clientWidth;
      setActiveOffscreen(cardRight < viewLeft + 16 || cardLeft > viewRight - 16);
    } else {
      setActiveOffscreen(false);
    }
  }, [activeTierIndex]);

  const scrollToTier = useCallback((idx: number, smooth = true) => {
    const el = scrollerRef.current;
    const card = cardRefs.current[idx];
    if (!el || !card) return;
    const targetLeft = Math.max(
      0,
      card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2
    );
    el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Center the active tier cleanly on initial mount / resize
  useEffect(() => {
    scrollToTier(activeTierIndex, false);
    const raf = window.requestAnimationFrame(updateScrollAffordances);
    const onResize = () => updateScrollAffordances();
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [activeTierIndex, scrollToTier, updateScrollAffordances]);

  // Allow desktop mouse wheel to scroll horizontally when hovering the tier track
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;

    // Intercept vertical wheel gestures while the horizontal track has room in that direction
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      const scrollingRight = e.deltaY > 0;
      const atStart = el.scrollLeft <= 1;
      const atEnd = el.scrollLeft >= maxScroll - 1;
      if ((scrollingRight && !atEnd) || (!scrollingRight && !atStart)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        updateScrollAffordances();
      }
    }
  };

  const handleTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(HUB_RANK_TIERS.length - 1, selectedIdx + 1);
      setSelectedIdx(next);
      scrollToTier(next, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = Math.max(0, selectedIdx - 1);
      setSelectedIdx(prev);
      scrollToTier(prev, true);
    }
  };

  const inspectedSummary = useMemo(
    () => getTierProgressSummary(selectedIdx, totalXp),
    [selectedIdx, totalXp]
  );

  const roadmapFillPercent =
    HUB_RANK_TIERS.length > 1
      ? Math.round((activeTierIndex / (HUB_RANK_TIERS.length - 1)) * 100)
      : 100;

  return (
    <section
      aria-label="Hub Rank Divisions"
      data-testid="rank-divisions-carousel"
      className="rounded-3xl hub-card-glass overflow-hidden"
    >
      {/* Compact Header with Scroll Controls & Progress Readout */}
      <div className="px-5 sm:px-6 pt-4 pb-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <Flame className="w-4 h-4 text-[#ff7a1a] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
              Rank Levels &amp; Divisions
            </h2>
            <span className="font-mono-num text-xs font-bold text-zinc-300 tabular-nums">
              Tier {activeTierIndex + 1}/{HUB_RANK_TIERS.length}
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            Scroll through all {HUB_RANK_TIERS.length} rank tiers · Earn XP on all {totalGamesCount} games
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-2 mr-1">
            <div className="w-24 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(8, roadmapFillPercent)}%`,
                  background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                }}
              />
            </div>
          </div>

          {activeOffscreen && (
            <button
              type="button"
              onClick={() => {
                soundFx.uiClick();
                setSelectedIdx(activeTierIndex);
                scrollToTier(activeTierIndex, true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg hub-glass-btn hover:border-[var(--hub-accent-border)] text-[11px] font-bold text-[var(--hub-accent-bright)] cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              My Tier
            </button>
          )}
        </div>
      </div>

      {/* Single-Row Horizontally Scrollable Level Track */}
      <div className="relative px-4 sm:px-5 pt-4 pb-3">
        {/* Edge Fade Indicators */}
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-10 z-10 bg-gradient-to-r from-[#0d0c13] via-[#0d0c13]/75 to-transparent"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 z-10 bg-gradient-to-l from-[#0d0c13] via-[#0d0c13]/75 to-transparent"
          />
        )}

        <div
          ref={scrollerRef}
          onScroll={updateScrollAffordances}
          onWheel={handleWheel}
          onKeyDown={handleTrackKeyDown}
          role="region"
          aria-label="Scrollable rank levels track"
          tabIndex={0}
          className="relative flex items-stretch gap-2.5 overflow-x-auto snap-x snap-proximity pb-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/60 rounded-xl"
        >
          {HUB_RANK_TIERS.map((tier, idx) => {
            const summary = getTierProgressSummary(idx, totalXp);
            const isCleared = summary.status === 'cleared';
            const isCurrent = summary.status === 'active';
            const isLocked = summary.status === 'locked';
            const isSelected = idx === selectedIdx;
            const shortLabel = SHORT_DIVISION_LABELS[tier.title] ?? tier.title;

            return (
              <button
                key={tier.title}
                ref={(node) => {
                  cardRefs.current[idx] = node;
                }}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Tier ${idx + 1}: ${tier.title}, ${summary.levelRangeLabel}, ${
                  isCurrent ? 'Active tier' : isCleared ? 'Cleared' : 'Locked'
                }`}
                onClick={() => {
                  soundFx.uiClick();
                  setSelectedIdx(idx);
                  scrollToTier(idx, true);
                }}
                className={`snap-start shrink-0 w-[124px] sm:w-[132px] rounded-2xl px-2.5 py-3 border text-center flex flex-col items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                  isCurrent
                    ? 'bg-gradient-to-b from-white/[0.09] to-white/[0.025] border-[#ff6a00]/65 shadow-[0_10px_24px_-14px_rgba(255,90,0,0.65)]'
                    : isSelected
                    ? 'bg-white/[0.07] border-white/30'
                    : isCleared
                    ? 'bg-emerald-500/[0.05] border-emerald-400/25 hover:border-emerald-400/45'
                    : 'bg-white/[0.02] border-white/[0.07] hover:bg-white/[0.045] hover:border-white/15'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-mono-num font-bold tabular-nums px-0.5">
                  <span className={isCurrent ? 'text-[#ff9d3b]' : isCleared ? 'text-emerald-300' : 'text-zinc-500'}>
                    T{String(idx + 1).padStart(2, '0')}
                  </span>
                  {isCleared ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : isLocked ? (
                    <Lock className="w-2.5 h-2.5 text-zinc-500" />
                  ) : (
                    <span className="text-[9.5px] uppercase tracking-wider text-[#ff9d3b]">Now</span>
                  )}
                </div>

                <div className={`transition-transform duration-200 ${isCurrent ? 'scale-105' : isLocked && !isSelected ? 'opacity-80' : ''}`}>
                  <RankBadge
                    tier={tier}
                    level={tier.minLevel}
                    size="sm"
                    locked={isLocked && !isSelected}
                    cleared={isCleared}
                  />
                </div>

                <div className="w-full min-w-0">
                  <div
                    className={`font-display text-xs font-bold leading-tight truncate ${
                      isCurrent
                        ? 'text-white'
                        : isCleared
                        ? 'text-emerald-200'
                        : isSelected
                        ? 'text-zinc-100'
                        : 'text-zinc-300'
                    }`}
                    title={tier.title}
                  >
                    {shortLabel}
                  </div>
                  <div
                    className="font-mono-num text-[10.5px] font-semibold mt-0.5 tabular-nums"
                    style={
                      isCurrent
                        ? { color: tier.accentTo }
                        : isCleared
                        ? { color: '#6ee7b7' }
                        : { color: '#a1a1aa' }
                    }
                  >
                    {summary.levelRangeLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-Line Inspected Tier Footer Strip */}
      <div className="px-5 sm:px-6 py-2.5 bg-black/30 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span
            className="font-display font-bold"
            style={{ color: inspectedSummary.tier.accentTo }}
          >
            Tier {inspectedSummary.index + 1}: {inspectedSummary.tier.title}
          </span>
          <span className="font-mono-num text-zinc-300 tabular-nums">
            {inspectedSummary.levelRangeLabel}
          </span>
        </div>

        <div className="font-mono-num text-[11px] font-semibold tabular-nums shrink-0">
          {inspectedSummary.status === 'active' ? (
            <span className="text-[#ff9d3b]">Your Current Division</span>
          ) : inspectedSummary.status === 'cleared' ? (
            <span className="text-emerald-300">Unlocked &amp; Cleared</span>
          ) : (
            <span className="text-zinc-300">
              {inspectedSummary.xpRemaining.toLocaleString()} XP to unlock{' '}
              <span className="text-zinc-500">({inspectedSummary.unlockTotalXp.toLocaleString()} total XP)</span>
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
