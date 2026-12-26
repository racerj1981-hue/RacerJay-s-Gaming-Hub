import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Dices, Play, RotateCw, Sparkles, Star, Trophy, X } from 'lucide-react';
import { GameId, GameMeta } from '../types';
import { formatDurationExact } from '../utils/activityStats';
import {
  buildSpinReelSequence,
  getEligibleWheelGames,
  MysteryWheelFilter,
  pickMysteryWheelGame,
} from '../utils/mysteryWheel';
import { soundFx } from '../utils/sound';

interface MysteryWheelModalProps {
  open: boolean;
  catalog: GameMeta[];
  favorites: GameId[];
  highScores: Partial<Record<GameId, number>>;
  gamePlaySeconds?: Partial<Record<GameId, number>>;
  reducedMotion?: boolean;
  onClose: () => void;
  onLaunchGame: (game: GameMeta) => void;
}

const WHEEL_FILTERS: MysteryWheelFilter[] = [
  'All',
  'Favorites',
  'Racing',
  'Arcade',
  'Action',
  'Strategy',
  'Puzzle',
];

export const MysteryWheelModal: React.FC<MysteryWheelModalProps> = ({
  open,
  catalog,
  favorites,
  highScores,
  gamePlaySeconds = {},
  reducedMotion = false,
  onClose,
  onLaunchGame,
}) => {
  const [filter, setFilter] = useState<MysteryWheelFilter>('All');
  const [spinning, setSpinning] = useState(false);
  const [displayedGame, setDisplayedGame] = useState<GameMeta | null>(null);
  const [winner, setWinner] = useState<GameMeta | null>(null);
  const lastWinnerIdRef = useRef<GameId | null>(null);
  const timersRef = useRef<number[]>([]);

  const eligibleGames = useMemo(
    () => getEligibleWheelGames(catalog, favorites, filter),
    [catalog, favorites, filter]
  );

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const runSpin = useCallback(
    (pool: GameMeta[]) => {
      clearTimers();
      const chosen = pickMysteryWheelGame(pool, lastWinnerIdRef.current);
      if (!chosen) return;
      lastWinnerIdRef.current = chosen.id;

      if (reducedMotion) {
        setSpinning(false);
        setDisplayedGame(chosen);
        setWinner(chosen);
        soundFx.newBest();
        return;
      }

      const sequence = buildSpinReelSequence(pool, chosen, 15);
      setSpinning(true);
      setWinner(null);
      setDisplayedGame(sequence[0]);
      soundFx.uiLaunch();

      let elapsed = 0;
      sequence.forEach((item, idx) => {
        // Decelerating tick intervals from 55ms up to 220ms for tactile roulette feel
        const stepDelay = idx === 0 ? 0 : Math.round(55 + Math.pow(idx / sequence.length, 2.2) * 180);
        elapsed += stepDelay;
        const timerId = window.setTimeout(() => {
          setDisplayedGame(item);
          if (idx < sequence.length - 1) {
            soundFx.uiHover();
          } else {
            setSpinning(false);
            setWinner(chosen);
            soundFx.newBest();
          }
        }, elapsed);
        timersRef.current.push(timerId);
      });
    },
    [clearTimers, reducedMotion]
  );

  // Auto-spin once cleanly on modal open
  useEffect(() => {
    if (!open) {
      clearTimers();
      setSpinning(false);
      return;
    }
    const initialPool = getEligibleWheelGames(catalog, favorites, filter);
    runSpin(initialPool);
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundFx.uiClose();
        onClose();
        return;
      }
      if (e.code === 'Space' && !e.repeat && !spinning && eligibleGames.length > 0) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT')) return;
        e.preventDefault();
        runSpin(eligibleGames);
        return;
      }
      if (e.key === 'Enter' && !spinning && winner) {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === 'BUTTON') return;
        e.preventDefault();
        onClose();
        onLaunchGame(winner);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, onLaunchGame, spinning, eligibleGames, runSpin, winner]);

  if (!open) return null;

  const activeCard = displayedGame ?? eligibleGames[0] ?? catalog[0];
  const activeBest = activeCard ? highScores[activeCard.id] ?? 0 : 0;
  const activePlaySeconds = activeCard ? gamePlaySeconds[activeCard.id] ?? 0 : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Mystery Wheel Game Picker"
      onClick={() => {
        soundFx.uiClose();
        onClose();
      }}
    >
      <div
        className="hub-pop-enter w-full max-w-xl rounded-3xl hub-cabinet border border-white/12 overflow-hidden shadow-[0_32px_90px_-18px_rgba(0,0,0,0.96)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Rule */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#ff2229] via-[#ff8a2b] to-amber-300"
        />

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl hub-crimson-cta flex items-center justify-center shrink-0">
                <Dices className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-black text-white tracking-[-0.02em] leading-tight">
                  Mystery Wheel
                </h2>
                <p className="text-xs text-zinc-400">
                  Spin to pick from {eligibleGames.length}{' '}
                  {filter === 'All' ? 'games' : `${filter.toLowerCase()} picks`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.uiClose();
                onClose();
              }}
              aria-label="Close Mystery Wheel"
              className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Filter Bar */}
          <div
            role="radiogroup"
            aria-label="Filter Mystery Wheel pool"
            className="flex flex-wrap items-center gap-1.5"
          >
            {WHEEL_FILTERS.map((item) => {
              const active = filter === item;
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    soundFx.uiClick();
                    setFilter(item);
                    const nextPool = getEligibleWheelGames(catalog, favorites, item);
                    runSpin(nextPool);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'hub-segment-active text-white'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {item === 'Favorites' && <Star className="w-3 h-3 text-amber-300" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>

          {/* Kinetic Roulette Stage */}
          {activeCard && (
            <div
              data-wheel-spinning={spinning ? 'true' : 'false'}
              data-wheel-winner={winner?.id ?? ''}
              className={`relative rounded-2xl overflow-hidden border transition-all duration-200 ${
                winner && !spinning
                  ? 'border-amber-400/70 shadow-[0_18px_45px_-16px_rgba(251,191,36,0.45)]'
                  : 'border-white/12'
              }`}
            >
              <div className="relative h-48 sm:h-52 w-full bg-[#090910] overflow-hidden">
                {activeCard.coverImage && (
                  <img
                    src={activeCard.coverImage}
                    alt={activeCard.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-transform duration-150 ${
                      spinning ? 'scale-108 blur-[1px] brightness-75' : 'scale-100 brightness-90'
                    }`}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#08080e] via-[#08080e]/45 to-transparent" />

                {/* Top Center Wheel Marker */}
                <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-black/75 border border-white/15 backdrop-blur-md flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-[0.14em] text-amber-300 whitespace-nowrap">
                  <Sparkles className={`w-3.5 h-3.5 ${spinning ? 'animate-spin' : ''}`} />
                  <span>{spinning ? 'Spinning Grid…' : 'Selected Pick'}</span>
                </div>

                {/* Selected Game Metadata Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-num uppercase tracking-wider text-[var(--hub-accent-bright)] font-bold">
                      {activeCard.category}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-black text-white tracking-[-0.02em] truncate">
                      {activeCard.title}
                    </h3>
                    <p className="text-xs text-zinc-300 truncate mt-0.5">{activeCard.tagline}</p>
                  </div>

                  {!spinning && activeBest > 0 ? (
                    <div className="px-2.5 py-1.5 rounded-xl bg-black/75 border border-white/12 text-right shrink-0">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Best</div>
                      <div className="font-mono-num text-xs font-extrabold text-amber-300 inline-flex items-center gap-1">
                        <Trophy className="w-3 h-3" />
                        {activeBest.toLocaleString()}
                      </div>
                    </div>
                  ) : !spinning && activePlaySeconds > 0 ? (
                    <div className="px-2.5 py-1.5 rounded-xl bg-black/75 border border-white/12 text-right shrink-0">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Played</div>
                      <div className="font-mono-num text-xs font-extrabold text-zinc-200 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[var(--hub-accent-bright)]" />
                        {formatDurationExact(activePlaySeconds)}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="px-4 py-2.5 bg-white/[0.03] border-t border-white/[0.07] flex items-center justify-between gap-3 text-xs text-zinc-400">
                <span className="truncate">
                  <strong className="text-zinc-200 font-semibold">Controls:</strong> {activeCard.controls}
                </span>
                <span className="hidden sm:inline font-mono-num text-[11px] text-zinc-500 shrink-0">
                  Space spin · Enter play
                </span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={spinning || eligibleGames.length === 0}
              onClick={() => runSpin(eligibleGames)}
              className="flex-1 py-3 px-4 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <RotateCw className={`w-4 h-4 text-[var(--hub-accent-bright)] ${spinning ? 'animate-spin' : ''}`} />
              {spinning ? 'Spinning…' : 'Spin Again'}
            </button>

            <button
              type="button"
              disabled={spinning || !winner}
              onClick={() => {
                if (!winner) return;
                onClose();
                onLaunchGame(winner);
              }}
              className="flex-1 py-3 px-5 rounded-xl hub-crimson-cta text-sm font-display font-black uppercase tracking-wider text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play {winner ? winner.title : 'Pick'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
