import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Clock,
  CornerDownLeft,
  Dices,
  EyeOff,
  Gamepad2,
  Search,
  Settings,
  Shuffle,
  Target,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { GAMES_CATALOG } from '../data/catalog';
import { GameId, GameMeta } from '../types';
import { formatPlaytimeClear } from '../utils/activityStats';
import { matchesCommandQuery } from '../utils/hubCatalog';
import { soundFx } from '../utils/sound';

interface CommandPaletteProps {
  open: boolean;
  highScores?: Partial<Record<GameId, number>>;
  gamePlaySeconds?: Partial<Record<GameId, number>>;
  onClose: () => void;
  onLaunchGame: (game: GameMeta) => void;
  onLaunchRandom: () => void;
  onOpenCalculator: () => void;
  onOpenProfile?: () => void;
  onOpenDailyQuests?: () => void;
  onOpenMysteryWheel?: () => void;
  onOpenSettings?: () => void;
  onActivateStealth: () => void;
}

interface QuickActionItem {
  id: string;
  label: string;
  hint: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  highScores = {},
  gamePlaySeconds = {},
  onClose,
  onLaunchGame,
  onLaunchRandom,
  onOpenCalculator,
  onOpenProfile,
  onOpenDailyQuests,
  onOpenMysteryWheel,
  onOpenSettings,
  onActivateStealth,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const keyboardNavRef = useRef(false);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      itemRefs.current = [];
      const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !keyboardNavRef.current) return;
    keyboardNavRef.current = false;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIndex]);

  const q = query.trim().toLowerCase();
  const matchingGames = useMemo(
    () =>
      GAMES_CATALOG.filter(
        (g) => !q || g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q)
      ),
    [q]
  );

  const allQuickActions = useMemo<QuickActionItem[]>(
    () => [
      ...(onOpenProfile
        ? [
            {
              id: 'profile',
              label: 'Open Racer Profile & Stats',
              hint: 'XP & Trophies',
              keywords: ['profile', 'rank', 'xp', 'stats', 'bounties', 'trophies', 'achievements', 'streak'],
              icon: User,
              run: () => {
                onOpenProfile();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenDailyQuests
        ? [
            {
              id: 'quests',
              label: 'View Today’s Daily Quests',
              hint: 'Bonus XP',
              keywords: ['quests', 'daily', 'missions', 'challenges', 'chest', 'xp'],
              icon: Target,
              run: () => {
                onOpenDailyQuests();
                onClose();
              },
            },
          ]
        : []),
      ...(onOpenMysteryWheel
        ? [
            {
              id: 'wheel',
              label: 'Spin the Mystery Game Wheel',
              hint: 'Pick a Game',
              keywords: ['wheel', 'spin', 'surprise', 'mystery', 'lucky'],
              icon: Dices,
              run: () => {
                onOpenMysteryWheel();
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'random',
        label: 'Launch Random Game',
        hint: 'Instant shuffle',
        keywords: ['random', 'shuffle', 'play'],
        icon: Shuffle,
        run: () => {
          onLaunchRandom();
          onClose();
        },
      },
      {
        id: 'stealth',
        label: 'Activate Stealth Calculator Disguise',
        hint: 'Panic Switch',
        keywords: ['stealth', 'panic', 'cloak', 'hide', 'boss', 'disguise'],
        icon: EyeOff,
        run: () => {
          onActivateStealth();
          onClose();
        },
      },
      {
        id: 'calculator',
        label: 'Open Tools & Study Calculator',
        hint: 'Console Tools',
        keywords: ['tools', 'calculator', 'notes', 'reflex', 'reaction', 'timer'],
        icon: Calculator,
        run: () => {
          onOpenCalculator();
          onClose();
        },
      },
      ...(onOpenSettings
        ? [
            {
              id: 'settings',
              label: 'Open Hub Settings & Save Backup',
              hint: 'Customize',
              keywords: ['settings', 'theme', 'accent', 'sound', 'backup', 'export', 'import', 'save'],
              icon: Settings,
              run: () => {
                onOpenSettings();
                onClose();
              },
            },
          ]
        : []),
    ],
    [
      onOpenProfile,
      onOpenDailyQuests,
      onOpenMysteryWheel,
      onLaunchRandom,
      onActivateStealth,
      onOpenCalculator,
      onOpenSettings,
      onClose,
    ]
  );

  const visibleQuickActions = useMemo(
    () =>
      q
        ? allQuickActions.filter((act) => matchesCommandQuery(act.label, act.hint, act.keywords, q))
        : allQuickActions,
    [allQuickActions, q]
  );

  const totalItems = visibleQuickActions.length + matchingGames.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [q]);

  if (!open) return null;

  const handleDismiss = () => {
    soundFx.uiClose();
    onClose();
  };

  const triggerSelected = (idx: number) => {
    if (idx < visibleQuickActions.length) {
      visibleQuickActions[idx].run();
      return;
    }
    const gameIdx = idx - visibleQuickActions.length;
    const game = matchingGames[gameIdx];
    if (game) {
      onLaunchGame(game);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center pt-[9vh] px-4"
      onClick={handleDismiss}
      role="dialog"
      aria-label="Quick Command Launcher"
    >
      <div
        className="w-full max-w-xl rounded-3xl hub-cabinet overflow-hidden hub-pop-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: 'linear-gradient(90deg, var(--hub-red), var(--hub-accent), transparent)',
          }}
        />

        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.08] hub-carbon-strip">
          <Search className="w-4 h-4 text-[var(--hub-accent-bright)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                handleDismiss();
              } else if (e.key === 'ArrowDown' && totalItems > 0) {
                e.preventDefault();
                keyboardNavRef.current = true;
                soundFx.uiHover();
                setSelectedIndex((prev) => (prev + 1) % totalItems);
              } else if (e.key === 'ArrowUp' && totalItems > 0) {
                e.preventDefault();
                keyboardNavRef.current = true;
                soundFx.uiHover();
                setSelectedIndex((prev) => (prev - 1 + totalItems) % totalItems);
              } else if (e.key === 'Enter' && totalItems > 0) {
                e.preventDefault();
                triggerSelected(selectedIndex);
              }
            }}
            placeholder="Search games, quests, or commands..."
            aria-label="Quick launcher search"
            className="flex-1 bg-transparent text-[15px] text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="text-xs font-mono-num text-zinc-400 hover:text-white px-1.5 py-0.5 rounded bg-white/[0.06] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close Quick Launcher"
            className="w-7 h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[410px] overflow-y-auto p-3 space-y-1">
          {totalItems === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-zinc-500">
              No games or commands match "{query}".
            </p>
          ) : (
            <>
              {visibleQuickActions.length > 0 && (
                <>
                  <div className="px-3 py-1.5 text-xs font-semibold text-zinc-500">
                    Quick Actions
                  </div>
                  {visibleQuickActions.map((act, idx) => {
                    const Icon = act.icon;
                    const active = selectedIndex === idx;
                    return (
                      <button
                        key={act.id}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => act.run()}
                        className={`w-full px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-sm transition-all cursor-pointer ${
                          active
                            ? 'bg-white/[0.08] border-[var(--hub-accent-border)] text-white'
                            : 'border-transparent text-zinc-200 hover:bg-white/[0.04]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              active ? 'hub-crimson-cta text-white' : 'bg-white/[0.06] text-[var(--hub-accent-bright)]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="font-semibold truncate">{act.label}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-zinc-500">{act.hint}</span>
                          {active && <CornerDownLeft className="w-3.5 h-3.5 text-zinc-300" />}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}

              {matchingGames.length > 0 && (
                <>
                  <div className="px-3 pt-2.5 pb-1.5 text-xs font-semibold text-zinc-500">
                    Library ({matchingGames.length})
                  </div>
                  {matchingGames.map((game, idx) => {
                    const globalIdx = visibleQuickActions.length + idx;
                    const active = selectedIndex === globalIdx;
                    const best = highScores[game.id];
                    const playSecs = gamePlaySeconds[game.id] ?? 0;
                    return (
                      <button
                        key={game.id}
                        ref={(el) => {
                          itemRefs.current[globalIdx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        onClick={() => {
                          onLaunchGame(game);
                          onClose();
                        }}
                        className={`w-full px-3 py-2 rounded-2xl border flex items-center justify-between gap-3 text-sm transition-all cursor-pointer ${
                          active
                            ? 'bg-white/[0.08] border-[var(--hub-accent-border)] text-white'
                            : 'border-transparent text-zinc-200 hover:bg-white/[0.04]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          {game.coverImage ? (
                            <img
                              src={game.coverImage}
                              alt={game.title}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                            />
                          ) : (
                            <span className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0">
                              <Gamepad2 className="w-4 h-4 text-[var(--hub-accent-bright)]" />
                            </span>
                          )}
                          <span className="min-w-0 text-left">
                            <span className="block truncate font-display font-bold text-white leading-tight">
                              {game.title}
                            </span>
                            <span className="block text-xs text-zinc-400">{game.category}</span>
                          </span>
                        </span>

                        <span className="flex items-center gap-3 shrink-0">
                          {best && best > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                              <Trophy className="w-3 h-3" />
                              {best.toLocaleString()}
                            </span>
                          ) : playSecs > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-zinc-300">
                              <Clock className="w-3 h-3 text-[var(--hub-accent-bright)]" />
                              {formatPlaytimeClear(playSecs)}
                            </span>
                          ) : null}
                          {active && <CornerDownLeft className="w-3.5 h-3.5 text-zinc-300" />}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>

        {/* Subtle Keyboard Navigation Footer */}
        <div className="px-5 py-2.5 border-t border-white/[0.07] bg-black/40 flex items-center justify-between text-[11px] text-zinc-500">
          <div className="flex items-center gap-3 font-mono-num">
            <span>↑↓ Navigate</span>
            <span aria-hidden="true">·</span>
            <span>↵ Launch</span>
          </div>
          <span className="font-mono-num">ESC Close</span>
        </div>
      </div>
    </div>
  );
};
