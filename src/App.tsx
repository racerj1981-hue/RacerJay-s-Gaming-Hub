import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calculator,
  ChevronDown,
  Command,
  EyeOff,
  Gamepad2,
  HardDrive,
  Menu,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS, GAMES_CATALOG } from './data/catalog';
import { GameCategory, GameId, GameMeta, HubSaveData, HubTheme, NavSection, ToolId } from './types';
import {
  applyTabCloak,
  awardLiveXp,
  computeLevelFromXp,
  createDefaultSave,
  evaluateNewAchievements,
  filterGames,
  getAchievementXpReward,
  loadHubSave,
  persistHubSave,
  recordGameSession,
  validateSaveData,
} from './utils/storage';
import { computeReactionSkillXp, evaluateNewBounties } from './utils/progression';
import {
  detectRankUpEvent,
  getNextRankTier,
  getRankTier,
  LevelUpEvent,
} from './utils/rankCelebration';
import { soundFx } from './utils/sound';
import { BrandEmblem, BrandWordmark } from './components/BrandEmblem';
import { ConsoleSpotlight } from './components/ConsoleSpotlight';
import { GamePosterCard } from './components/GamePosterCard';
import { GameTheater } from './components/GameTheater';
import { GenreTabs } from './components/GenreTabs';
import { MysterySpinCard } from './components/MysterySpinCard';
import { RacerCommandStrip } from './components/RacerCommandStrip';
import { StudyCalculator } from './components/StudyCalculator';
import { ToolsSuite } from './components/ToolsSuite';
import { StealthCenter } from './components/StealthCenter';
import { CommandPalette } from './components/CommandPalette';
import { LevelUpModal } from './components/LevelUpModal';
import { ProfileView, SettingsView } from './components/ProfileAndSettings';
import { GameSortMode, sortGames } from './utils/hubCatalog';
import consoleBackdropUrl from './assets/images/console_arcade_backdrop_1797474630443.jpg';

const CATEGORIES: GameCategory[] = ['All', 'Racing', 'Arcade', 'Action', 'Strategy', 'Puzzle'];

export default function App() {
  const [save, setSave] = useState<HubSaveData>(() => loadHubSave());
  const [activeNav, setActiveNav] = useState<NavSection>('games');
  const [selectedTool, setSelectedTool] = useState<ToolId>('calculator');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<GameCategory>('All');
  const [sortMode, setSortMode] = useState<GameSortMode>('featured');
  const [spotlightGameId, setSpotlightGameId] = useState<GameId>('shiesty');
  const [activeGame, setActiveGame] = useState<GameMeta | null>(null);
  const [autoStartGame, setAutoStartGame] = useState(false);
  const [stealthActive, setStealthActive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const stealthActiveRef = useRef(stealthActive);
  stealthActiveRef.current = stealthActive;
  const lastCelebratedLevelRef = useRef(computeLevelFromXp(save.xp).level);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const triggerRankUpIfReached = useCallback((prevXp: number, nextXp: number, source: string) => {
    if (stealthActiveRef.current) return;
    const event = detectRankUpEvent(prevXp, nextXp, source);
    if (!event) return;
    if (event.newLevel <= lastCelebratedLevelRef.current) return;
    lastCelebratedLevelRef.current = event.newLevel;

    soundFx.levelUp(event.promotedRankTier);
    setLevelUpEvent((existing) => {
      if (!existing) return event;
      const mergedPrevLevel = Math.min(existing.prevLevel, event.prevLevel);
      const mergedPrevTier = getRankTier(mergedPrevLevel);
      return {
        ...event,
        prevLevel: mergedPrevLevel,
        levelsGained: event.newLevel - mergedPrevLevel,
        prevRankTitle: mergedPrevTier.title,
        promotedRankTier: event.newRankTitle !== mergedPrevTier.title,
      };
    });
  }, []);

  const handlePreviewRankCelebration = useCallback(() => {
    const info = computeLevelFromXp(save.xp);
    const tier = getRankTier(info.level);
    const prevLevel = Math.max(1, info.level - 1);
    const prevTier = getRankTier(prevLevel);
    const previewEvent: LevelUpEvent = {
      prevLevel,
      newLevel: info.level,
      levelsGained: Math.max(1, info.level - prevLevel),
      prevRankTitle: prevTier.title,
      newRankTitle: tier.title,
      promotedRankTier: info.level > 1 && tier.minLevel === info.level,
      rankTier: tier,
      nextTier: getNextRankTier(info.level),
      totalXp: save.xp,
      currentLevelXp: info.currentLevelXp,
      nextLevelXp: info.nextLevelXp,
      progressPercent: info.progressPercent,
      source: 'Racer Profile Rank Showcase',
      timestamp: Date.now(),
    };
    soundFx.levelUp(previewEvent.promotedRankTier);
    setLevelUpEvent(previewEvent);
  }, [save.xp]);

  useEffect(() => {
    if (stealthActive && levelUpEvent) {
      setLevelUpEvent(null);
    }
  }, [stealthActive, levelUpEvent]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist save changes & sync audio + theme + tab cloak
  useEffect(() => {
    persistHubSave(save);
    soundFx.enabled = save.soundEnabled;
    document.documentElement.dataset.hubTheme = save.theme;
    applyTabCloak(save.cloakPresetId, stealthActive);
  }, [save, stealthActive]);

  // Support ?autostart=1 to jump directly into Nitro Drift GT playing state
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setActiveGame(GAMES_CATALOG[0]);
      setAutoStartGame(true);
    }
  }, []);

  // Global hotkeys: Ctrl/Cmd+K Command Palette, Escape modals, & Panic Key Stealth toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (paletteOpen) {
          e.preventDefault();
          setPaletteOpen(false);
          return;
        }
        if (mobileMenuOpen) {
          e.preventDefault();
          setMobileMenuOpen(false);
          return;
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (stealthActiveRef.current) return;
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTyping && e.key !== 'F2') return;

      if (e.key === save.panicKey) {
        e.preventDefault();
        setPaletteOpen(false);
        setStealthActive((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [save.panicKey, paletteOpen, mobileMenuOpen]);

  const levelInfo = useMemo(() => computeLevelFromXp(save.xp), [save.xp]);
  const dailyPickGame = useMemo(
    () => GAMES_CATALOG.find((g) => g.dailyPick) ?? GAMES_CATALOG[2],
    []
  );

  const filteredGames = useMemo(
    () =>
      sortGames(
        filterGames(
          GAMES_CATALOG,
          searchQuery,
          category,
          activeNav === 'favorites',
          save.favorites
        ),
        sortMode,
        save
      ),
    [searchQuery, category, activeNav, save.favorites, sortMode, save.recentPlays, save.highScores]
  );

  const launchGame = useCallback((game: GameMeta, autostart = false) => {
    soundFx.click();
    setAutoStartGame(autostart);
    setActiveGame(game);
    setMobileMenuOpen(false);
  }, []);

  const launchRandomGame = useCallback(() => {
    const pick = GAMES_CATALOG[Math.floor(Math.random() * GAMES_CATALOG.length)];
    launchGame(pick, false);
  }, [launchGame]);

  const toggleFavorite = useCallback((gameId: GameId) => {
    soundFx.click();
    setSave((prev) => {
      const exists = prev.favorites.includes(gameId);
      const nextFavs = exists
        ? prev.favorites.filter((id) => id !== gameId)
        : [...prev.favorites, gameId];
      return { ...prev, favorites: nextFavs };
    });
  }, []);

  const handleEarnLiveXp = useCallback(
    (amount: number, reason: string) => {
      setSave((prev) => {
        const { updated, leveledUp, newLevel } = awardLiveXp(prev, amount);
        if (leveledUp) {
          triggerRankUpIfReached(prev.xp, updated.xp, reason);
          showToast(`Level Up! Reached Level ${newLevel} (${reason})`);
        }
        return updated;
      });
    },
    [showToast, triggerRankUpIfReached]
  );

  const handleCheckLiveBounties = useCallback(
    (gameId: GameId, liveScore: number) => {
      if (liveScore <= 0) return;
      setSave((prev) => {
        const completed = evaluateNewBounties(prev, { gameId, score: liveScore });
        if (completed.length === 0) return prev;

        const bountyXp = completed.reduce((sum, b) => sum + b.xpReward, 0);
        const nextXp = prev.xp + bountyXp;
        const prevBest = prev.highScores[gameId] ?? 0;
        const nextBest = Math.max(prevBest, Math.round(liveScore));
        const rankUp = detectRankUpEvent(prev.xp, nextXp, completed[0].title);

        if (rankUp) {
          triggerRankUpIfReached(
            prev.xp,
            nextXp,
            completed.length === 1 ? `Bounty: ${completed[0].title}` : `${completed.length} Skill Bounties`
          );
        } else {
          soundFx.achievement();
        }
        if (completed.length === 1) {
          showToast(`Bounty Complete: ${completed[0].title} (+${bountyXp} XP)`);
        } else {
          showToast(`${completed.length} Skill Bounties Complete (+${bountyXp} XP)`);
        }

        return {
          ...prev,
          xp: nextXp,
          highScores: {
            ...prev.highScores,
            [gameId]: nextBest,
          },
          completedBounties: [...prev.completedBounties, ...completed.map((b) => b.id)],
        };
      });
    },
    [showToast, triggerRankUpIfReached]
  );

  const handleSessionComplete = useCallback(
    (gameId: GameId, finalScore: number, xpEarned: number) => {
      setSave((prev) => {
        const { updated, newlyUnlocked, newlyCompletedBounties } = recordGameSession(
          prev,
          gameId,
          finalScore,
          xpEarned
        );
        const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Arcade Run';
        const rankUp = detectRankUpEvent(prev.xp, updated.xp, gameTitle);
        if (rankUp) {
          triggerRankUpIfReached(prev.xp, updated.xp, `${gameTitle} Session`);
        }

        if (newlyCompletedBounties.length > 0 && newlyUnlocked.length > 0) {
          if (!rankUp) soundFx.achievement();
          showToast(
            `Unlocked ${newlyUnlocked.length} achievement${newlyUnlocked.length > 1 ? 's' : ''} & ${newlyCompletedBounties.length} bount${newlyCompletedBounties.length > 1 ? 'ies' : 'y'}!`
          );
        } else if (newlyCompletedBounties.length > 0) {
          if (!rankUp) soundFx.achievement();
          showToast(
            `Completed ${newlyCompletedBounties.length} Skill Bount${newlyCompletedBounties.length > 1 ? 'ies' : 'y'}!`
          );
        } else if (newlyUnlocked.length > 0) {
          if (!rankUp) soundFx.achievement();
          showToast(`Unlocked ${newlyUnlocked.length} new achievement${newlyUnlocked.length > 1 ? 's' : ''}!`);
        } else if (xpEarned > 0) {
          showToast(`+${xpEarned} XP saved to ${prev.username}`);
        }
        return updated;
      });
    },
    [showToast, triggerRankUpIfReached]
  );

  const handleThemeChange = (theme: HubTheme) => {
    soundFx.nav();
    setSave((prev) => ({ ...prev, theme }));
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `racerjay-hub-save-${save.username.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Save file exported');
  };

  const handleImportSaveFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const valid = validateSaveData(parsed);
        if (!valid) {
          setImportFeedback('Invalid save file format.');
          return;
        }
        lastCelebratedLevelRef.current = computeLevelFromXp(valid.xp).level;
        setSave(valid);
        setImportFeedback(`Restored save for ${valid.username} (XP: ${valid.xp}).`);
        showToast('Save imported successfully');
      } catch {
        setImportFeedback('Could not read JSON save file.');
      }
    };
    reader.readAsText(file);
  };

  const handleRecordReaction = (ms: number) => {
    setSave((prev) => {
      const best = prev.bestReactionMs === null ? ms : Math.min(prev.bestReactionMs, ms);
      const { xpGained, isNewBest } = computeReactionSkillXp(ms, prev.bestReactionMs);
      const candidate: HubSaveData = {
        ...prev,
        bestReactionMs: best,
        xp: prev.xp + xpGained,
      };

      const newlyUnlocked = evaluateNewAchievements(candidate);
      const achXp = newlyUnlocked.reduce((sum, id) => sum + getAchievementXpReward(id), 0);
      const newBounties = evaluateNewBounties(candidate);
      const bountyXp = newBounties.reduce((sum, b) => sum + b.xpReward, 0);
      const totalXp = xpGained + achXp + bountyXp;
      const nextXp = candidate.xp + achXp + bountyXp;
      const rankUp = detectRankUpEvent(prev.xp, nextXp, 'F1 Reflex Tester');
      if (rankUp) {
        triggerRankUpIfReached(prev.xp, nextXp, `F1 Reflex (${ms}ms)`);
      }

      if (newBounties.length > 0 || newlyUnlocked.length > 0) {
        if (!rankUp) soundFx.achievement();
        showToast(`F1 Reflex ${ms}ms · +${totalXp} XP unlocked!`);
      } else if (xpGained > 0) {
        if (!rankUp) soundFx.xpTick();
        showToast(
          isNewBest
            ? `New Best Reflex (${ms}ms) · +${xpGained} XP`
            : `Fast Reflex (${ms}ms) · +${xpGained} XP`
        );
      } else {
        showToast(`${ms}ms — beat 350ms to earn Reflex XP`);
      }

      return {
        ...candidate,
        xp: nextXp,
        unlockedAchievements: [...candidate.unlockedAchievements, ...newlyUnlocked],
        completedBounties: [...candidate.completedBounties, ...newBounties.map((b) => b.id)],
      };
    });
  };

  const openTool = useCallback((tool: ToolId) => {
    soundFx.click();
    setSelectedTool(tool);
    setActiveNav('tools');
  }, []);

  const navItems: Array<{
    id: NavSection;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'games', label: 'Games', shortLabel: 'Games', icon: Gamepad2 },
    { id: 'favorites', label: 'Favorites', shortLabel: 'Favs', icon: Star },
    { id: 'tools', label: 'Tools', shortLabel: 'Tools', icon: Wrench },
    { id: 'stealth', label: 'Stealth Cloak', shortLabel: 'Stealth', icon: Shield },
  ];

  // Sleek Gliding Genre Filter Tabs
  const renderGenreTabs = () => (
    <GenreTabs
      categories={CATEGORIES}
      activeCategory={category}
      onSelect={setCategory}
    />
  );

  // Secondary Views (Favorites, Tools, Stealth, Profile, Settings)
  const renderSecondaryViews = () => (
    <>
      {activeNav === 'favorites' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-baseline gap-3">
                <h1 className="font-display text-3xl sm:text-4xl text-white tracking-[-0.03em]">
                  Favorites
                </h1>
                <span className="text-xs font-mono-num font-semibold text-zinc-400">
                  {filteredGames.length} pinned
                </span>
              </div>
              <p className="text-sm text-zinc-400">
                Your starred games ready for instant one-click launch.
              </p>
            </div>
            {renderGenreTabs()}
          </div>

          {filteredGames.length === 0 ? (
            <div className="rounded-3xl hub-card-glass p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#ff2229]/20 to-[#ff6a00]/20 border border-[#ff6a00]/35 flex items-center justify-center mx-auto">
                <Star className="w-7 h-7 text-[#ff8a2b]" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl text-white">No favorite games yet</p>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Hover over any game cover and click the star icon in the top-right corner to pin it here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('All');
                  setActiveNav('games');
                }}
                className="px-6 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
              >
                Browse All Games
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredGames.map((game) => (
                <GamePosterCard
                  key={game.id}
                  game={game}
                  isFavorite={save.favorites.includes(game.id)}
                  bestScore={save.highScores[game.id]}
                  onPlay={launchGame}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === 'stealth' && (
        <StealthCenter
          activePresetId={save.cloakPresetId}
          panicKey={save.panicKey}
          onSelectPreset={(presetId) => {
            soundFx.click();
            setSave((prev) => ({ ...prev, cloakPresetId: presetId }));
            showToast('Tab cloak updated');
          }}
          onChangePanicKey={(key) => {
            setSave((prev) => ({ ...prev, panicKey: key }));
            showToast(`Panic key set to ${key}`);
          }}
          onActivateStealth={() => setStealthActive(true)}
        />
      )}

      {activeNav === 'tools' && (
        <ToolsSuite
          initialTool={selectedTool}
          notesText={save.notesText}
          bestReactionMs={save.bestReactionMs}
          onNotesChange={(text) => setSave((prev) => ({ ...prev, notesText: text }))}
          onRecordReaction={handleRecordReaction}
          onOpenStealth={() => setActiveNav('stealth')}
          onActivateStealth={() => setStealthActive(true)}
          onLaunchRandom={launchRandomGame}
        />
      )}

      {activeNav === 'profile' && (
        <ProfileView
          save={save}
          onUpdateUsername={(name) => {
            setSave((prev) => ({ ...prev, username: name }));
            showToast(`Handle updated to ${name}`);
          }}
          onPlayGame={launchGame}
          onOpenReflexTool={() => openTool('reaction')}
          onPreviewRankCelebration={handlePreviewRankCelebration}
        />
      )}

      {activeNav === 'settings' && (
        <SettingsView
          save={save}
          onChangeTheme={handleThemeChange}
          onToggleSound={() => setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          onExportSave={handleExportSave}
          onImportSaveFile={handleImportSaveFile}
          onResetAll={() => {
            const fresh = createDefaultSave();
            lastCelebratedLevelRef.current = computeLevelFromXp(fresh.xp).level;
            setLevelUpEvent(null);
            setSave(fresh);
            showToast('All hub data reset');
          }}
          importFeedback={importFeedback}
        />
      )}
    </>
  );

  // Shared Modals & Overlays
  const renderOverlays = () => (
    <>
      <input
        ref={importInputRef}
        type="file"
        accept="application/json"
        aria-hidden="true"
        tabIndex={-1}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportSaveFile(f);
          e.target.value = '';
        }}
      />

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/80 backdrop-blur-sm flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 bg-[#09090c] border-r border-white/10 p-4 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandEmblem size={40} className="rounded-xl" />
                <BrandWordmark compact />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1.5">
              {[
                ...navItems,
                { id: 'profile' as NavSection, label: 'Profile', icon: User },
                { id: 'settings' as NavSection, label: 'Settings', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold cursor-pointer ${
                      active
                        ? 'hub-crimson-cta text-white'
                        : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setStealthActive(true);
              }}
              className="mt-auto w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-[#ff1e2d]/25 border border-white/10 text-[#ff8c1a] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <EyeOff className="w-4 h-4" />
              Stealth Mode
            </button>
          </div>
        </div>
      )}

      {activeGame && (
        <GameTheater
          game={activeGame}
          allGames={GAMES_CATALOG}
          highScores={save.highScores}
          playerXp={save.xp}
          bestScore={save.highScores[activeGame.id] ?? 0}
          isFavorite={save.favorites.includes(activeGame.id)}
          soundEnabled={save.soundEnabled}
          stealthActive={stealthActive}
          pausedByModal={Boolean(levelUpEvent)}
          autostart={autoStartGame}
          onSwitchGame={(nextGame) => launchGame(nextGame, false)}
          onToggleFavorite={() => toggleFavorite(activeGame.id)}
          onToggleSound={() => setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          onActivateStealth={() => setStealthActive(true)}
          onEarnLiveXp={handleEarnLiveXp}
          onCheckLiveBounties={handleCheckLiveBounties}
          onSessionComplete={handleSessionComplete}
          onClose={() => {
            setActiveGame(null);
            setAutoStartGame(false);
          }}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        highScores={save.highScores}
        onClose={() => setPaletteOpen(false)}
        onLaunchGame={(game) => launchGame(game)}
        onLaunchRandom={launchRandomGame}
        onOpenCalculator={() => openTool('calculator')}
        onActivateStealth={() => setStealthActive(true)}
      />

      {stealthActive && (
        <StudyCalculator
          disguiseMode
          panicKey={save.panicKey}
          onExitDisguise={() => setStealthActive(false)}
        />
      )}

      {levelUpEvent && !stealthActive && (
        <LevelUpModal
          event={levelUpEvent}
          username={save.username}
          soundEnabled={save.soundEnabled}
          onToggleSound={() => setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
          onClose={() => setLevelUpEvent(null)}
          onOpenProfile={() => {
            setLevelUpEvent(null);
            setActiveGame(null);
            setActiveNav('profile');
          }}
        />
      )}

      {toast && !stealthActive && !levelUpEvent && (
        <div
          role="status"
          aria-live="polite"
          className="hub-toast-enter fixed bottom-6 left-1/2 z-50 inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-2xl hub-cabinet border-[#ff6a00]/55 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.95)]"
        >
          <span className="w-6 h-6 rounded-lg hub-crimson-cta flex items-center justify-center shrink-0">
            {toast.toLowerCase().includes('achievement') || toast.toLowerCase().includes('bounty') ? (
              <Trophy className="w-3.5 h-3.5 text-white" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-white" />
            )}
          </span>
          <span className="text-xs font-bold text-white whitespace-nowrap">{toast}</span>
        </div>
      )}
    </>
  );

  // =========================================================================
  // ALT MODE ('midnight'): COMMAND DECK — PITCH-BLACK 3-COLUMN CONSOLE DECK
  // =========================================================================
  if (save.theme === 'midnight') {
    const deckNavItems: Array<{
      id: NavSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: 'games', label: 'Games', icon: Gamepad2 },
      { id: 'favorites', label: 'Favorites', icon: Star },
      { id: 'tools', label: 'Tools', icon: Wrench },
      { id: 'stealth', label: 'Stealth', icon: Shield },
      { id: 'profile', label: 'Profile', icon: User },
    ];
    const deckActiveIndex = deckNavItems.findIndex((item) => item.id === activeNav);

    return (
      <div className="min-h-screen hub-arena-bg text-white flex relative">
        <aside className="hidden lg:flex w-[216px] shrink-0 flex-col border-r border-white/[0.08] bg-[#07060a]/95 px-3.5 py-4 sticky top-0 h-screen">
          <button
            type="button"
            onClick={() => {
              soundFx.nav();
              setActiveNav('games');
            }}
            className="flex items-center gap-3 pb-5 pl-0.5 cursor-pointer group text-left"
          >
            <BrandEmblem size={42} className="rounded-xl group-hover:scale-[1.03] transition-transform" />
            <BrandWordmark compact />
          </button>

          <nav className="relative flex-1 space-y-1.5" aria-label="Main navigation">
            <div
              aria-hidden="true"
              className="hub-dock-glider pointer-events-none absolute top-0 inset-x-0 h-[42px] rounded-xl hub-crimson-cta"
              style={{
                opacity: deckActiveIndex >= 0 ? 1 : 0,
                transform: `translateY(${Math.max(0, deckActiveIndex) * 48}px)`,
              }}
            />

            {deckNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundFx.nav();
                    setActiveNav(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 w-full h-[42px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-bold transition-all active:scale-[0.97] cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#ff7a1a]'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => openTool('calculator')}
              className="w-full h-[42px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-bold text-zinc-400 hover:text-white hover:bg-white/[0.05] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-[#ff7a1a] shrink-0" />
              <span>Calculator</span>
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="w-full py-2.5 px-3.5 rounded-xl hub-card-glass hover:border-[#ff6a00]/60 text-xs font-bold text-zinc-200 hover:text-white flex items-center justify-between transition-all cursor-pointer"
          >
            <span>Quick Launch</span>
            <span className="px-1.5 py-0.5 rounded hub-keycap font-mono-num text-[10px] text-[#ff8524]">⌘K</span>
          </button>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="border-b border-white/[0.07] bg-[#0a0a0e]/95 px-5 py-3 flex flex-wrap items-center gap-3 sticky top-0 z-20">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg bg-white/[0.06] text-zinc-200 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-[160px] max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeNav !== 'games' && activeNav !== 'favorites') {
                    setActiveNav('games');
                  }
                }}
                placeholder="Search games..."
                aria-label="Search games"
                className="w-full h-9 rounded-lg bg-[#07070a] border border-white/[0.08] focus:border-white/25 focus:ring-2 focus:ring-[#ff5714]/20 focus:outline-none pl-10 pr-10 text-sm text-white placeholder:text-zinc-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className="inline-flex items-center h-9 p-1 rounded-lg bg-[#07070a] border border-white/[0.08] ml-auto shrink-0"
              role="group"
              aria-label="Hub visual layout"
            >
              <button
                type="button"
                onClick={() => handleThemeChange('amber')}
                className="px-3 h-full rounded-md text-xs font-semibold text-zinc-400 hover:text-white transition-colors active:scale-[0.96] cursor-pointer whitespace-nowrap"
              >
                Console
              </button>
              <button
                type="button"
                onClick={() => handleThemeChange('midnight')}
                className="px-3 h-full rounded-md text-xs font-semibold hub-segment-active cursor-pointer whitespace-nowrap"
              >
                Deck
              </button>
            </div>
          </header>

          <main className="flex-1 px-5 py-6 space-y-6 max-w-[1260px] w-full">
            <div key={activeNav} className="hub-view-enter">
              {activeNav === 'games' ? (
                <section className="space-y-5 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <h1 className="font-display text-2xl sm:text-3xl text-white">
                        {searchQuery
                          ? `Results (${filteredGames.length})`
                          : category !== 'All'
                          ? `${category} Games`
                          : 'All Games'}
                      </h1>
                      <span className="text-xs font-mono-num font-semibold text-zinc-400">
                        {filteredGames.length} playable
                      </span>
                    </div>
                    {renderGenreTabs()}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                    {(searchQuery || category !== 'All' ? filteredGames : GAMES_CATALOG).map((game) => (
                      <GamePosterCard
                        key={game.id}
                        game={game}
                        isFavorite={save.favorites.includes(game.id)}
                        bestScore={save.highScores[game.id]}
                        onPlay={launchGame}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>
                </section>
              ) : (
                renderSecondaryViews()
              )}
            </div>
          </main>
        </div>

        <aside className="hidden xl:flex w-[250px] shrink-0 flex-col justify-between border-l border-white/[0.08] bg-[#07060a]/95 p-4 sticky top-0 h-screen">
          <div className="space-y-3.5">
            <button
              type="button"
              onClick={() => setStealthActive(true)}
              className="w-full py-3 px-4 rounded-xl hub-card-glass border-[#ff6a00]/45 text-[#ff8c1a] hover:bg-[#ff1e2d]/20 hover:border-[#ff6a00] hover:text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <EyeOff className="w-4 h-4" />
              Stealth Mode
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('profile')}
              className="w-full rounded-xl hub-card-glass p-3.5 text-left space-y-2.5 hover:border-[#ff6a00]/65 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm text-white truncate">{save.username}</span>
                <span className="font-mono-num text-xs font-bold text-[#ff8524]">LVL {levelInfo.level}</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/80 overflow-hidden ring-1 ring-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#ff1e2d] to-[#ff6a00]"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </div>
              <div className="text-[11px] font-mono-num text-zinc-400">
                {save.unlockedAchievements.length}/{ACHIEVEMENTS.length} trophies
              </div>
            </button>

            <div className="rounded-xl hub-card-glass border-[#ff6a00]/45 p-3 space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#ff8524] flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Today’s Pick
                </span>
                <span className="font-mono-num">+20 XP</span>
              </div>
              <div className="flex items-center gap-2.5">
                {dailyPickGame.coverImage && (
                  <img
                    src={dailyPickGame.coverImage}
                    alt={dailyPickGame.title}
                    className="w-11 h-11 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="font-display text-sm text-white truncate">{dailyPickGame.title}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{dailyPickGame.category}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => launchGame(dailyPickGame)}
                className="w-full py-2 rounded-lg hub-crimson-cta text-xs font-bold cursor-pointer"
              >
                Play Now
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className="w-full py-2.5 px-4 rounded-xl hub-card-glass text-zinc-200 hover:border-[#ff6a00]/70 hover:text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#ff6a00]" />
              Settings
            </button>

            <div className="rounded-xl hub-card-glass p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#ff8524]">
                <HardDrive className="w-3.5 h-3.5" />
                <span>Local Save</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="py-1.5 rounded-lg bg-black/70 border border-white/10 hover:border-[#ff6a00]/70 text-[11px] font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                >
                  Import
                </button>
                <button
                  type="button"
                  onClick={handleExportSave}
                  className="py-1.5 rounded-lg bg-black/70 border border-white/10 hover:border-[#ff6a00]/70 text-[11px] font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                >
                  Export
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.07]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open Quick Launcher (Ctrl+K)"
                className="w-9 h-9 rounded-lg hub-card-glass hover:border-[#ff6a00]/65 text-zinc-300 hover:text-[#ff8524] flex items-center justify-center transition-all cursor-pointer"
              >
                <Command className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.nav();
                  setActiveNav('profile');
                }}
                aria-label="Open Achievements and Trophies"
                className="w-9 h-9 rounded-lg hub-card-glass hover:border-[#ff6a00]/65 text-zinc-300 hover:text-[#ff8524] flex items-center justify-center transition-all cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
                aria-label={save.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                className="w-9 h-9 rounded-lg hub-card-glass hover:border-[#ff6a00]/65 text-zinc-300 hover:text-[#ff8524] flex items-center justify-center transition-all cursor-pointer"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setStealthActive(true)}
              className="px-3 py-2 rounded-lg hub-card-glass border-[#ff6a00]/45 hover:border-[#ff6a00] text-[#ff8524] hover:text-white text-xs font-mono-num font-bold transition-all cursor-pointer"
            >
              PANIC [{save.panicKey}]
            </button>
          </div>
        </aside>

        {renderOverlays()}
      </div>
    );
  }

  // =========================================================================
  // DEFAULT MODE ('amber'): FULL-BLEED PS5-STYLE CONSOLE HOME
  // =========================================================================
  const topNavLinks: Array<{ id: NavSection; label: string }> = [
    { id: 'games', label: 'Games' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'profile', label: 'Profile' },
    { id: 'tools', label: 'Tools' },
    { id: 'stealth', label: 'Stealth' },
  ];

  const spotlightGame =
    GAMES_CATALOG.find((g) => g.id === spotlightGameId) ?? GAMES_CATALOG[0];

  return (
    <div className="min-h-screen hub-arena-bg text-white relative overflow-x-clip flex flex-col">
      {/* Full-Bleed Atmospheric Studio Backdrop + Soft Reactive Game Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[560px] z-0 overflow-hidden select-none"
      >
        <img
          src={consoleBackdropUrl}
          alt=""
          draggable={false}
          className="w-full h-full object-cover object-center opacity-70 scale-105"
        />
        {activeNav === 'games' && spotlightGame.coverImage && (
          <img
            key={spotlightGame.id}
            src={spotlightGame.coverImage}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.18] blur-3xl scale-110 transition-opacity duration-500"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#050508]/55 via-[#050508]/68 to-[#050508]" />
      </div>

      {/* Floating 3-Zone Glassmorphic Console Top Bar */}
      <header className="sticky top-0 z-30 hub-console-topbar">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-8 h-[64px] sm:h-[72px] flex lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Clean Modern Brand Lockup */}
          <div className="flex items-center gap-3 shrink-0 justify-self-start">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-lg bg-white/[0.06] text-zinc-200 hover:text-white cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setActiveNav('games');
                setCategory('All');
                setSearchQuery('');
              }}
              aria-label="RacerJay's Gaming Hub Home"
              className="flex items-center py-1 pr-2 rounded-xl cursor-pointer shrink-0 whitespace-nowrap group text-left"
            >
              <BrandWordmark />
            </button>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation Links */}
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center justify-center gap-7 h-full justify-self-center"
          >
            {topNavLinks.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundFx.nav();
                    setActiveNav(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full inline-flex items-center text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-[#ff2229] to-[#ff7a18]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact Utility Cluster (Level, Search Trigger on Mobile, Stealth, Settings) */}
          <div className="flex items-center gap-2 shrink-0 justify-self-end">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search games"
              title="Quick Launcher (Ctrl+K)"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setActiveNav('profile');
              }}
              aria-label={`Open Profile (${save.username}, Level ${levelInfo.level})`}
              className="hidden sm:flex items-center gap-2.5 h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] transition-all cursor-pointer shrink-0"
            >
              <span className="font-mono-num text-[11px] font-bold text-white whitespace-nowrap">
                LVL {levelInfo.level}
              </span>
              <span className="w-11 h-1.5 rounded-full bg-white/[0.1] overflow-hidden">
                <span
                  className="block h-full bg-gradient-to-r from-[#ff2229] to-[#ff7a18] transition-all duration-300"
                  style={{ width: `${levelInfo.progressPercent > 0 ? Math.max(8, levelInfo.progressPercent) : 0}%` }}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStealthActive(true)}
              title={`Instant Stealth (${save.panicKey})`}
              aria-label="Activate Stealth Mode"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-zinc-300 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <EyeOff className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.nav();
                setActiveNav('settings');
              }}
              aria-label="Settings"
              title="Settings"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                activeNav === 'settings'
                  ? 'border-[#ff6a00]/65 bg-[#ff5714]/15 text-[#ff8a2b]'
                  : 'border-white/[0.09] bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Console Stage */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 pt-6 pb-16 relative z-10">
        <div key={activeNav} className="hub-view-enter">
          {activeNav === 'games' ? (
            <div className="space-y-8">
              {/* Dynamic Seamless Edge-to-Edge Cinematic Spotlight */}
              {!searchQuery && category === 'All' && (
                <ConsoleSpotlight
                  game={spotlightGame}
                  featuredGames={GAMES_CATALOG.slice(0, 5)}
                  bestScore={save.highScores[spotlightGame.id]}
                  isFavorite={save.favorites.includes(spotlightGame.id)}
                  onPlay={launchGame}
                  onToggleFavorite={toggleFavorite}
                  onLaunchRandom={launchRandomGame}
                  onSelectSpotlight={setSpotlightGameId}
                />
              )}

              {/* Live Racer Command Bar: Rank Progress, Next Skill Bounty & Daily Pick */}
              {!searchQuery && category === 'All' && (
                <RacerCommandStrip
                  save={save}
                  dailyPickGame={dailyPickGame}
                  onPlayGame={launchGame}
                  onOpenProfile={() => setActiveNav('profile')}
                  onOpenReflexTool={() => openTool('reaction')}
                />
              )}

              {/* Quick Resume Strip (Only Shown Once Player Has Recent Plays) */}
              {!searchQuery && category === 'All' && save.recentPlays.length > 0 && (
                <section aria-label="Continue playing" className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display italic uppercase text-xl sm:text-2xl font-black tracking-[0.02em] text-white">
                      Continue Playing
                    </h2>
                    <span className="text-xs font-mono-num text-zinc-500">
                      Jump right back in
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {save.recentPlays.slice(0, 4).map((entry) => {
                      const recentGame = GAMES_CATALOG.find((g) => g.id === entry.gameId);
                      if (!recentGame) return null;
                      return (
                        <button
                          key={entry.gameId}
                          type="button"
                          onClick={() => launchGame(recentGame)}
                          onMouseEnter={() => setSpotlightGameId(recentGame.id)}
                          className="group flex items-center gap-3 p-2.5 rounded-2xl hub-card-glass hover:border-[#ff6a00]/65 text-left transition-all cursor-pointer"
                        >
                          {recentGame.coverImage ? (
                            <img
                              src={recentGame.coverImage}
                              alt={recentGame.title}
                              referrerPolicy="no-referrer"
                              className="w-14 h-14 rounded-xl object-cover ring-1 ring-white/15 shrink-0 group-hover:scale-[1.04] transition-transform"
                            />
                          ) : (
                            <BrandEmblem size={56} className="rounded-xl shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-display uppercase text-lg font-black tracking-[0.01em] text-white group-hover:text-[#ff9c47] transition-colors truncate leading-tight">
                              {recentGame.title}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-zinc-400 mt-0.5 truncate">
                              <span>{entry.playCount} {entry.playCount === 1 ? 'run' : 'runs'}</span>
                              {entry.bestScore > 0 && (
                                <>
                                  <span aria-hidden="true" className="text-zinc-600">·</span>
                                  <span className="text-[#ff8a2b] font-bold">
                                    Best {entry.bestScore.toLocaleString()}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Library Filter Bar + Balanced 4-Column Collector Grid */}
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 flex-wrap">
                    <h2 className="font-display italic uppercase text-xl sm:text-2xl font-black tracking-[0.02em] text-white pr-1">
                      Game Library
                    </h2>
                    {renderGenreTabs()}
                    <span className="text-xs font-mono-num text-zinc-500 hidden sm:inline">
                      {filteredGames.length} {filteredGames.length === 1 ? 'game' : 'games'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative shrink-0">
                      <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={sortMode}
                        onChange={(e) => {
                          soundFx.nav();
                          setSortMode(e.target.value as GameSortMode);
                        }}
                        aria-label="Sort games"
                        className="appearance-none h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.09] focus:border-[#ff6a00]/65 focus:outline-none pl-8 pr-7 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
                      >
                        <option value="featured" className="bg-[#0e0e14] text-white">Featured</option>
                        <option value="most-played" className="bg-[#0e0e14] text-white">Most Played</option>
                        <option value="top-score" className="bg-[#0e0e14] text-white">Top Score</option>
                        <option value="alphabetical" className="bg-[#0e0e14] text-white">A–Z</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    <div className="relative flex-1 sm:w-56 md:w-64">
                      <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter library..."
                        aria-label="Search games"
                        className="w-full h-9 rounded-xl bg-white/[0.04] border border-white/[0.09] backdrop-blur-md focus:border-[#ff6a00]/65 focus:ring-2 focus:ring-[#ff5714]/20 focus:outline-none pl-9 pr-14 text-sm text-white placeholder:text-zinc-500 transition-all"
                      />
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {searchQuery ? (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPaletteOpen(true)}
                            aria-label="Open Quick Launcher (Ctrl+K)"
                            className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.09] font-mono-num text-[10px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
                          >
                            ⌘K
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {filteredGames.length === 0 ? (
                  <div className="rounded-3xl hub-card-glass p-12 text-center space-y-3">
                    <p className="font-display text-2xl uppercase text-white">No games match "{searchQuery}"</p>
                    <p className="text-sm text-zinc-400">Try searching for Shiesty, Drive Mad, Geometry Dash, Nitro, or 2048.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategory('All');
                      }}
                      className="px-5 py-2 rounded-xl hub-crimson-cta text-xs font-semibold cursor-pointer"
                    >
                      Show All Games
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                    {filteredGames.map((game) => (
                      <GamePosterCard
                        key={game.id}
                        game={game}
                        isFavorite={save.favorites.includes(game.id)}
                        bestScore={save.highScores[game.id]}
                        isSelected={!searchQuery && category === 'All' && spotlightGame.id === game.id}
                        onPlay={launchGame}
                        onToggleFavorite={toggleFavorite}
                        onHoverGame={(g) => {
                          if (g) setSpotlightGameId(g.id);
                        }}
                      />
                    ))}
                    {!searchQuery && category === 'All' && (
                      <MysterySpinCard
                        totalGames={GAMES_CATALOG.length}
                        onSpin={launchRandomGame}
                      />
                    )}
                  </div>
                )}
              </section>
            </div>
          ) : (
            renderSecondaryViews()
          )}
        </div>
      </main>

      {/* Quiet Minimal Console Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] bg-black/35">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2.5">
            <BrandEmblem size={26} className="rounded-lg" />
            <span className="inline-flex items-baseline gap-1.5">
              <span className="font-display italic font-black uppercase text-[15px] tracking-[0.01em] pr-0.5">
                <span className="text-white">Racer</span>
                <span className="bg-gradient-to-r from-[#ff2a1f] via-[#ff6a00] to-[#ffc233] bg-clip-text text-transparent">
                  Jay’s
                </span>
              </span>
              <span className="font-display font-bold uppercase text-[10.5px] tracking-[0.2em] text-zinc-400">
                Gaming Hub
              </span>
            </span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span>{GAMES_CATALOG.length} locally playable games</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Quick Search (⌘K)
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.nav();
                setActiveNav('stealth');
              }}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Panic Key ({save.panicKey})
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.nav();
                setActiveNav('settings');
              }}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Settings
            </button>
          </div>
        </div>
      </footer>

      {renderOverlays()}
    </div>
  );
}
