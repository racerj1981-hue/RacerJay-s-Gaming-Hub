import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, CornerDownLeft, EyeOff, Gamepad2, Search, Settings, Shuffle, Trophy, X } from 'lucide-react';
import { GAMES_CATALOG } from '../data/catalog';
import { GameId, GameMeta } from '../types';
import { soundFx } from '../utils/sound';

interface CommandPaletteProps {
  open: boolean;
  highScores?: Partial<Record<GameId, number>>;
  onClose: () => void;
  onLaunchGame: (game: GameMeta) => void;
  onLaunchRandom: () => void;
  onOpenCalculator: () => void;
  onOpenSettings?: () => void;
  onActivateStealth: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  highScores = {},
  onClose,
  onLaunchGame,
  onLaunchRandom,
  onOpenCalculator,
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

  const quickActions = useMemo(
    () => [
      {
        id: 'random',
        label: 'Launch Random Game',
        hint: 'Instant shuffle',
        icon: Shuffle,
        run: () => {
          onLaunchRandom();
          onClose();
        },
      },
      {
        id: 'stealth',
        label: 'Activate Stealth Calculator Disguise',
        hint: 'Instant switch',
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
              label: 'Open Hub Settings & Preferences',
              hint: 'Customize',
              icon: Settings,
              run: () => {
                onOpenSettings();
                onClose();
              },
            },
          ]
        : []),
    ],
    [onLaunchRandom, onActivateStealth, onOpenCalculator, onOpenSettings, onClose]
  );

  const showQuickActions = !q;
  const totalItems = (showQuickActions ? quickActions.length : 0) + matchingGames.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [q]);

  if (!open) return null;

  const handleDismiss = () => {
    soundFx.uiClose();
    onClose();
  };

  const triggerSelected = (idx: number) => {
    if (showQuickActions && idx < quickActions.length) {
      quickActions[idx].run();
      return;
    }
    const gameIdx = showQuickActions ? idx - quickActions.length : idx;
    const game = matchingGames[gameIdx];
    if (game) {
      onLaunchGame(game);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center pt-[10vh] px-4"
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
            placeholder="Search games or run a hub command..."
            aria-label="Quick launcher search"
            className="flex-1 bg-transparent text-[15px] text-white placeholder:text-zinc-500 focus:outline-none"
          />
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
        <div className="max-h-[380px] overflow-y-auto p-3 space-y-1">
          {showQuickActions && (
            <>
              <div className="px-3 py-1.5 text-xs font-semibold text-zinc-500">
                Quick Actions
              </div>
              {quickActions.map((act, idx) => {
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
                    <span className="text-xs text-zinc-500 shrink-0">{act.hint}</span>
                  </button>
                );
              })}
            </>
          )}

          <div className="px-3 pt-2.5 pb-1.5 text-xs font-semibold text-zinc-500">
            Library ({matchingGames.length})
          </div>
          {matchingGames.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-zinc-500">
              No games match "{query}".
            </p>
          ) : (
            matchingGames.map((game, idx) => {
              const globalIdx = (showQuickActions ? quickActions.length : 0) + idx;
              const active = selectedIndex === globalIdx;
              const best = highScores[game.id];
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
                      <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-[var(--hub-accent-bright)]">
                        <Trophy className="w-3 h-3" />
                        {best.toLocaleString()}
                      </span>
                    ) : null}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-zinc-300" />}
                  </span>
                </button>
              );
            })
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
