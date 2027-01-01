import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Command,
  Dices,
  EyeOff,
  Gamepad2,
  HardDrive,
  Menu,
  Pause,
  Radio,
  Search,
  Settings,
  Shield,
  SkipForward,
  Sparkles,
  Star,
  Target,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS, GAMES_CATALOG } from './data/catalog';
import {
  GameCategory,
  GameId,
  GameLevelProgress,
  GameMeta,
  HubPreferences,
  HubSaveData,
  HubTheme,
  NavSection,
  Saved2048State,
  ToolId,
} from './types';
import {
  MAX_PINNED_GAMES,
  MAX_PLAY_QUEUE,
  STORAGE_KEY,
  applyTabCloak,
  awardLiveXp,
  claimDailyLoginBonus,
  claimHubDailyQuest,
  claimHubDailySweep,
  computeLevelFromXp,
  createDefaultSave,
  evaluateNewAchievements,
  filterGames,
  formatGameLevelBadge,
  getAchievementXpReward,
  loadHubSave,
  mergeHubSaves,
  persistHubSave,
  recordGameLevelProgress,
  recordGameSession,
  recordLiveHighScore,
  recordPlayTime,
  touchRecentPlay,
  validateSaveData,
} from './utils/storage';
import { decodeSaveCode, loadHubFromIndexedDb } from './utils/saveCode';
import {
  ComputerBackupFileHandle,
  computeLocalSaveFingerprint,
  formatLastSavedLabel,
  isComputerFileBackupSupported,
  pickComputerBackupFile,
  requestPersistentComputerStorage,
  subscribeToCrossTabSaves,
  writeComputerBackupFile,
} from './utils/localAutoSave';
import { computeReactionSkillXp, evaluateNewBounties, SKILL_BOUNTIES } from './utils/progression';
import {
  detectRankUpEvent,
  getRankTier,
  LevelUpEvent,
} from './utils/rankCelebration';
import { soundFx } from './utils/sound';
import { BrandEmblem, BrandWordmark } from './components/BrandEmblem';
import { ConsoleSpotlight } from './components/ConsoleSpotlight';
import { ContinuePlayingStrip } from './components/ContinuePlayingStrip';
import { DailyQuestsPanel } from './components/DailyQuestsPanel';
import { GameContextMenu, GameContextMenuState } from './components/GameContextMenu';
import { GameInfoModal } from './components/GameInfoModal';
import { GamePosterCard } from './components/GamePosterCard';
import { GameTheater } from './components/GameTheater';
import { GenreTabs } from './components/GenreTabs';
import { MysterySpinCard } from './components/MysterySpinCard';
import { MysteryWheelModal } from './components/MysteryWheelModal';
import { RacerCommandStrip } from './components/RacerCommandStrip';
import { StudyCalculator } from './components/StudyCalculator';
import { ToolsSuite } from './components/ToolsSuite';
import { StealthCenter } from './components/StealthCenter';
import { UpNextQueueBar } from './components/UpNextQueueBar';
import { CommandPalette } from './components/CommandPalette';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { RankBadge } from './components/RankBadge';
import { ProfileView } from './components/ProfileAndSettings';
import { SettingsSection, SettingsTab } from './components/SettingsSection';
import {
  ALL_HUB_ACCENT_ORDER,
  filterGamesByPlayStatus,
  GameSortMode,
  getNextAccentId,
  getPlayStatusCounts,
  hasPlayedGame,
  HUB_ACCENT_LABELS,
  LibraryPlayStatusFilter,
  sortGames,
} from './utils/hubCatalog';
import {
  createDefaultPreferences,
  getLibraryGridClasses,
  getLibraryGridColumnCount,
} from './utils/preferences';
import { FavoritesCollectionsView } from './components/FavoritesCollectionsView';
import { pickNextRandomGame } from './utils/profileSummary';
import {
  createCollection,
  deleteCollection,
  toggleGameInCollection,
} from './utils/collections';
import {
  buildGameStatsClipboardCard,
  consumeFromPlayQueue,
  prioritizePinnedGames,
  promoteQueuedGameToFront,
  resetSingleGameRecord,
  togglePinnedGame,
  togglePlayQueueGame,
} from './utils/gameContextMenu';
import { ambientSynth, AmbientSynthSnapshot, SYNTH_CHANNELS } from './utils/ambientSynth';
import { formatPanicKeyBadge } from './utils/timerUtils';
import consoleBackdropUrl from './assets/images/console_arcade_backdrop_1797474630443.jpg';

const CATEGORIES: GameCategory[] = ['All', 'Action', 'Racing', 'Arcade', 'Strategy', 'Puzzle'];

export default function App() {
  const [save, setSave] = useState<HubSaveData>(() => loadHubSave());
  const [activeNav, setActiveNav] = useState<NavSection>('games');
  const [selectedTool, setSelectedTool] = useState<ToolId>('calculator');
  const [toolsArenaMode, setToolsArenaMode] = useState<'reflex' | 'cps' | 'aim'>('reflex');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<GameCategory>('All');
  const [playStatusFilter, setPlayStatusFilter] = useState<LibraryPlayStatusFilter>('all');
  const [sortMode, setSortMode] = useState<GameSortMode>(() => save.preferences.defaultSortMode);
  const [spotlightGameId, setSpotlightGameId] = useState<GameId>(GAMES_CATALOG[0].id);
  const [activeGame, setActiveGame] = useState<GameMeta | null>(null);
  const [inspectedGame, setInspectedGame] = useState<GameMeta | null>(null);
  const [inspectorFocusSection, setInspectorFocusSection] = useState<'notes' | 'goal' | null>(null);
  const [contextMenu, setContextMenu] = useState<GameContextMenuState | null>(null);
  const [autoStartGame, setAutoStartGame] = useState(false);
  const [stealthActive, setStealthActive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [questsModalOpen, setQuestsModalOpen] = useState(false);
  const [wheelModalOpen, setWheelModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [recentRankUp, setRecentRankUp] = useState<LevelUpEvent | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('appearance');
  const [storagePersisted, setStoragePersisted] = useState(false);
  const [backupFileHandle, setBackupFileHandle] = useState<ComputerBackupFileHandle | null>(null);
  const [radioSnap, setRadioSnap] = useState<AmbientSynthSnapshot>(() => ambientSynth.getSnapshot());
  const fileBackupSupported = useMemo(() => isComputerFileBackupSupported(), []);

  useEffect(() => {
    return ambientSynth.subscribe(setRadioSnap);
  }, []);

  useEffect(() => {
    ambientSynth.setMuted(!save.soundEnabled || stealthActive);
  }, [save.soundEnabled, stealthActive]);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const librarySearchInputRef = useRef<HTMLInputElement | null>(null);
  const topNavRef = useRef<HTMLElement | null>(null);
  const topNavBtnRefs = useRef<Partial<Record<NavSection, HTMLButtonElement | null>>>({});
  const [navGlider, setNavGlider] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const stealthActiveRef = useRef(stealthActive);
  stealthActiveRef.current = stealthActive;
  const lastCelebratedLevelRef = useRef(computeLevelFromXp(save.xp).level);
  const lastRandomGameIdRef = useRef<GameId | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const lastFileWrittenFpRef = useRef<string | null>(null);
  const lastPersistedFpRef = useRef<string>(computeLocalSaveFingerprint(save));

  const updateSave = useCallback((updater: HubSaveData | ((prev: HubSaveData) => HubSaveData)) => {
    setSave((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next !== prev) {
        const stamped: HubSaveData = {
          ...next,
          lastSavedAt: Date.now(),
        };
        persistHubSave(stamped);
        lastPersistedFpRef.current = computeLocalSaveFingerprint(stamped);
        return stamped;
      }
      return prev;
    });
  }, []);

  useLayoutEffect(() => {
    const updateNavGlider = () => {
      const container = topNavRef.current;
      const activeBtn = topNavBtnRefs.current[activeNav];
      if (!container || !activeBtn) {
        setNavGlider((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const cRect = container.getBoundingClientRect();
      const bRect = activeBtn.getBoundingClientRect();
      if (bRect.width <= 0) return;
      setNavGlider({
        left: bRect.left - cRect.left,
        width: bRect.width,
        ready: true,
      });
    };

    updateNavGlider();
    const container = topNavRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateNavGlider);
    ro.observe(container);
    return () => ro.disconnect();
  }, [activeNav, save.theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const triggerRankUpIfReached = useCallback((prevXp: number, nextXp: number, source: string) => {
    if (stealthActiveRef.current || saveRef.current.quietLeveling) return;
    const event = detectRankUpEvent(prevXp, nextXp, source);
    if (!event) return;
    if (event.newLevel <= lastCelebratedLevelRef.current) return;
    lastCelebratedLevelRef.current = event.newLevel;

    soundFx.levelUp(event.promotedRankTier);
    setRecentRankUp((existing) => {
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

  const handleClaimDailyBonus = useCallback(() => {
    const current = saveRef.current;
    const prevXp = current.xp;
    const res = claimDailyLoginBonus(current);
    if (!res.claimed) {
      showToast('Daily streak bonus already claimed today');
      return;
    }
    updateSave(res.updated);
    if (res.leveledUp) {
      triggerRankUpIfReached(prevXp, res.updated.xp, `Day ${res.newStreakCount} Login Streak`);
    } else {
      soundFx.coinEarned();
    }
    showToast(`Day ${res.newStreakCount} Streak: +${res.xpGained} XP!`);
  }, [showToast, triggerRankUpIfReached, updateSave]);

  const handleClaimDailyQuest = useCallback(
    (questId: string) => {
      const current = saveRef.current;
      const prevXp = current.xp;
      const res = claimHubDailyQuest(current, questId);
      if (!res.claimed) return;
      updateSave(res.updated);
      if (res.leveledUp) {
        triggerRankUpIfReached(prevXp, res.updated.xp, `Daily Quest: ${res.questTitle}`);
      } else {
        soundFx.coinEarned();
      }
      showToast(`Quest Claimed: ${res.questTitle} (+${res.xpGained} XP)`);
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleClaimDailySweep = useCallback(() => {
    const current = saveRef.current;
    const prevXp = current.xp;
    const res = claimHubDailySweep(current);
    if (!res.claimed) return;
    updateSave(res.updated);
    if (res.leveledUp) {
      triggerRankUpIfReached(prevXp, res.updated.xp, 'Daily Sweep Chest');
    } else {
      soundFx.levelUp(true);
    }
    showToast(`Daily Sweep Chest Opened! (+${res.xpGained} XP)`);
  }, [showToast, triggerRankUpIfReached, updateSave]);

  useEffect(() => {
    if (!recentRankUp) return;
    if (stealthActive) {
      setRecentRankUp(null);
      return;
    }
    const timer = window.setTimeout(() => setRecentRankUp(null), 4600);
    return () => window.clearTimeout(timer);
  }, [stealthActive, recentRankUp]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeNav]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist save changes & sync audio + theme + visual preferences + tab cloak
  useEffect(() => {
    const fp = computeLocalSaveFingerprint(save);
    if (fp !== lastPersistedFpRef.current) {
      persistHubSave(save, { broadcast: false });
      lastPersistedFpRef.current = fp;
    }
    soundFx.enabled = save.soundEnabled;
    soundFx.uiVolume = save.preferences.uiVolume;
    soundFx.hoverSoundsEnabled = save.preferences.hoverSounds;
    document.documentElement.dataset.hubTheme = save.theme;
    document.documentElement.dataset.hubAccent = save.preferences.accent;
    document.documentElement.dataset.cardTilt = save.preferences.cardTiltEnabled ? 'true' : 'false';
    document.documentElement.dataset.ambientEffects = save.preferences.ambientEffects ? 'true' : 'false';
    document.documentElement.dataset.reducedMotion = save.preferences.reducedMotion ? 'true' : 'false';
    applyTabCloak(save.cloakPresetId, stealthActive);
  }, [save, stealthActive]);

  // Pause background hub ambient animations while a game is open
  useEffect(() => {
    document.documentElement.dataset.gameOpen = activeGame ? 'true' : 'false';
  }, [activeGame]);

  // Request persistent computer storage & recover from IndexedDB backup if localStorage was cleared
  useEffect(() => {
    let cancelled = false;
    void requestPersistentComputerStorage().then((status) => {
      if (!cancelled) {
        setStoragePersisted(status.persisted);
      }
    });
    void loadHubFromIndexedDb().then((idbSave) => {
      if (cancelled || !idbSave) return;
      const current = saveRef.current;
      const merged = mergeHubSaves(current, idbSave);
      if (computeLocalSaveFingerprint(merged) !== computeLocalSaveFingerprint(current)) {
        lastCelebratedLevelRef.current = Math.max(
          lastCelebratedLevelRef.current,
          computeLevelFromXp(merged.xp).level
        );
        updateSave(merged);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [updateSave]);

  // Automatic cross-tab synchronization on the same computer (no sign-in needed)
  useEffect(() => {
    return subscribeToCrossTabSaves(STORAGE_KEY, (rawIncoming) => {
      const valid = validateSaveData(rawIncoming);
      if (!valid) return;
      const current = saveRef.current;
      const merged = mergeHubSaves(valid, current);
      if (computeLocalSaveFingerprint(merged) === computeLocalSaveFingerprint(current)) {
        return;
      }
      lastCelebratedLevelRef.current = Math.max(
        lastCelebratedLevelRef.current,
        computeLevelFromXp(merged.xp).level
      );
      const stamped: HubSaveData = {
        ...merged,
        lastSavedAt: Math.max(merged.lastSavedAt ?? 0, Date.now()),
      };
      persistHubSave(stamped, { broadcast: false });
      lastPersistedFpRef.current = computeLocalSaveFingerprint(stamped);
      setSave(stamped);
    });
  }, []);

  // Flush any unpersisted changes immediately on computer lid-close, tab switch, or reload
  useEffect(() => {
    const flushNow = () => {
      const current = saveRef.current;
      const fp = computeLocalSaveFingerprint(current);
      if (fp !== lastPersistedFpRef.current) {
        persistHubSave(current, { broadcast: false });
        lastPersistedFpRef.current = fp;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Auto-mirror save updates to a linked .json file on the user's computer when enabled
  useEffect(() => {
    if (!backupFileHandle) return;
    const fp = computeLocalSaveFingerprint(save);
    if (fp === lastFileWrittenFpRef.current) return;

    const timer = window.setTimeout(() => {
      const latest = saveRef.current;
      const latestFp = computeLocalSaveFingerprint(latest);
      if (latestFp === lastFileWrittenFpRef.current) return;
      void writeComputerBackupFile(backupFileHandle, latest).then((ok) => {
        if (ok) {
          lastFileWrittenFpRef.current = latestFp;
        }
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [save, backupFileHandle]);

  // Support ?autostart=1 to jump directly into Nitro Drift GT playing state
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const starter =
        GAMES_CATALOG.find((g) => g.id === 'nitro-drift') ?? GAMES_CATALOG[0];
      updateSave((prev) => touchRecentPlay(prev, starter.id));
      setActiveGame(starter);
      setAutoStartGame(true);
    }
  }, [updateSave]);

  // Global hotkeys: Ctrl/Cmd+K Command Palette, Escape modals, & Panic Key Stealth toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (contextMenu) {
          e.preventDefault();
          soundFx.uiClose();
          setContextMenu(null);
          return;
        }
        if (inspectedGame) {
          e.preventDefault();
          soundFx.uiClose();
          setInspectedGame(null);
          setInspectorFocusSection(null);
          return;
        }
        if (shortcutsModalOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setShortcutsModalOpen(false);
          return;
        }
        if (questsModalOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setQuestsModalOpen(false);
          return;
        }
        if (wheelModalOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setWheelModalOpen(false);
          return;
        }
        if (paletteOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setPaletteOpen(false);
          return;
        }
        if (mobileMenuOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setMobileMenuOpen(false);
          return;
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (stealthActiveRef.current) return;
        e.preventDefault();
        setPaletteOpen((prev) => {
          const next = !prev;
          if (next) soundFx.uiOpen();
          else soundFx.uiClose();
          return next;
        });
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      const isFunctionPanicKey = /^F([1-9]|1[0-2])$/.test(e.key) && e.key === save.panicKey;
      if (isTyping && !isFunctionPanicKey) return;

      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !stealthActiveRef.current &&
        !activeGame &&
        !contextMenu &&
        !inspectedGame &&
        !paletteOpen &&
        !shortcutsModalOpen &&
        !questsModalOpen &&
        !wheelModalOpen &&
        !mobileMenuOpen
      ) {
        e.preventDefault();
        if (librarySearchInputRef.current) {
          librarySearchInputRef.current.focus();
          librarySearchInputRef.current.select();
        } else {
          soundFx.uiOpen();
          setPaletteOpen(true);
        }
        return;
      }

      if (
        e.key === '?' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !stealthActiveRef.current &&
        !activeGame &&
        !contextMenu &&
        !inspectedGame &&
        !paletteOpen &&
        !questsModalOpen &&
        !wheelModalOpen &&
        !mobileMenuOpen
      ) {
        e.preventDefault();
        setShortcutsModalOpen((prev) => {
          const next = !prev;
          if (next) soundFx.uiOpen();
          else soundFx.uiClose();
          return next;
        });
        return;
      }

      if (
        e.shiftKey &&
        e.key.toLowerCase() === 'r' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !stealthActiveRef.current &&
        !activeGame &&
        !contextMenu &&
        !inspectedGame &&
        !paletteOpen &&
        !shortcutsModalOpen &&
        !questsModalOpen &&
        !wheelModalOpen &&
        !mobileMenuOpen
      ) {
        e.preventDefault();
        if (!saveRef.current.soundEnabled) {
          soundFx.uiClick();
          showToast('Unmute hub sound to play Synth Radio');
        } else {
          ambientSynth.toggle();
          const snap = ambientSynth.getSnapshot();
          const chTitle =
            SYNTH_CHANNELS.find((c) => c.id === snap.mood)?.title ?? 'Synth Radio';
          showToast(snap.playing ? `Synth Radio · ${chTitle} ON` : 'Synth Radio paused');
        }
        return;
      }

      if (
        !e.defaultPrevented &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !stealthActiveRef.current &&
        !activeGame &&
        !contextMenu &&
        !inspectedGame &&
        !paletteOpen &&
        !shortcutsModalOpen &&
        !questsModalOpen &&
        !wheelModalOpen &&
        !mobileMenuOpen &&
        activeNav === 'games' &&
        save.theme !== 'midnight' &&
        !searchQuery &&
        category === 'All' &&
        save.preferences.showSpotlight
      ) {
        const defaultFeatured = GAMES_CATALOG.slice(0, 5);
        const currentSpot = GAMES_CATALOG.find((g) => g.id === spotlightGameId);
        const featured =
          currentSpot && !defaultFeatured.some((g) => g.id === currentSpot.id)
            ? [currentSpot, ...defaultFeatured.slice(0, 4)]
            : defaultFeatured;
        if (featured.length > 1) {
          e.preventDefault();
          soundFx.uiNav();
          setSpotlightGameId((prev) => {
            const idx = Math.max(
              0,
              featured.findIndex((g) => g.id === prev)
            );
            const delta = e.key === 'ArrowRight' ? 1 : -1;
            return featured[(idx + delta + featured.length) % featured.length].id;
          });
        }
        return;
      }

      const matchesPanic =
        e.key === save.panicKey ||
        (save.panicKey.length === 1 && e.key.toLowerCase() === save.panicKey.toLowerCase());
      if (matchesPanic && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setContextMenu(null);
        setInspectedGame(null);
        setInspectorFocusSection(null);
        setPaletteOpen(false);
        setShortcutsModalOpen(false);
        setQuestsModalOpen(false);
        setWheelModalOpen(false);
        setMobileMenuOpen(false);
        setStealthActive((prev) => {
          const next = !prev;
          if (next) soundFx.uiStealth();
          else soundFx.uiOpen();
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    save.panicKey,
    save.theme,
    save.preferences.showSpotlight,
    activeGame,
    contextMenu,
    inspectedGame,
    spotlightGameId,
    activeNav,
    category,
    searchQuery,
    questsModalOpen,
    wheelModalOpen,
    paletteOpen,
    shortcutsModalOpen,
    mobileMenuOpen,
    showToast,
  ]);

  const levelInfo = useMemo(() => computeLevelFromXp(save.xp), [save.xp]);
  const rankTier = useMemo(() => getRankTier(levelInfo.level), [levelInfo.level]);
  const dailyPickGame = useMemo(
    () => GAMES_CATALOG.find((g) => g.dailyPick) ?? GAMES_CATALOG[2],
    []
  );

  const baseFilteredGames = useMemo(
    () =>
      filterGames(
        GAMES_CATALOG,
        searchQuery,
        category,
        activeNav === 'favorites',
        save.favorites
      ),
    [searchQuery, category, activeNav, save.favorites]
  );

  const playStatusCounts = useMemo(
    () => getPlayStatusCounts(baseFilteredGames, save),
    [baseFilteredGames, save.recentPlays, save.highScores, save.gamePlaySeconds, save.gameLevels]
  );

  const playedGameIds = useMemo(
    () => GAMES_CATALOG.filter((g) => hasPlayedGame(g.id, save)).map((g) => g.id),
    [save.recentPlays, save.highScores, save.gamePlaySeconds, save.gameLevels]
  );

  const filteredGames = useMemo(() => {
    const statusFiltered =
      activeNav === 'games'
        ? filterGamesByPlayStatus(baseFilteredGames, playStatusFilter, save)
        : baseFilteredGames;
    const sorted = sortGames(statusFiltered, sortMode, save);
    return activeNav === 'games'
      ? prioritizePinnedGames(sorted, save.pinnedGames ?? [])
      : sorted;
  }, [
    baseFilteredGames,
    playStatusFilter,
    activeNav,
    sortMode,
    save.pinnedGames,
    save.recentPlays,
    save.highScores,
    save.gamePlaySeconds,
    save.gameLevels,
  ]);

  const openPalette = useCallback(() => {
    soundFx.uiOpen();
    setPaletteOpen(true);
  }, []);

  const openShortcutsModal = useCallback(() => {
    soundFx.uiOpen();
    setShortcutsModalOpen(true);
  }, []);

  const handleCycleAccent = useCallback(() => {
    const nextAccent = getNextAccentId(saveRef.current.preferences.accent, ALL_HUB_ACCENT_ORDER);
    soundFx.uiNav();
    updateSave((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        accent: nextAccent,
      },
    }));
    showToast(`Hub accent switched to ${HUB_ACCENT_LABELS[nextAccent]}`);
  }, [showToast, updateSave]);

  const openMobileMenu = useCallback(() => {
    soundFx.uiOpen();
    setMobileMenuOpen(true);
  }, []);

  const closeMobileMenu = useCallback(() => {
    soundFx.uiClose();
    setMobileMenuOpen(false);
  }, []);

  const openDailyQuests = useCallback(() => {
    soundFx.uiOpen();
    setQuestsModalOpen(true);
    setMobileMenuOpen(false);
  }, []);

  const openMysteryWheel = useCallback(() => {
    soundFx.uiOpen();
    setWheelModalOpen(true);
    setMobileMenuOpen(false);
  }, []);

  const activateStealth = useCallback(() => {
    soundFx.uiStealth();
    setContextMenu(null);
    setInspectedGame(null);
    setInspectorFocusSection(null);
    setPaletteOpen(false);
    setQuestsModalOpen(false);
    setWheelModalOpen(false);
    setMobileMenuOpen(false);
    setStealthActive(true);
  }, []);

  const exitStealth = useCallback(() => {
    setStealthActive(false);
    soundFx.uiOpen();
  }, []);

  const toggleSound = useCallback(() => {
    const nextEnabled = !saveRef.current.soundEnabled;
    if (nextEnabled) {
      soundFx.enabled = true;
      soundFx.uiToggle(true);
    } else {
      // Immediately silence master gain & Web Audio context without any trailing tone
      soundFx.enabled = false;
    }
    updateSave((prev) => ({ ...prev, soundEnabled: nextEnabled }));
  }, [updateSave]);

  const handleToggleQuietLeveling = useCallback(() => {
    const nextQuiet = !saveRef.current.quietLeveling;
    soundFx.uiToggle(nextQuiet);
    if (nextQuiet) {
      setRecentRankUp(null);
    }
    updateSave((prev) => ({ ...prev, quietLeveling: nextQuiet }));
    showToast(
      nextQuiet
        ? 'Quiet Leveling On — XP bars & alerts hidden'
        : 'Quiet Leveling Off — level progress visible'
    );
  }, [showToast, updateSave]);

  const launchGame = useCallback(
    (game: GameMeta, autostart = false) => {
      soundFx.uiLaunch();
      setContextMenu(null);
      updateSave((prev) => {
        const touched = touchRecentPlay(prev, game.id);
        const nextQueue = consumeFromPlayQueue(touched.playQueue ?? [], game.id);
        return nextQueue.length !== (touched.playQueue ?? []).length
          ? { ...touched, playQueue: nextQueue }
          : touched;
      });
      setAutoStartGame(autostart);
      setActiveGame(game);
      setMobileMenuOpen(false);
    },
    [updateSave]
  );

  const launchRandomGame = useCallback(() => {
    const pool =
      GAMES_CATALOG.length > 1 && lastRandomGameIdRef.current
        ? GAMES_CATALOG.filter((g) => g.id !== lastRandomGameIdRef.current)
        : GAMES_CATALOG;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    lastRandomGameIdRef.current = pick.id;
    launchGame(pick, false);
  }, [launchGame]);

  const toggleFavorite = useCallback(
    (gameId: GameId) => {
      const willAdd = !saveRef.current.favorites.includes(gameId);
      soundFx.uiFavorite(willAdd);
      updateSave((prev) => {
        const exists = prev.favorites.includes(gameId);
        const nextFavs = exists
          ? prev.favorites.filter((id) => id !== gameId)
          : [...prev.favorites, gameId];
        return { ...prev, favorites: nextFavs };
      });
    },
    [updateSave]
  );

  const handleEarnLiveXp = useCallback(
    (amount: number, reason: string) => {
      updateSave((prev) => {
        const { updated, leveledUp } = awardLiveXp(prev, amount);
        if (leveledUp) {
          triggerRankUpIfReached(prev.xp, updated.xp, reason);
        }
        return updated;
      });
    },
    [triggerRankUpIfReached, updateSave]
  );

  const handleRecordPlayTime = useCallback(
    (deltaSeconds: number, gameId: GameId, options?: { sync?: boolean }) => {
      if (deltaSeconds <= 0) return;

      const applyPlayTimeUpdate = (prev: HubSaveData): HubSaveData => {
        const withPlayTime = recordPlayTime(prev, deltaSeconds, gameId);
        const completed = evaluateNewBounties(withPlayTime);
        if (completed.length === 0) {
          return withPlayTime;
        }

        const bountyXp = completed.reduce((sum, b) => sum + b.xpReward, 0);
        const nextXp = withPlayTime.xp + bountyXp;
        const nextSave: HubSaveData = {
          ...withPlayTime,
          xp: nextXp,
          completedBounties: [...withPlayTime.completedBounties, ...completed.map((b) => b.id)],
        };
        const rankUp = detectRankUpEvent(withPlayTime.xp, nextXp, completed[0].title);

        if (!withPlayTime.quietLeveling && !options?.sync) {
          if (rankUp) {
            triggerRankUpIfReached(
              withPlayTime.xp,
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
        }

        return nextSave;
      };

      // Synchronous disk flush for pagehide / beforeunload / visibilitychange so pending seconds
      // are written to localStorage immediately even if React's async render queue never runs.
      if (options?.sync) {
        const next = applyPlayTimeUpdate(saveRef.current);
        if (next !== saveRef.current) {
          const stamped: HubSaveData = {
            ...next,
            lastSavedAt: Date.now(),
          };
          saveRef.current = stamped;
          persistHubSave(stamped);
          lastPersistedFpRef.current = computeLocalSaveFingerprint(stamped);
          setSave(stamped);
        }
        return;
      }

      updateSave(applyPlayTimeUpdate);
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleCheckLiveBounties = useCallback(
    (gameId: GameId, liveScore: number) => {
      if (liveScore <= 0) return;
      updateSave((prev) => {
        const roundedScore = Math.round(liveScore);
        const prevBest = prev.highScores[gameId] ?? 0;
        const goal = prev.gameGoals?.[gameId];
        const smashedGoal = Boolean(goal && prevBest < goal && roundedScore >= goal);
        const withLiveScore = recordLiveHighScore(prev, gameId, roundedScore);
        const completed = evaluateNewBounties(withLiveScore, { gameId, score: roundedScore });

        if (completed.length === 0) {
          if (smashedGoal && goal) {
            if (!withLiveScore.quietLeveling) {
              const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Game';
              soundFx.achievement();
              showToast(`Personal Goal Smashed in ${gameTitle}: ${goal.toLocaleString()}+ pts!`);
            }
          }
          return withLiveScore;
        }

        const bountyXp = completed.reduce((sum, b) => sum + b.xpReward, 0);
        const nextXp = withLiveScore.xp + bountyXp;
        const nextSave: HubSaveData = {
          ...withLiveScore,
          xp: nextXp,
          completedBounties: [...withLiveScore.completedBounties, ...completed.map((b) => b.id)],
        };
        const rankUp = detectRankUpEvent(withLiveScore.xp, nextXp, completed[0].title);

        if (!withLiveScore.quietLeveling) {
          if (rankUp) {
            triggerRankUpIfReached(
              withLiveScore.xp,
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
        }

        return nextSave;
      });
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleSessionComplete = useCallback(
    (gameId: GameId, finalScore: number, xpEarned: number, countSession?: boolean, sync?: boolean) => {
      if (sync) {
        const prev = saveRef.current;
        const { updated } = recordGameSession(
          prev,
          gameId,
          finalScore,
          xpEarned,
          Date.now(),
          countSession ? { countSession: true } : undefined
        );
        if (updated !== prev) {
          const stamped: HubSaveData = {
            ...updated,
            lastSavedAt: Date.now(),
          };
          saveRef.current = stamped;
          persistHubSave(stamped);
          lastPersistedFpRef.current = computeLocalSaveFingerprint(stamped);
          setSave(stamped);
        }
        return;
      }

      updateSave((prev) => {
        const { updated, newlyUnlocked, newlyCompletedBounties } = recordGameSession(
          prev,
          gameId,
          finalScore,
          xpEarned,
          Date.now(),
          countSession ? { countSession: true } : undefined
        );
        const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Arcade Run';
        const prevBest = prev.highScores[gameId] ?? 0;
        const personalGoal = prev.gameGoals?.[gameId];
        const smashedGoal = Boolean(
          personalGoal && prevBest < personalGoal && Math.round(finalScore) >= personalGoal
        );
        const totalXpDelta = Math.max(0, updated.xp - prev.xp);
        const rankUp = detectRankUpEvent(prev.xp, updated.xp, gameTitle);
        if (!prev.quietLeveling) {
          if (rankUp) {
            triggerRankUpIfReached(prev.xp, updated.xp, `${gameTitle} Session`);
          }

          if (smashedGoal && personalGoal) {
            if (!rankUp) soundFx.achievement();
            showToast(`Personal Goal Smashed in ${gameTitle}: ${personalGoal.toLocaleString()}+ pts!`);
          } else if (newlyCompletedBounties.length > 0 && newlyUnlocked.length > 0) {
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
          } else if (totalXpDelta > 0) {
            showToast(`+${totalXpDelta} XP saved to ${prev.username}`);
          }
        }
        return updated;
      });
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleLevelProgress = useCallback(
    (gameId: GameId, patch: Partial<GameLevelProgress> & { completedLevel?: number }) => {
      updateSave((prev) => recordGameLevelProgress(prev, gameId, patch));
    },
    [updateSave]
  );

  const handleSave2048 = useCallback(
    (state: Saved2048State | null) => {
      updateSave((prev) => ({
        ...prev,
        saved2048: state,
      }));
    },
    [updateSave]
  );

  const handleSaveOvoSnapshot = useCallback(
    (snapshot: Record<string, string>) => {
      updateSave((prev) => ({
        ...prev,
        ovoSaveSnapshot: {
          ...(prev.ovoSaveSnapshot ?? {}),
          ...snapshot,
        },
      }));
    },
    [updateSave]
  );

  const handleRecordCps = useCallback(
    (cps: number, xpReward: number) => {
      if (!Number.isFinite(cps) || cps <= 0) return;
      const rounded = Math.round(cps * 10) / 10;
      const prevBest = saveRef.current.bestCps ?? null;
      const isNewBest = prevBest === null || rounded > prevBest;
      updateSave((prev) => {
        const nextBest = prev.bestCps ? Math.max(prev.bestCps, rounded) : rounded;
        if (xpReward > 0) {
          const { updated } = awardLiveXp(prev, xpReward);
          triggerRankUpIfReached(prev.xp, updated.xp, 'CPS Turbo Test');
          return { ...updated, bestCps: nextBest };
        }
        return { ...prev, bestCps: nextBest };
      });
      if (isNewBest && xpReward > 0) {
        showToast(`New CPS Record: ${rounded.toFixed(1)} CPS · +${xpReward} XP`);
      } else if (isNewBest) {
        showToast(`New CPS Record: ${rounded.toFixed(1)} CPS`);
      } else if (xpReward > 0) {
        showToast(`${rounded.toFixed(1)} CPS · +${xpReward} XP`);
      } else {
        showToast(`${rounded.toFixed(1)} CPS`);
      }
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleRecordAim = useCallback(
    (score: number, xpReward: number) => {
      if (!Number.isFinite(score) || score <= 0) return;
      const rounded = Math.round(score);
      const prevBest = saveRef.current.bestAimScore ?? null;
      const isNewBest = prevBest === null || rounded > prevBest;
      updateSave((prev) => {
        const nextBest = prev.bestAimScore ? Math.max(prev.bestAimScore, rounded) : rounded;
        if (xpReward > 0) {
          const { updated } = awardLiveXp(prev, xpReward);
          triggerRankUpIfReached(prev.xp, updated.xp, 'Apex Aim Trainer');
          return { ...updated, bestAimScore: nextBest };
        }
        return { ...prev, bestAimScore: nextBest };
      });
      if (isNewBest && xpReward > 0) {
        showToast(`New Aim Record: ${rounded.toLocaleString()} pts · +${xpReward} XP`);
      } else if (isNewBest) {
        showToast(`New Aim Record: ${rounded.toLocaleString()} pts`);
      } else if (xpReward > 0) {
        showToast(`Aim Score: ${rounded.toLocaleString()} pts · +${xpReward} XP`);
      } else {
        showToast(`Aim Score: ${rounded.toLocaleString()} pts`);
      }
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleRecordTyping = useCallback(
    (wpm: number, accuracy: number, reward: { xp: number }) => {
      if (!Number.isFinite(wpm) || wpm <= 0) return;
      const rounded = Math.round(wpm);
      const prevBest = saveRef.current.bestWpm ?? null;
      const isNewBest = prevBest === null || rounded > prevBest;

      updateSave((prev) => {
        const nextBest = prev.bestWpm ? Math.max(prev.bestWpm, rounded) : rounded;
        let next: HubSaveData = { ...prev, bestWpm: nextBest };
        if (reward.xp > 0) {
          const { updated } = awardLiveXp(next, reward.xp);
          triggerRankUpIfReached(prev.xp, updated.xp, 'Typing Sprint');
          next = updated;
        }
        const newBounties = evaluateNewBounties(next);
        if (newBounties.length > 0) {
          const bountyXp = newBounties.reduce((sum, b) => sum + b.xpReward, 0);
          const { updated } = awardLiveXp(next, bountyXp);
          triggerRankUpIfReached(next.xp, updated.xp, 'Typing Bounty');
          next = {
            ...updated,
            completedBounties: [...updated.completedBounties, ...newBounties.map((b) => b.id)],
          };
        }
        return next;
      });

      if (isNewBest && reward.xp > 0) {
        showToast(`New Typing Record: ${rounded} WPM (${accuracy}%) · +${reward.xp} XP`);
      } else if (reward.xp > 0) {
        showToast(`Typing Sprint: ${rounded} WPM (${accuracy}%) · +${reward.xp} XP`);
      } else if (isNewBest) {
        showToast(`New Typing Record: ${rounded} WPM (${accuracy}%)`);
      }
    },
    [showToast, triggerRankUpIfReached, updateSave]
  );

  const handleCreateCollection = useCallback(
    (name: string): { ok: boolean; id?: string; error?: string } => {
      const now = Date.now();
      const current = saveRef.current.collections ?? [];
      const res = createCollection(current, name, [], now);
      if (!res.created) {
        return { ok: false, error: res.error };
      }
      const createdId = res.created.id;
      updateSave((prev) => ({
        ...prev,
        collections: createCollection(prev.collections ?? [], name, [], now).collections,
      }));
      showToast(`Created playlist "${res.created.name}"`);
      return { ok: true, id: createdId };
    },
    [showToast, updateSave]
  );

  const handleToggleGameInCollection = useCallback(
    (collectionId: string, gameId: GameId) => {
      updateSave((prev) => ({
        ...prev,
        collections: toggleGameInCollection(prev.collections ?? [], collectionId, gameId),
      }));
    },
    [updateSave]
  );

  const handleDeleteCollection = useCallback(
    (collectionId: string) => {
      const target = (saveRef.current.collections ?? []).find((c) => c.id === collectionId);
      updateSave((prev) => ({
        ...prev,
        collections: deleteCollection(prev.collections ?? [], collectionId),
      }));
      if (target) {
        showToast(`Deleted playlist "${target.name}"`);
      }
    },
    [showToast, updateSave]
  );

  const handleChangeGameNote = useCallback(
    (gameId: GameId, note: string) => {
      updateSave((prev) => {
        const nextNotes = { ...(prev.gameNotes ?? {}) };
        if (note.trim().length === 0) {
          delete nextNotes[gameId];
        } else {
          nextNotes[gameId] = note.slice(0, 1200);
        }
        return { ...prev, gameNotes: nextNotes };
      });
    },
    [updateSave]
  );

  const handleOpenContextMenu = useCallback((game: GameMeta, x: number, y: number) => {
    soundFx.uiOpen();
    setContextMenu({ game, x, y });
  }, []);

  const handleInspectGame = useCallback((game: GameMeta, focusSection?: 'notes' | 'goal') => {
    setContextMenu(null);
    setInspectorFocusSection(focusSection ?? null);
    setInspectedGame(game);
  }, []);

  const handleTogglePin = useCallback(
    (gameId: GameId) => {
      const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Game';
      const currentPinned = saveRef.current.pinnedGames ?? [];
      const res = togglePinnedGame(currentPinned, gameId, MAX_PINNED_GAMES);
      if (res.action === 'limit') {
        soundFx.uiReset();
        showToast(`Max ${MAX_PINNED_GAMES} pinned games — unpin one first`);
        return;
      }
      const isNowPinned = res.action === 'pinned';
      soundFx.uiFavorite(isNowPinned);
      updateSave((prev) => ({
        ...prev,
        pinnedGames: togglePinnedGame(prev.pinnedGames ?? [], gameId, MAX_PINNED_GAMES).pinned,
      }));
      showToast(isNowPinned ? `Pinned "${gameTitle}" to top of library` : `Unpinned "${gameTitle}"`);
    },
    [showToast, updateSave]
  );

  const handleToggleQueue = useCallback(
    (gameId: GameId) => {
      const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Game';
      const currentQueue = saveRef.current.playQueue ?? [];
      const res = togglePlayQueueGame(currentQueue, gameId, MAX_PLAY_QUEUE);
      if (res.action === 'limit') {
        soundFx.uiReset();
        showToast(`Play Queue is full (${MAX_PLAY_QUEUE} max)`);
        return;
      }
      const isNowQueued = res.action === 'added';
      soundFx.uiToggle(isNowQueued);
      updateSave((prev) => ({
        ...prev,
        playQueue: togglePlayQueueGame(prev.playQueue ?? [], gameId, MAX_PLAY_QUEUE).queue,
      }));
      showToast(isNowQueued ? `Added "${gameTitle}" to Up Next Queue` : `Removed "${gameTitle}" from Queue`);
    },
    [showToast, updateSave]
  );

  const handlePromoteQueuedGame = useCallback(
    (gameId: GameId) => {
      const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Game';
      updateSave((prev) => ({
        ...prev,
        playQueue: promoteQueuedGameToFront(prev.playQueue ?? [], gameId),
      }));
      showToast(`"${gameTitle}" moved to front of Queue`);
    },
    [showToast, updateSave]
  );

  const handleClearPlayQueue = useCallback(() => {
    updateSave((prev) => ({
      ...prev,
      playQueue: [],
    }));
    showToast('Cleared Up Next Play Queue');
  }, [showToast, updateSave]);

  const handleFeatureInSpotlight = useCallback(
    (game: GameMeta) => {
      soundFx.uiNav();
      setSpotlightGameId(game.id);
      if (activeNav !== 'games') {
        setActiveNav('games');
      }
      if (searchQuery) setSearchQuery('');
      if (category !== 'All') setCategory('All');
      if (!saveRef.current.preferences.showSpotlight) {
        updateSave((prev) => ({
          ...prev,
          preferences: {
            ...prev.preferences,
            showSpotlight: true,
          },
        }));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`Featured "${game.title}" in Spotlight`);
    },
    [activeNav, category, searchQuery, showToast, updateSave]
  );

  const handleCreateCollectionWithGame = useCallback(
    (name: string, gameId: GameId): { ok: boolean; error?: string } => {
      const now = Date.now();
      const current = saveRef.current.collections ?? [];
      const res = createCollection(current, name, [gameId], now);
      if (!res.created) {
        return { ok: false, error: res.error };
      }
      updateSave((prev) => ({
        ...prev,
        collections: createCollection(prev.collections ?? [], name, [gameId], now).collections,
      }));
      const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'game';
      showToast(`Created "${res.created.name}" with ${gameTitle}`);
      return { ok: true };
    },
    [showToast, updateSave]
  );

  const handleSetGameGoal = useCallback(
    (gameId: GameId, goal: number | null) => {
      const gameTitle = GAMES_CATALOG.find((g) => g.id === gameId)?.title ?? 'Game';
      updateSave((prev) => {
        const nextGoals = { ...(prev.gameGoals ?? {}) };
        if (goal === null) {
          delete nextGoals[gameId];
        } else {
          nextGoals[gameId] = goal;
        }
        return { ...prev, gameGoals: nextGoals };
      });
      showToast(
        goal === null
          ? `Cleared personal goal for ${gameTitle}`
          : `Personal goal set: ${goal.toLocaleString()} pts in ${gameTitle}`
      );
    },
    [showToast, updateSave]
  );

  const handleCopyStatsCard = useCallback(
    (game: GameMeta) => {
      const latest = saveRef.current;
      const clearedCount = SKILL_BOUNTIES.filter(
        (b) => b.gameId === game.id && latest.completedBounties.includes(b.id)
      ).length;
      const cardText = buildGameStatsClipboardCard(game, latest, clearedCount);
      soundFx.uiCopy();
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(cardText).catch(() => {});
      }
      showToast(`Copied ${game.title} stats card!`);
    },
    [showToast]
  );

  const handleResetGameRecord = useCallback(
    (game: GameMeta) => {
      updateSave((prev) => resetSingleGameRecord(prev, game.id));
      showToast(`Reset saved record for ${game.title}`);
    },
    [showToast, updateSave]
  );

  const openDataSettings = useCallback(() => {
    soundFx.uiNav();
    setSettingsInitialTab('data');
    setActiveNav('settings');
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    if (activeNav !== 'settings' && settingsInitialTab !== 'all') {
      setSettingsInitialTab('all');
    }
  }, [activeNav, settingsInitialTab]);

  const handleLinkComputerFile = useCallback(async () => {
    soundFx.uiClick();
    const handle = await pickComputerBackupFile(saveRef.current.username);
    if (!handle) return;
    const latest = saveRef.current;
    const wrote = await writeComputerBackupFile(handle, latest);
    if (wrote) {
      lastFileWrittenFpRef.current = computeLocalSaveFingerprint(latest);
      setBackupFileHandle(handle);
      soundFx.uiCopy();
      showToast(`Auto-save linked to ${handle.name}`);
    } else {
      showToast('Could not write to selected file');
    }
  }, [showToast]);

  const handleUnlinkComputerFile = useCallback(() => {
    soundFx.uiClose();
    setBackupFileHandle(null);
    lastFileWrittenFpRef.current = null;
    showToast('Unlinked computer backup file (browser auto-save still active)');
  }, [showToast]);

  const handleApplySaveCode = useCallback(
    (code: string): { ok: boolean; message: string } => {
      const decoded = decodeSaveCode(code);
      if (!decoded) {
        soundFx.uiReset();
        return { ok: false, message: 'Invalid Save Code. Codes start with RJ1-...' };
      }
      const merged = mergeHubSaves(decoded, saveRef.current);
      lastCelebratedLevelRef.current = computeLevelFromXp(merged.xp).level;
      updateSave(merged);
      soundFx.uiCopy();
      const lvl = computeLevelFromXp(merged.xp).level;
      showToast(`Restored ${merged.username} · Level ${lvl}`);
      return {
        ok: true,
        message: `Restored & merged ${merged.username} (Level ${lvl}, ${merged.xp.toLocaleString()} XP).`,
      };
    },
    [showToast, updateSave]
  );

  const handleThemeChange = (theme: HubTheme) => {
    if (saveRef.current.theme === theme) return;
    soundFx.uiNav();
    updateSave((prev) => ({ ...prev, theme }));
  };

  const handleUpdatePreferences = useCallback(
    (patch: Partial<HubPreferences>) => {
      if (patch.uiVolume !== undefined) {
        soundFx.uiVolume = patch.uiVolume;
      }
      if (patch.hoverSounds !== undefined) {
        soundFx.hoverSoundsEnabled = patch.hoverSounds;
      }
      if (patch.defaultSortMode !== undefined) {
        setSortMode(patch.defaultSortMode);
      }
      updateSave((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ...patch,
        },
      }));
    },
    [updateSave]
  );

  const handleResetPreferences = useCallback(() => {
    const defaults = createDefaultPreferences();
    soundFx.uiVolume = defaults.uiVolume;
    soundFx.hoverSoundsEnabled = defaults.hoverSounds;
    soundFx.uiReset();
    setSortMode(defaults.defaultSortMode);
    updateSave((prev) => ({
      ...prev,
      preferences: defaults,
    }));
    showToast('Preferences reset to defaults');
  }, [showToast, updateSave]);

  const handleSelectCloakPreset = useCallback(
    (presetId: string) => {
      soundFx.uiClick();
      updateSave((prev) => ({ ...prev, cloakPresetId: presetId }));
      showToast('Tab cloak updated');
    },
    [showToast, updateSave]
  );

  const handleChangePanicKey = useCallback(
    (key: string) => {
      updateSave((prev) => ({ ...prev, panicKey: key }));
      showToast(`Panic key set to ${formatPanicKeyBadge(key)}`);
    },
    [showToast, updateSave]
  );

  const handleExportSave = () => {
    soundFx.uiCopy();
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
          soundFx.uiReset();
          setImportFeedback('Invalid save file format.');
          return;
        }
        lastCelebratedLevelRef.current = computeLevelFromXp(valid.xp).level;
        updateSave(valid);
        soundFx.uiCopy();
        setImportFeedback(`Restored save for ${valid.username} (XP: ${valid.xp}).`);
        showToast('Save imported successfully');
      } catch {
        soundFx.uiReset();
        setImportFeedback('Could not read JSON save file.');
      }
    };
    reader.readAsText(file);
  };

  const handleRecordReaction = (ms: number) => {
    updateSave((prev) => {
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

      const updatedSave: HubSaveData = {
        ...candidate,
        xp: nextXp,
        unlockedAchievements: [...candidate.unlockedAchievements, ...newlyUnlocked],
        completedBounties: [...candidate.completedBounties, ...newBounties.map((b) => b.id)],
      };

      const rankUp = detectRankUpEvent(prev.xp, nextXp, 'F1 Reflex Tester');
      if (!prev.quietLeveling) {
        if (rankUp) {
          triggerRankUpIfReached(prev.xp, nextXp, `F1 Reflex (${ms}ms)`);
        }

        if (newBounties.length > 0 || newlyUnlocked.length > 0) {
          if (!rankUp) soundFx.achievement();
          showToast(`F1 Reflex ${ms}ms · +${totalXp} XP!`);
        } else if (xpGained > 0) {
          if (!rankUp) soundFx.coinEarned();
          showToast(
            isNewBest
              ? `New Best Reflex (${ms}ms) · +${xpGained} XP`
              : `Fast Reflex (${ms}ms) · +${xpGained} XP`
          );
        } else {
          showToast(`${ms}ms — beat 350ms to earn Reflex XP`);
        }
      }

      return updatedSave;
    });
  };

  const openTool = useCallback((tool: ToolId, arenaMode?: 'reflex' | 'cps' | 'aim') => {
    soundFx.uiNav();
    if (arenaMode) {
      setToolsArenaMode(arenaMode);
    }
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
        <FavoritesCollectionsView
          allGames={GAMES_CATALOG}
          filteredFavorites={filteredGames}
          favoriteIds={save.favorites}
          pinnedGameIds={save.pinnedGames ?? []}
          playQueueIds={save.playQueue ?? []}
          maxPinnedGames={MAX_PINNED_GAMES}
          maxPlayQueue={MAX_PLAY_QUEUE}
          collections={save.collections ?? []}
          highScores={save.highScores}
          gamePlaySeconds={save.gamePlaySeconds}
          gameLevels={save.gameLevels}
          gridDensity={save.preferences.gridDensity}
          genreTabsNode={renderGenreTabs()}
          onPlayGame={launchGame}
          onInspectGame={handleInspectGame}
          onContextMenuGame={handleOpenContextMenu}
          onShuffleGames={(pool) => {
            const pick = pickNextRandomGame(pool, lastRandomGameIdRef.current);
            if (!pick) return;
            lastRandomGameIdRef.current = pick.id;
            launchGame(pick, false);
          }}
          onToggleFavorite={toggleFavorite}
          onTogglePin={handleTogglePin}
          onToggleQueue={handleToggleQueue}
          onPromoteQueuedGame={handlePromoteQueuedGame}
          onClearPlayQueue={handleClearPlayQueue}
          onBrowseAll={() => {
            soundFx.uiNav();
            setSearchQuery('');
            setCategory('All');
            setActiveNav('games');
          }}
          onCreateCollection={handleCreateCollection}
          onToggleGameInCollection={handleToggleGameInCollection}
          onDeleteCollection={handleDeleteCollection}
        />
      )}

      {activeNav === 'stealth' && (
        <StealthCenter
          activePresetId={save.cloakPresetId}
          panicKey={save.panicKey}
          onSelectPreset={handleSelectCloakPreset}
          onChangePanicKey={handleChangePanicKey}
          onActivateStealth={activateStealth}
        />
      )}

      {activeNav === 'tools' && (
        <ToolsSuite
          initialTool={selectedTool}
          initialArenaMode={toolsArenaMode}
          notesText={save.notesText}
          bestReactionMs={save.bestReactionMs}
          bestCps={save.bestCps ?? null}
          bestAimScore={save.bestAimScore ?? null}
          bestWpm={save.bestWpm ?? null}
          soundEnabled={save.soundEnabled}
          onEnableSound={() => {
            if (!save.soundEnabled) toggleSound();
          }}
          onNotesChange={(text) => updateSave((prev) => ({ ...prev, notesText: text }))}
          onRecordReaction={handleRecordReaction}
          onRecordCps={handleRecordCps}
          onRecordAim={handleRecordAim}
          onRecordTyping={handleRecordTyping}
          onOpenStealth={() => setActiveNav('stealth')}
          onActivateStealth={activateStealth}
          onLaunchRandom={launchRandomGame}
        />
      )}

      {activeNav === 'profile' && (
        <ProfileView
          save={save}
          storagePersisted={storagePersisted}
          linkedFileName={backupFileHandle?.name ?? null}
          onUpdateUsername={(name) => {
            const cleaned = name.trim().slice(0, 24);
            if (!cleaned) return;
            updateSave((prev) => ({ ...prev, username: cleaned }));
            showToast(`Handle updated to ${cleaned}`);
          }}
          onClaimDailyBonus={handleClaimDailyBonus}
          onClaimDailyQuest={handleClaimDailyQuest}
          onClaimDailySweep={handleClaimDailySweep}
          onPlayGame={launchGame}
          onOpenReflexTool={() => openTool('reaction')}
          onOpenDataSettings={openDataSettings}
        />
      )}

      {activeNav === 'settings' && (
        <SettingsSection
          save={save}
          initialTab={settingsInitialTab}
          storagePersisted={storagePersisted}
          linkedFileName={backupFileHandle?.name ?? null}
          fileBackupSupported={fileBackupSupported}
          onLinkComputerFile={handleLinkComputerFile}
          onUnlinkComputerFile={handleUnlinkComputerFile}
          onChangeTheme={handleThemeChange}
          onUpdatePreferences={handleUpdatePreferences}
          onOpenStealth={() => {
            soundFx.uiNav();
            setActiveNav('stealth');
          }}
          onResetPreferences={handleResetPreferences}
          onToggleQuietLeveling={handleToggleQuietLeveling}
          onToggleSound={toggleSound}
          onSelectCloakPreset={handleSelectCloakPreset}
          onChangePanicKey={handleChangePanicKey}
          onExportSave={handleExportSave}
          onImportSaveFile={handleImportSaveFile}
          onApplySaveCode={handleApplySaveCode}
          onResetAll={() => {
            const fresh = createDefaultSave();
            lastCelebratedLevelRef.current = computeLevelFromXp(fresh.xp).level;
            setRecentRankUp(null);
            setSortMode(fresh.preferences.defaultSortMode);
            soundFx.enabled = fresh.soundEnabled;
            soundFx.uiVolume = fresh.preferences.uiVolume;
            soundFx.hoverSoundsEnabled = fresh.preferences.hoverSounds;
            soundFx.uiReset();
            updateSave(fresh);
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
          onClick={closeMobileMenu}
        >
          <div
            className="w-72 bg-[#09090c] border-r border-white/10 p-4 flex flex-col gap-3.5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandEmblem size={38} className="rounded-xl" />
                <BrandWordmark compact />
              </div>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation menu"
                className="p-2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!save.quietLeveling && (
              <button
                type="button"
                onClick={() => {
                  soundFx.uiNav();
                  setActiveNav('profile');
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-2xl hub-card-glass border-white/[0.1] p-3 text-left space-y-2 hover:border-[var(--hub-accent-border)] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <RankBadge tier={rankTier} level={levelInfo.level} size="xs" />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-white truncate">
                        {save.username}
                      </div>
                      <div className="text-[10.5px] text-zinc-400 truncate">
                        {rankTier.title}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num text-xs font-extrabold text-[var(--hub-accent-bright)] shrink-0">
                    LVL {levelInfo.level}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-black/80 overflow-hidden ring-1 ring-white/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${levelInfo.progressPercent > 0 ? Math.max(8, levelInfo.progressPercent) : 0}%`,
                      background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                    }}
                  />
                </div>
              </button>
            )}

            <nav className="space-y-1">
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
                      soundFx.uiNav();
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

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={openDailyQuests}
                className="py-2 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-amber-300" />
                Quests
              </button>
              <button
                type="button"
                onClick={openMysteryWheel}
                className="py-2 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                Spin Wheel
              </button>
            </div>

            <div className="mt-auto space-y-2 pt-2">
              <button
                type="button"
                onClick={toggleSound}
                className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-zinc-200 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--hub-accent-bright)]" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
                {save.soundEnabled ? 'Sound: On' : 'Sound: Muted'}
              </button>
              <button
                type="button"
                onClick={openDataSettings}
                className="w-full py-2.5 rounded-xl border bg-emerald-500/12 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/20 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <HardDrive className="w-4 h-4" />
                Auto-Save &amp; Backup
              </button>
              <button
                type="button"
                onClick={activateStealth}
                className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-[rgba(var(--hub-accent-glow),0.2)] border border-white/10 text-[var(--hub-accent-bright)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <EyeOff className="w-4 h-4" />
                Stealth Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {activeGame && (
        <GameTheater
          game={activeGame}
          allGames={GAMES_CATALOG}
          highScores={save.highScores}
          gameLevels={save.gameLevels}
          gamePlaySeconds={save.gamePlaySeconds}
          recentPlays={save.recentPlays}
          dailyQuests={save.dailyQuests}
          panicKey={save.panicKey}
          saved2048={save.saved2048}
          ovoSaveSnapshot={save.ovoSaveSnapshot}
          playerXp={save.xp}
          bestScore={save.highScores[activeGame.id] ?? 0}
          isFavorite={save.favorites.includes(activeGame.id)}
          soundEnabled={save.soundEnabled}
          stealthActive={stealthActive}
          quietLeveling={save.quietLeveling}
          cornerDockAutoHide={save.preferences.cornerDockAutoHide}
          recentRankUp={recentRankUp}
          autostart={autoStartGame}
          onSwitchGame={(nextGame) => launchGame(nextGame, false)}
          onToggleFavorite={() => toggleFavorite(activeGame.id)}
          onToggleSound={toggleSound}
          onActivateStealth={activateStealth}
          onEarnLiveXp={handleEarnLiveXp}
          onCheckLiveBounties={handleCheckLiveBounties}
          onClaimDailyQuest={handleClaimDailyQuest}
          onClaimDailySweep={handleClaimDailySweep}
          onSessionComplete={handleSessionComplete}
          onRecordPlayTime={handleRecordPlayTime}
          onLevelProgress={handleLevelProgress}
          onSave2048={handleSave2048}
          onSaveOvoSnapshot={handleSaveOvoSnapshot}
          gameNote={save.gameNotes?.[activeGame.id] ?? ''}
          onChangeGameNote={handleChangeGameNote}
          currentAccent={save.preferences.accent}
          onChangeAccent={(accent) => handleUpdatePreferences({ accent })}
          onClose={() => {
            setActiveGame(null);
            setAutoStartGame(false);
          }}
        />
      )}

      <DailyQuestsPanel
        dailyQuests={save.dailyQuests}
        variant="modal"
        open={questsModalOpen}
        onClose={() => setQuestsModalOpen(false)}
        onClaimQuest={handleClaimDailyQuest}
        onClaimSweep={handleClaimDailySweep}
      />

      <MysteryWheelModal
        open={wheelModalOpen}
        catalog={GAMES_CATALOG}
        favorites={save.favorites}
        playedGameIds={playedGameIds}
        highScores={save.highScores}
        gamePlaySeconds={save.gamePlaySeconds}
        save={save}
        reducedMotion={save.preferences.reducedMotion}
        onClose={() => setWheelModalOpen(false)}
        onLaunchGame={(game) => launchGame(game, false)}
        onToggleFavorite={toggleFavorite}
        onInspectGame={setInspectedGame}
      />

      <GameContextMenu
        menu={contextMenu}
        catalog={GAMES_CATALOG}
        save={save}
        isSpotlighted={Boolean(contextMenu && contextMenu.game.id === spotlightGameId)}
        onClose={() => setContextMenu(null)}
        onPlay={(game) => launchGame(game, false)}
        onInspect={handleInspectGame}
        onFeatureInSpotlight={handleFeatureInSpotlight}
        onToggleFavorite={toggleFavorite}
        onTogglePin={handleTogglePin}
        onToggleQueue={handleToggleQueue}
        onToggleGameInCollection={handleToggleGameInCollection}
        onCreateCollectionWithGame={handleCreateCollectionWithGame}
        onSetGameGoal={handleSetGameGoal}
        onCopyStatsCard={handleCopyStatsCard}
        onResetGameRecord={handleResetGameRecord}
      />

      <GameInfoModal
        game={inspectedGame}
        catalog={GAMES_CATALOG}
        save={save}
        isSpotlighted={Boolean(inspectedGame && inspectedGame.id === spotlightGameId)}
        focusSection={inspectorFocusSection}
        onClose={() => {
          setInspectedGame(null);
          setInspectorFocusSection(null);
        }}
        onSelectGame={(nextGame) => {
          setInspectorFocusSection(null);
          setInspectedGame(nextGame);
        }}
        onPlay={(game) => launchGame(game, false)}
        onToggleFavorite={toggleFavorite}
        onTogglePin={handleTogglePin}
        onToggleQueue={handleToggleQueue}
        onFeatureInSpotlight={handleFeatureInSpotlight}
        onToggleGameInCollection={handleToggleGameInCollection}
        onCreateCollectionWithGame={handleCreateCollectionWithGame}
        onSetGameGoal={handleSetGameGoal}
        onCopyStatsCard={handleCopyStatsCard}
        onUpdateGameNote={handleChangeGameNote}
        onOpenFavorites={() => {
          soundFx.uiNav();
          setActiveNav('favorites');
        }}
      />

      <CommandPalette
        open={paletteOpen}
        highScores={save.highScores}
        gamePlaySeconds={save.gamePlaySeconds}
        recentPlays={save.recentPlays}
        currentAccent={save.preferences.accent}
        soundEnabled={save.soundEnabled}
        radioPlaying={radioSnap.playing}
        radioChannelTitle={SYNTH_CHANNELS.find((c) => c.id === radioSnap.mood)?.title ?? 'Night Drive'}
        onClose={() => setPaletteOpen(false)}
        onLaunchGame={(game) => launchGame(game)}
        onLaunchRandom={launchRandomGame}
        onOpenCalculator={() => openTool('calculator')}
        onOpenRadio={() => openTool('radio')}
        onToggleRadio={() => {
          if (!saveRef.current.soundEnabled) {
            showToast('Unmute hub sound to play Synth Radio');
            return;
          }
          ambientSynth.toggle();
          const snap = ambientSynth.getSnapshot();
          const chTitle =
            SYNTH_CHANNELS.find((c) => c.id === snap.mood)?.title ?? 'Synth Radio';
          showToast(snap.playing ? `Synth Radio · ${chTitle} ON` : 'Synth Radio paused');
        }}
        onOpenReflexCps={() => openTool('reaction', 'reflex')}
        onOpenAimTrainer={() => openTool('reaction', 'aim')}
        onOpenFavorites={() => {
          soundFx.uiNav();
          setActiveNav('favorites');
        }}
        onOpenProfile={() => {
          soundFx.uiNav();
          setActiveNav('profile');
        }}
        onOpenDailyQuests={openDailyQuests}
        onOpenMysteryWheel={openMysteryWheel}
        onOpenSettings={() => {
          soundFx.uiNav();
          setActiveNav('settings');
        }}
        onOpenShortcuts={openShortcutsModal}
        onCycleAccent={handleCycleAccent}
        onToggleSound={toggleSound}
        onActivateStealth={activateStealth}
      />

      <KeyboardShortcutsModal
        open={shortcutsModalOpen}
        panicKey={save.panicKey}
        onClose={() => setShortcutsModalOpen(false)}
      />

      {stealthActive && (
        <StudyCalculator
          disguiseMode
          panicKey={save.panicKey}
          onExitDisguise={exitStealth}
        />
      )}

      {toast && !stealthActive && (
        <div
          role="status"
          aria-live="polite"
          className="hub-toast-enter fixed bottom-6 left-1/2 z-50 inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-2xl hub-cabinet border-[var(--hub-accent-border)] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.95)]"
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
      { id: 'settings', label: 'Settings', icon: Settings },
    ];
    const deckActiveIndex = deckNavItems.findIndex((item) => item.id === activeNav);

    return (
      <div className="min-h-screen hub-arena-bg text-white flex relative">
        <aside className="hidden lg:flex w-[224px] shrink-0 flex-col border-r border-white/[0.09] bg-[#06060b]/92 backdrop-blur-2xl px-3.5 py-4 sticky top-0 h-screen shadow-[inset_-1px_0_0_rgba(255,255,255,0.03)]">
          <button
            type="button"
            onClick={() => {
              soundFx.uiNav();
              setActiveNav('games');
            }}
            className="flex items-center gap-3 pb-5 pl-0.5 cursor-pointer group text-left"
          >
            <BrandEmblem size={42} animated className="rounded-xl group-hover:scale-[1.03] transition-transform" />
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
                    if (!active) soundFx.uiNav();
                    setActiveNav(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 w-full h-[42px] flex items-center gap-3 px-3.5 rounded-xl text-sm font-bold transition-all active:scale-[0.97] cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[var(--hub-accent-bright)]'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={openPalette}
            className="w-full py-2.5 px-3.5 rounded-xl hub-card-glass hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-200 hover:text-white flex items-center justify-between transition-all cursor-pointer"
          >
            <span>Quick Launch</span>
            <span className="px-1.5 py-0.5 rounded hub-keycap font-mono-num text-[10px] text-[var(--hub-accent-bright)]">⌘K</span>
          </button>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="hub-console-topbar px-5 py-3 flex flex-wrap items-center gap-3 sticky top-0 z-20">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl hub-glass-btn text-zinc-200 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 min-w-[160px] max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={librarySearchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeNav !== 'games' && activeNav !== 'favorites') {
                    setActiveNav('games');
                  }
                }}
                placeholder="Search games... (/)"
                aria-label="Search games"
                className="w-full h-9 rounded-xl hub-recessed-well focus:border-[var(--hub-accent-border)] focus:ring-2 focus:ring-[var(--hub-accent)]/20 focus:outline-none pl-10 pr-10 text-sm text-white placeholder:text-zinc-500 transition-all"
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

            <button
              type="button"
              onClick={openPalette}
              aria-label="Open Quick Launcher (Ctrl+K)"
              className="ml-auto inline-flex items-center gap-2 h-9 px-3 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-semibold text-zinc-200 hover:text-white transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Command className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              <span className="hidden sm:inline">Quick Launcher</span>
              <span className="font-mono-num text-[10px] text-zinc-400">⌘K</span>
            </button>
          </header>

          <main className="flex-1 px-5 py-6 space-y-6 max-w-[1260px] w-full">
            <div key={activeNav} className="hub-view-enter">
              {activeNav === 'games' ? (
                <div className="space-y-6 pb-4">
                  {!searchQuery && category === 'All' && save.recentPlays.length > 0 && (
                    <ContinuePlayingStrip
                      catalog={GAMES_CATALOG}
                      recentPlays={save.recentPlays}
                      highScores={save.highScores}
                      gameLevels={save.gameLevels}
                      gamePlaySeconds={save.gamePlaySeconds}
                      onPlay={launchGame}
                      onContextMenuGame={handleOpenContextMenu}
                    />
                  )}
                  {(save.playQueue ?? []).length > 0 && (
                    <UpNextQueueBar
                      queueIds={save.playQueue ?? []}
                      catalog={GAMES_CATALOG}
                      onPlayNext={(game) => launchGame(game, false)}
                      onPromoteToFront={handlePromoteQueuedGame}
                      onRemoveFromQueue={handleToggleQueue}
                      onClearQueue={handleClearPlayQueue}
                      onContextMenuGame={handleOpenContextMenu}
                    />
                  )}
                  <section className="space-y-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-baseline gap-2.5">
                          <h1 className="font-display text-2xl sm:text-3xl text-white">
                            {searchQuery
                              ? `Results (${filteredGames.length})`
                              : category !== 'All'
                              ? `${category} Games`
                              : 'Game Library'}
                          </h1>
                          <span className="text-xs font-mono-num font-semibold text-zinc-400">
                            {filteredGames.length} playable
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        {renderGenreTabs()}
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            role="group"
                            aria-label="Filter by play status"
                            className="inline-flex items-center h-9 p-1 rounded-xl hub-recessed-well shrink-0"
                          >
                            {(
                              [
                                { id: 'all', label: 'All', count: playStatusCounts.all },
                                { id: 'played', label: 'Played', count: playStatusCounts.played },
                                { id: 'unplayed', label: 'Unplayed', count: playStatusCounts.unplayed },
                              ] as const
                            ).map((opt) => {
                              const active = playStatusFilter === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => {
                                    if (!active) soundFx.uiNav();
                                    setPlayStatusFilter(opt.id);
                                  }}
                                  className={`px-2.5 h-full rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                                    active
                                      ? 'hub-segment-active text-white'
                                      : 'text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                  {playStatusCounts.played > 0 && opt.id !== 'all' && (
                                    <span className="font-mono-num text-[10px] opacity-75">
                                      {opt.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          <div className="relative shrink-0">
                            <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                              value={sortMode}
                              onChange={(e) => {
                                soundFx.uiNav();
                                setSortMode(e.target.value as GameSortMode);
                              }}
                              aria-label="Sort games"
                              className="appearance-none h-9 rounded-xl hub-recessed-well hover:border-white/20 focus:border-[var(--hub-accent-border)] focus:outline-none pl-8 pr-7 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
                            >
                              <option value="featured" className="bg-[#0e0e14] text-white">Featured</option>
                              <option value="most-played" className="bg-[#0e0e14] text-white">Most Played</option>
                              <option value="top-score" className="bg-[#0e0e14] text-white">Top Score</option>
                              <option value="alphabetical" className="bg-[#0e0e14] text-white">A–Z</option>
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                          {(category !== 'All' || playStatusFilter !== 'all' || searchQuery.trim() !== '') && (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.uiClick();
                                setCategory('All');
                                setPlayStatusFilter('all');
                                setSearchQuery('');
                              }}
                              className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reset</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    {filteredGames.length === 0 ? (
                      <div className="rounded-3xl hub-card-glass p-12 text-center space-y-3">
                        <p className="font-display text-2xl uppercase text-white">
                          {searchQuery.trim()
                            ? `No games match "${searchQuery.trim()}"`
                            : playStatusFilter === 'played'
                            ? 'No played games here yet'
                            : playStatusFilter === 'unplayed'
                            ? 'You have played every game in this category'
                            : 'No games found'}
                        </p>
                        <p className="text-sm text-zinc-400">
                          {searchQuery.trim()
                            ? 'Try searching for Dirtillion, Shiesty, Drive Mad, Geometry Dash, OvO, Portal 2, or 2048.'
                            : 'Reset your filters to browse the full catalog.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.uiClick();
                            setSearchQuery('');
                            setCategory('All');
                            setPlayStatusFilter('all');
                          }}
                          className="px-5 py-2 rounded-xl hub-crimson-cta text-xs font-semibold cursor-pointer"
                        >
                          Show All Games
                        </button>
                      </div>
                    ) : (
                      <div className={getLibraryGridClasses(save.preferences.gridDensity, 'deck')}>
                        {filteredGames.map((game, idx) => (
                          <div
                            key={`deck-${category}-${playStatusFilter}-${sortMode}-${game.id}`}
                            className="hub-grid-slot"
                            style={{ animationDelay: `${Math.min(idx, 11) * 32}ms` }}
                          >
                            <GamePosterCard
                              game={game}
                              entranceIndex={idx}
                              isFavorite={save.favorites.includes(game.id)}
                              isPinned={(save.pinnedGames ?? []).includes(game.id)}
                              bestScore={save.highScores[game.id]}
                              playSeconds={save.gamePlaySeconds[game.id]}
                              levelBadge={formatGameLevelBadge(game.id, save.gameLevels[game.id])}
                              onPlay={launchGame}
                              onToggleFavorite={toggleFavorite}
                              onInspectGame={handleInspectGame}
                              onContextMenuGame={handleOpenContextMenu}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                renderSecondaryViews()
              )}
            </div>
          </main>
        </div>

        <aside className="hidden xl:flex w-[258px] shrink-0 flex-col justify-between border-l border-white/[0.09] bg-[#06060b]/92 backdrop-blur-2xl p-4 sticky top-0 h-screen shadow-[inset_1px_0_0_rgba(255,255,255,0.03)]">
          <div className="space-y-3.5">
            <button
              type="button"
              onClick={activateStealth}
              className="w-full py-3 px-4 rounded-xl hub-card-glass border-[var(--hub-accent-border)] text-[var(--hub-accent-bright)] hover:bg-[var(--hub-accent)] hover:border-transparent hover:text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <EyeOff className="w-4 h-4" />
              Stealth Mode
            </button>

            {!save.quietLeveling && (
            <button
              type="button"
              onClick={() => {
                soundFx.uiNav();
                setActiveNav('profile');
              }}
              className={`w-full rounded-xl hub-card-glass p-3.5 text-left space-y-2.5 hover:border-[var(--hub-accent-border)] transition-all cursor-pointer ${
                recentRankUp ? 'hub-rankup-flash border-[#ffb84d]/80' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <RankBadge tier={rankTier} level={levelInfo.level} size="xs" celebrating={Boolean(recentRankUp)} />
                  <span className="font-display text-sm text-white truncate">{save.username}</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-[var(--hub-accent-bright)] shrink-0">LVL {levelInfo.level}</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/80 overflow-hidden ring-1 ring-white/10">
                <div
                  className="relative h-full overflow-hidden"
                  style={{
                    width: `${levelInfo.progressPercent}%`,
                    background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                  }}
                >
                  <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-zinc-400">
                <span className="truncate">{rankTier.title}</span>
                <span className="shrink-0 text-zinc-300">
                  {save.unlockedAchievements.length}/{ACHIEVEMENTS.length} trophies
                </span>
              </div>
            </button>
            )}

            <div className="rounded-xl hub-card-glass border-[var(--hub-accent-border)] p-3 space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--hub-accent-bright)] flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Today’s Pick
                </span>
                {!save.quietLeveling && <span className="font-mono-num">+15 XP</span>}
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
              onClick={() => {
                soundFx.uiNav();
                setActiveNav('settings');
              }}
              className="w-full py-2.5 px-4 rounded-xl hub-card-glass text-zinc-200 hover:border-[var(--hub-accent-border)] hover:text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[var(--hub-accent-bright)]" />
              Settings
            </button>

            <div className="rounded-xl hub-card-glass p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-300">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>Auto-Saved</span>
                </span>
                <button
                  type="button"
                  onClick={openDataSettings}
                  className="text-[10px] font-mono-num text-zinc-400 hover:text-white cursor-pointer"
                >
                  Backup
                </button>
              </div>
              <p className="text-[11px] text-zinc-400 leading-snug">
                Saved automatically on this computer · no sign-in needed.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClick();
                    importInputRef.current?.click();
                  }}
                  className="py-1.5 rounded-lg bg-black/70 border border-white/10 hover:border-[var(--hub-accent-border)] text-[11px] font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                >
                  Import
                </button>
                <button
                  type="button"
                  onClick={handleExportSave}
                  className="py-1.5 rounded-lg bg-black/70 border border-white/10 hover:border-[var(--hub-accent-border)] text-[11px] font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                >
                  Export
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.07]">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={openPalette}
                aria-label="Open Quick Launcher (Ctrl+K)"
                className="w-8 h-8 rounded-lg hub-card-glass hover:border-[var(--hub-accent-border)] text-zinc-300 hover:text-[var(--hub-accent-bright)] flex items-center justify-center transition-all cursor-pointer"
              >
                <Command className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.uiNav();
                  setActiveNav('profile');
                }}
                aria-label="Open Achievements and Trophies"
                className="w-8 h-8 rounded-lg hub-card-glass hover:border-[var(--hub-accent-border)] text-zinc-300 hover:text-[var(--hub-accent-bright)] flex items-center justify-center transition-all cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={save.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                className="w-8 h-8 rounded-lg hub-card-glass hover:border-[var(--hub-accent-border)] text-zinc-300 hover:text-[var(--hub-accent-bright)] flex items-center justify-center transition-all cursor-pointer"
              >
                {save.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-zinc-500" />}
              </button>
            </div>
            <button
              type="button"
              onClick={activateStealth}
              className="h-8 px-2.5 rounded-lg hub-card-glass border-[var(--hub-accent-border)] hover:border-[var(--hub-accent-bright)] text-[var(--hub-accent-bright)] hover:text-white text-[11px] font-mono-num font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer"
            >
              PANIC [{formatPanicKeyBadge(save.panicKey)}]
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
    { id: 'favorites', label: 'My Lists' },
    { id: 'tools', label: 'Tools' },
    { id: 'profile', label: 'Profile' },
  ];

  const spotlightGame =
    GAMES_CATALOG.find((g) => g.id === spotlightGameId) ?? GAMES_CATALOG[0];
  const defaultFeaturedGames = GAMES_CATALOG.slice(0, 5);
  const spotlightFeaturedGames = defaultFeaturedGames.some((g) => g.id === spotlightGame.id)
    ? defaultFeaturedGames
    : [spotlightGame, ...defaultFeaturedGames.slice(0, 4)];

  return (
    <div className="min-h-screen hub-arena-bg text-white relative overflow-x-clip flex flex-col">
      {/* Consistent Full-Bleed Architectural Studio Backdrop (Never Swaps on Game Hover) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[560px] z-0 overflow-hidden select-none"
      >
        <img
          src={consoleBackdropUrl}
          alt=""
          draggable={false}
          className="w-full h-full object-cover object-center opacity-60 scale-105"
        />
        {/* Steady Studio Overhead Accent-Matched Atmospheric Glow */}
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{
            background:
              'radial-gradient(ellipse 68% 54% at 50% 0%, rgba(var(--hub-accent-glow), 0.17) 0%, rgba(var(--hub-accent-glow), 0.05) 38%, transparent 74%)',
          }}
        />
        {/* Subtle Ambient Rising Arena Motes */}
        {[
          { left: '12%', top: '76%', size: 4, dur: '9.5s', delay: '0s', bright: true },
          { left: '26%', top: '84%', size: 3, dur: '11s', delay: '2.1s', bright: false },
          { left: '44%', top: '72%', size: 3.5, dur: '8.5s', delay: '4.4s', bright: true },
          { left: '61%', top: '82%', size: 4, dur: '10.5s', delay: '1.3s', bright: false },
          { left: '78%', top: '78%', size: 3, dur: '9.2s', delay: '3.6s', bright: true },
          { left: '89%', top: '86%', size: 3.5, dur: '12s', delay: '5.2s', bright: false },
        ].map((mote, i) => (
          <span
            key={i}
            className="hub-ember-mote absolute rounded-full blur-[0.5px]"
            style={
              {
                left: mote.left,
                top: mote.top,
                width: mote.size,
                height: mote.size,
                backgroundColor: mote.bright ? 'var(--hub-accent-bright)' : 'var(--hub-accent)',
                boxShadow: '0 0 10px rgba(var(--hub-accent-glow), 0.85)',
                '--mote-dur': mote.dur,
                '--mote-delay': mote.delay,
              } as React.CSSProperties
            }
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-[#050508]/50 via-[#050508]/72 to-[#060609]" />
      </div>

      {/* Floating 3-Zone Glassmorphic Console Top Bar */}
      <header className="sticky top-0 z-30 hub-console-topbar">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-8 h-[64px] sm:h-[76px] flex lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Clean Modern Brand Lockup */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 justify-self-start min-w-0">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-lg bg-white/[0.06] text-zinc-200 hover:text-white cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.uiClick();
                setActiveNav('games');
                setCategory('All');
                setPlayStatusFilter('all');
                setSearchQuery('');
              }}
              aria-label="RacerJay's Gaming Hub Home"
              className="flex items-center py-1 pr-2 rounded-xl cursor-pointer shrink-0 whitespace-nowrap group text-left"
            >
              <BrandWordmark />
            </button>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation Links with Gliding Ember Underline */}
          <nav
            ref={topNavRef}
            aria-label="Main navigation"
            className="relative hidden md:flex items-center justify-center gap-4 xl:gap-5 h-full justify-self-center"
          >
            {navGlider.ready && (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-8 transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-55"
                  style={{
                    width: `${navGlider.width + 16}px`,
                    transform: `translateX(${navGlider.left - 8}px)`,
                    background:
                      'radial-gradient(ellipse 65% 85% at 50% 100%, rgba(var(--hub-accent-glow), 0.34), transparent 72%)',
                  }}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${navGlider.width}px`,
                    transform: `translateX(${navGlider.left}px)`,
                    background:
                      'linear-gradient(90deg, var(--hub-red), var(--hub-accent), var(--hub-accent-bright))',
                    boxShadow: '0 0 14px rgba(var(--hub-accent-glow), 0.9)',
                  }}
                />
              </>
            )}
            {topNavLinks.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    topNavBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    if (!active) soundFx.uiNav();
                    setActiveNav(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full inline-flex items-center text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact Utility Cluster (Search, Level, Sound, Settings, Stealth) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-self-end">
            <button
              type="button"
              onClick={openPalette}
              aria-label="Search games"
              title="Quick Launcher (Ctrl+K)"
              className="flex items-center justify-center gap-2 w-8 h-8 sm:w-9 sm:h-9 xl:w-auto xl:px-3 rounded-xl hub-glass-btn text-zinc-200 hover:text-white cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline font-mono-num text-[11px] font-semibold text-zinc-400">
                ⌘K
              </span>
            </button>

            {!save.quietLeveling && (
            <div className="relative hidden sm:flex items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (activeNav !== 'profile') soundFx.uiNav();
                  setActiveNav('profile');
                }}
                title={`${rankTier.title} · ${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1}`}
                aria-label={`Open Profile (${save.username}, Level ${levelInfo.level} ${rankTier.title})`}
                className={`group flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-xl transition-all cursor-pointer shrink-0 ${
                  recentRankUp
                    ? 'hub-rankup-flash bg-[#161015] border border-[#ffb84d]/80'
                    : 'hub-glass-btn hover:border-[#fde047]/65'
                }`}
              >
                <RankBadge
                  tier={recentRankUp ? recentRankUp.rankTier : rankTier}
                  level={recentRankUp ? recentRankUp.newLevel : levelInfo.level}
                  size="xs"
                  celebrating={Boolean(recentRankUp)}
                  className="transition-transform duration-200 group-hover:scale-110"
                />
                <span
                  key={`top-lvl-${recentRankUp ? recentRankUp.newLevel : levelInfo.level}`}
                  className="hub-level-bump font-mono-num text-[11px] font-extrabold tracking-[0.04em] text-white whitespace-nowrap"
                >
                  LVL {recentRankUp ? recentRankUp.newLevel : levelInfo.level}
                </span>
                <span className="w-12 h-1.5 rounded-full bg-black/80 ring-1 ring-white/[0.1] overflow-hidden">
                  <span
                    className="relative block h-full rounded-full overflow-hidden transition-all duration-300"
                    style={{
                      width: `${levelInfo.progressPercent > 0 ? Math.max(10, levelInfo.progressPercent) : 0}%`,
                      background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                      boxShadow: `0 0 8px ${rankTier.accentTo}99`,
                    }}
                  >
                    <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
                  </span>
                </span>
              </button>

              {recentRankUp && !stealthActive && (
                <div
                  key={`top-rankup-${recentRankUp.timestamp}`}
                  role="status"
                  aria-live="polite"
                  className="hub-rankup-ribbon pointer-events-none absolute right-0 top-[calc(100%+10px)] z-50 flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-xl bg-[#0b0a12]/95 border border-[#ff9a3c]/65 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.95),0_0_26px_-8px_rgba(255,112,24,0.68)] backdrop-blur-md whitespace-nowrap"
                >
                  <RankBadge tier={recentRankUp.rankTier} level={recentRankUp.newLevel} size="xs" celebrating />
                  <span className="font-display font-extrabold text-[11px] tracking-[0.09em] uppercase text-[#ffc233]">
                    {recentRankUp.promotedRankTier ? 'Rank Up' : 'Level Up'}
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono-num text-[11px] font-bold text-white">
                    LVL {recentRankUp.newLevel}
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-[11px] font-semibold text-zinc-200">
                    {recentRankUp.newRankTitle}
                  </span>
                </div>
              )}
            </div>
            )}

            {radioSnap.playing && save.soundEnabled && (
              <div
                role="group"
                aria-label="Live Synth Radio controls"
                className="hidden sm:inline-flex items-center h-9 rounded-xl border border-[var(--hub-accent-border)] bg-[rgba(var(--hub-accent-glow),0.14)] overflow-hidden shrink-0"
              >
                <button
                  type="button"
                  onClick={() => openTool('radio')}
                  title={`Synth Radio: ${SYNTH_CHANNELS.find((c) => c.id === radioSnap.mood)?.title ?? 'Live'} — click to open Radio Deck`}
                  aria-label="Open Synth Radio Deck"
                  className="inline-flex items-center gap-1.5 h-full pl-2.5 pr-2 text-[var(--hub-accent-bright)] hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Radio className="w-3.5 h-3.5 animate-pulse shrink-0" />
                  <span className="hidden lg:inline">
                    {SYNTH_CHANNELS.find((c) => c.id === radioSnap.mood)?.title ?? 'Radio'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = SYNTH_CHANNELS.findIndex((c) => c.id === radioSnap.mood);
                    const nextChannel = SYNTH_CHANNELS[(idx + 1) % SYNTH_CHANNELS.length];
                    if (nextChannel) {
                      soundFx.uiNav();
                      ambientSynth.setMood(nextChannel.id);
                      showToast(`Synth Radio · ${nextChannel.title}`);
                    }
                  }}
                  title="Switch to next Synth Radio channel"
                  aria-label="Next Synth Radio channel"
                  className="w-7 h-full inline-flex items-center justify-center border-l border-white/10 text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <SkipForward className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClick();
                    ambientSynth.toggle();
                    showToast('Synth Radio paused');
                  }}
                  title="Pause Synth Radio (Shift+R)"
                  aria-label="Pause Synth Radio"
                  className="w-7 h-full inline-flex items-center justify-center border-l border-white/10 text-zinc-200 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <Pause className="w-3 h-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={!save.soundEnabled}
              title={save.soundEnabled ? 'Mute all hub & game audio' : 'Unmute hub & game audio'}
              aria-label={save.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className={`hidden sm:flex w-9 h-9 rounded-xl border items-center justify-center transition-all cursor-pointer shrink-0 ${
                save.soundEnabled
                  ? 'hub-glass-btn text-[var(--hub-accent-bright)] hover:text-white'
                  : 'border-rose-500/40 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
              }`}
            >
              {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeNav !== 'settings') soundFx.uiNav();
                setSettingsInitialTab('appearance');
                setActiveNav('settings');
              }}
              title="Settings, Backups & Stealth Cloak"
              aria-label="Settings"
              aria-current={activeNav === 'settings' ? 'page' : undefined}
              className={`hidden sm:flex w-9 h-9 rounded-xl border items-center justify-center transition-all cursor-pointer shrink-0 ${
                activeNav === 'settings'
                  ? 'border-[var(--hub-accent-border)] bg-[rgba(var(--hub-accent-glow),0.16)] text-white'
                  : 'hub-glass-btn text-zinc-300 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={activateStealth}
              title={`Instant Stealth (${formatPanicKeyBadge(save.panicKey)})`}
              aria-label="Activate Stealth Mode"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl hub-glass-btn text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Console Stage */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 pt-6 pb-16 relative z-10">
        <div key={activeNav} className="hub-view-enter">
          {activeNav === 'games' ? (
            <div className="space-y-6">
              {/* Dynamic Seamless Edge-to-Edge Cinematic Spotlight */}
              {!searchQuery && category === 'All' && save.preferences.showSpotlight && (
                <ConsoleSpotlight
                  game={spotlightGame}
                  featuredGames={spotlightFeaturedGames}
                  bestScore={save.highScores[spotlightGame.id]}
                  playSeconds={save.gamePlaySeconds[spotlightGame.id]}
                  isFavorite={save.favorites.includes(spotlightGame.id)}
                  autoCycleEnabled={save.preferences.autoCycleSpotlight && !save.preferences.reducedMotion}
                  onPlay={launchGame}
                  onToggleFavorite={toggleFavorite}
                  onLaunchRandom={openMysteryWheel}
                  onInspectGame={handleInspectGame}
                  onContextMenuGame={handleOpenContextMenu}
                  onSelectSpotlight={setSpotlightGameId}
                />
              )}

              {/* Live Racer Command Bar: Rank Progress, Next Skill Bounty & Daily Pick (hidden in Quiet Leveling) */}
              {!searchQuery && category === 'All' && !save.quietLeveling && (
                <RacerCommandStrip
                  save={save}
                  dailyPickGame={dailyPickGame}
                  onPlayGame={launchGame}
                  onOpenProfile={() => setActiveNav('profile')}
                  onOpenReflexTool={() => openTool('reaction')}
                  onOpenDailyQuests={openDailyQuests}
                  onClaimDailyBonus={handleClaimDailyBonus}
                />
              )}

              {/* Quick Resume Strip (Only Shown Once Player Has Recent Plays) */}
              {!searchQuery && category === 'All' && save.recentPlays.length > 0 && (
                <ContinuePlayingStrip
                  catalog={GAMES_CATALOG}
                  recentPlays={save.recentPlays}
                  highScores={save.highScores}
                  gameLevels={save.gameLevels}
                  gamePlaySeconds={save.gamePlaySeconds}
                  onPlay={launchGame}
                  onContextMenuGame={handleOpenContextMenu}
                />
              )}

              {/* Up Next Play Queue Bar (Only Shown When 1+ Games Are Queued) */}
              {(save.playQueue ?? []).length > 0 && (
                <UpNextQueueBar
                  queueIds={save.playQueue ?? []}
                  catalog={GAMES_CATALOG}
                  onPlayNext={(game) => launchGame(game, false)}
                  onPromoteToFront={handlePromoteQueuedGame}
                  onRemoveFromQueue={handleToggleQueue}
                  onClearQueue={handleClearPlayQueue}
                  onContextMenuGame={handleOpenContextMenu}
                />
              )}

              {/* Library Control Bar + Collector Grid */}
              <section className="space-y-6 pt-5 relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/[0.1] to-transparent"
                />

                {/* Clean 2-Tier Library Control Header */}
                <div className="space-y-3">
                  {/* Row 1: Section Title & Search */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-[-0.025em] text-white">
                        Game Library
                      </h2>
                      <span className="text-xs font-mono-num text-zinc-400">
                        {filteredGames.length} {filteredGames.length === 1 ? 'game' : 'games'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <div className="relative flex-1 min-w-[180px] sm:w-64">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={librarySearchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Filter library... (/)"
                          aria-label="Search games"
                          className="w-full h-9 rounded-xl hub-recessed-well backdrop-blur-md focus:border-[var(--hub-accent-border)] focus:ring-2 focus:ring-[var(--hub-accent)]/20 focus:outline-none pl-9 pr-14 text-sm text-white placeholder:text-zinc-500 transition-all"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {searchQuery ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.uiClick();
                                setSearchQuery('');
                              }}
                              aria-label="Clear search"
                              className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={openPalette}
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

                  {/* Row 2: Genre Tabs on Left, Status & Sort Controls on Right */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    {renderGenreTabs()}

                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="group"
                        aria-label="Filter by play status"
                        className="inline-flex items-center h-9 p-1 rounded-xl hub-recessed-well shrink-0"
                      >
                        {(
                          [
                            { id: 'all', label: 'All', count: playStatusCounts.all },
                            { id: 'played', label: 'Played', count: playStatusCounts.played },
                            { id: 'unplayed', label: 'Unplayed', count: playStatusCounts.unplayed },
                          ] as const
                        ).map((opt) => {
                          const active = playStatusFilter === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                if (!active) soundFx.uiNav();
                                setPlayStatusFilter(opt.id);
                              }}
                              className={`px-2.5 h-full rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                                active
                                  ? 'hub-segment-active text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {playStatusCounts.played > 0 && opt.id !== 'all' && (
                                <span className="font-mono-num text-[10px] opacity-75">
                                  {opt.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative shrink-0">
                        <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={sortMode}
                          onChange={(e) => {
                            soundFx.uiNav();
                            setSortMode(e.target.value as GameSortMode);
                          }}
                          aria-label="Sort games"
                          className="appearance-none h-9 rounded-xl hub-recessed-well hover:border-white/20 focus:border-[var(--hub-accent-border)] focus:outline-none pl-8 pr-7 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
                        >
                          <option value="featured" className="bg-[#0e0e14] text-white">Featured</option>
                          <option value="most-played" className="bg-[#0e0e14] text-white">Most Played</option>
                          <option value="top-score" className="bg-[#0e0e14] text-white">Top Score</option>
                          <option value="alphabetical" className="bg-[#0e0e14] text-white">A–Z</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      {(category !== 'All' || playStatusFilter !== 'all' || searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.uiClick();
                            setCategory('All');
                            setPlayStatusFilter('all');
                            setSearchQuery('');
                          }}
                          className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {filteredGames.length === 0 ? (
                  <div className="rounded-3xl hub-card-glass p-12 text-center space-y-3">
                    <p className="font-display text-2xl uppercase text-white">
                      {searchQuery.trim()
                        ? `No games match "${searchQuery.trim()}"`
                        : playStatusFilter === 'played'
                        ? 'No played games here yet'
                        : playStatusFilter === 'unplayed'
                        ? 'You have played every game in this category'
                        : 'No games found'}
                    </p>
                    <p className="text-sm text-zinc-400">
                      {searchQuery.trim()
                        ? 'Try searching for Dirtillion, Shiesty, Drive Mad, Geometry Dash, OvO, Portal 2, or 2048.'
                        : 'Reset your filters to browse the full catalog.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.uiClick();
                        setSearchQuery('');
                        setCategory('All');
                        setPlayStatusFilter('all');
                      }}
                      className="px-5 py-2 rounded-xl hub-crimson-cta text-xs font-semibold cursor-pointer"
                    >
                      Show All Games
                    </button>
                  </div>
                ) : (
                  <div className={getLibraryGridClasses(save.preferences.gridDensity, 'console')}>
                    {filteredGames.map((game, idx) => (
                      <div
                        key={`${category}-${playStatusFilter}-${sortMode}-${game.id}`}
                        className="hub-grid-slot"
                        style={{ animationDelay: `${Math.min(idx, 11) * 36}ms` }}
                      >
                        <GamePosterCard
                          game={game}
                          entranceIndex={idx}
                          isFavorite={save.favorites.includes(game.id)}
                          isPinned={(save.pinnedGames ?? []).includes(game.id)}
                          bestScore={save.highScores[game.id]}
                          playSeconds={save.gamePlaySeconds[game.id]}
                          levelBadge={formatGameLevelBadge(game.id, save.gameLevels[game.id])}
                          isSelected={false}
                          onPlay={launchGame}
                          onToggleFavorite={toggleFavorite}
                          onInspectGame={handleInspectGame}
                          onContextMenuGame={handleOpenContextMenu}
                        />
                      </div>
                    ))}
                    {!searchQuery &&
                      category === 'All' &&
                      playStatusFilter === 'all' &&
                      filteredGames.length % getLibraryGridColumnCount(save.preferences.gridDensity) !== 0 && (
                      <div
                        className="hub-grid-slot"
                        style={{ animationDelay: `${Math.min(filteredGames.length, 11) * 36}ms` }}
                      >
                        <MysterySpinCard
                          totalGames={GAMES_CATALOG.length}
                          onSpin={openMysteryWheel}
                        />
                      </div>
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
      <footer className="relative z-10 border-t border-white/[0.07] bg-black/45 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="hub-specular-line pointer-events-none absolute inset-x-16 top-0 h-[1px] opacity-45"
        />
        <div className="max-w-[1380px] mx-auto px-4 sm:px-8 py-4.5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          <div className="flex items-center gap-2.5">
            <BrandEmblem size={26} className="rounded-lg" />
            <span className="font-display font-extrabold text-sm tracking-[0.04em] uppercase">
              <span className="text-white">RACER</span>
              <span className="bg-gradient-to-r from-[#ff3b24] via-[#ff7518] to-[#ffc233] bg-clip-text text-transparent">
                JAY’S{' '}
              </span>
              <span className="text-zinc-400 font-bold text-xs tracking-[0.14em]">GAMING HUB</span>
            </span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span className="font-mono-num text-zinc-400">{GAMES_CATALOG.length} playable games</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={openPalette}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Quick Search (⌘K)
            </button>
            <button
              type="button"
              onClick={openShortcutsModal}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Shortcuts (?)
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.uiNav();
                setActiveNav('stealth');
              }}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Panic Key ({formatPanicKeyBadge(save.panicKey)})
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.uiNav();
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
