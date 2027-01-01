import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Gamepad2,
  Gift,
  Info,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  Radio,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Square,
  Star,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CornerDockAutoHideMode,
  DailyQuestProgressState,
  GameId,
  GameLevelProgress,
  GameMeta,
  HubAccentId,
  RecentPlayEntry,
  Saved2048State,
} from '../types';
import { ShiestyGame } from '../games/ShiestyGame';
import { DriveMadOriginalGame } from '../games/DriveMadOriginalGame';
import { DriveMadGame } from '../games/DriveMadGame';
import { GeometryDashGame } from '../games/GeometryDashGame';
import { SlopeGame } from '../games/SlopeGame';
import { OvoGame } from '../games/OvoGame';
import { Portal2Game } from '../games/Portal2Game';
import { Portal2SourceGame } from '../games/Portal2SourceGame';
import { ScritchyScratchyGame } from '../games/ScritchyScratchyGame';
import { DirtillionGame } from '../games/DirtillionGame';
import { NitroDriftGame } from '../games/NitroDriftGame';
import { RocketBounceGame } from '../games/RocketBounceGame';
import { JokerDeckGame } from '../games/JokerDeckGame';
import { PulseOrbitGame } from '../games/PulseOrbitGame';
import { MeteorDefenseGame } from '../games/MeteorDefenseGame';
import { ApexBreakerGame } from '../games/ApexBreakerGame';
import { TurboSnakeGame } from '../games/TurboSnakeGame';
import { Game2048Nitro } from '../games/Game2048Nitro';
import { ApexSurvivorGame } from '../games/ApexSurvivorGame';
import { StackRushGame } from '../games/StackRushGame';
import { BastionTdGame } from '../games/BastionTdGame';
import { BlockBlastGame } from '../games/BlockBlastGame';
import { StackGame } from '../games/StackGame';
import { computeLevelFromXp, formatGameLevelBadge } from '../utils/storage';
import { formatDurationExact, formatSessionClock } from '../utils/activityStats';
import { evaluateDailyQuests } from '../utils/dailyQuests';
import { filterAndOrderTheaterGames, getSimilarGames } from '../utils/hubCatalog';
import {
  ACTIVE_PLAY_INTERVAL_SECONDS,
  GAME_SCORE_RULES,
  NEW_BEST_XP_BONUS,
  computeSkillRunXp,
  evaluateActivePlayXpTick,
  evaluateLiveScoreMilestone,
  supportsActivePlayXp,
} from '../utils/progression';
import { getRankTier, LevelUpEvent } from '../utils/rankCelebration';
import { pickNextRandomGame } from '../utils/profileSummary';
import { ambientSynth, SYNTH_CHANNELS, SynthMoodId } from '../utils/ambientSynth';
import { HUB_ACCENT_PRESETS } from '../utils/preferences';
import { formatPanicKeyBadge } from '../utils/timerUtils';
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';
import { RankBadge } from './RankBadge';

interface GameTheaterProps {
  game: GameMeta;
  allGames: GameMeta[];
  highScores: Partial<Record<GameId, number>>;
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
  gamePlaySeconds?: Partial<Record<GameId, number>>;
  recentPlays?: RecentPlayEntry[];
  dailyQuests?: DailyQuestProgressState;
  panicKey?: string;
  saved2048?: Saved2048State | null;
  ovoSaveSnapshot?: Record<string, string> | null;
  playerXp: number;
  bestScore: number;
  isFavorite: boolean;
  soundEnabled: boolean;
  stealthActive: boolean;
  quietLeveling: boolean;
  cornerDockAutoHide?: CornerDockAutoHideMode;
  recentRankUp?: LevelUpEvent | null;
  autostart?: boolean;
  onSwitchGame: (game: GameMeta) => void;
  onToggleFavorite: () => void;
  onToggleSound: () => void;
  onActivateStealth: () => void;
  onEarnLiveXp: (amount: number, reason: string) => void;
  onCheckLiveBounties: (gameId: GameId, liveScore: number) => void;
  onClaimDailyQuest?: (questId: string) => void;
  onClaimDailySweep?: () => void;
  onLevelProgress: (gameId: GameId, patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  onSave2048: (state: Saved2048State | null) => void;
  onSaveOvoSnapshot: (snapshot: Record<string, string>) => void;
  onSessionComplete: (
    gameId: GameMeta['id'],
    finalScore: number,
    xpEarned: number,
    countSession?: boolean,
    sync?: boolean
  ) => void;
  onRecordPlayTime?: (deltaSeconds: number, gameId: GameId, options?: { sync?: boolean }) => void;
  gameNote?: string;
  onChangeGameNote?: (gameId: GameId, note: string) => void;
  currentAccent?: HubAccentId;
  onChangeAccent?: (accent: HubAccentId) => void;
  onClose: () => void;
}

export const GameTheater: React.FC<GameTheaterProps> = ({
  game,
  allGames,
  highScores,
  gameLevels,
  gamePlaySeconds = {},
  recentPlays = [],
  dailyQuests,
  panicKey = '`',
  saved2048 = null,
  ovoSaveSnapshot = null,
  playerXp,
  bestScore,
  isFavorite,
  soundEnabled,
  stealthActive,
  quietLeveling,
  cornerDockAutoHide = 'normal',
  recentRankUp = null,
  autostart = false,
  onSwitchGame,
  onToggleFavorite,
  onToggleSound,
  onActivateStealth,
  onEarnLiveXp,
  onCheckLiveBounties,
  onClaimDailyQuest,
  onClaimDailySweep,
  onLevelProgress,
  onSave2048,
  onSaveOvoSnapshot,
  onSessionComplete,
  onRecordPlayTime,
  gameNote = '',
  onChangeGameNote,
  currentAccent = 'ember',
  onChangeAccent,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const switcherInputRef = useRef<HTMLInputElement | null>(null);
  const [liveScore, setLiveScore] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [pitStopOpen, setPitStopOpen] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [forceAutostart, setForceAutostart] = useState(autostart);
  const [isNewBest, setIsNewBest] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Live Synth Radio Sync + Cinema Dim Focus Mode + Up Next Recommendations
  const [radioSnap, setRadioSnap] = useState(() => ambientSynth.getSnapshot());
  const [cinemaDim, setCinemaDim] = useState(false);

  useEffect(() => ambientSynth.subscribe(setRadioSnap), []);

  const upNextGames = useMemo(
    () => getSimilarGames(game, allGames, 3),
    [game, allGames]
  );

  // Skill-based live XP & score milestone state + Universal Active Play XP across all 18 games
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [xpBurst, setXpBurst] = useState<{ id: number; label: string } | null>(null);
  const autostartRef = useRef(autostart);
  autostartRef.current = autostart;

  const recordedRef = useRef(false);
  const lastRunEndAtRef = useRef(0);
  const maxSessionScoreRef = useRef(0);
  const sessionXpRef = useRef(0);
  const sessionSecondsRef = useRef(0);
  const baselineBestRef = useRef(bestScore);
  const celebratedBestRef = useRef(false);
  const claimedMilestoneStepsRef = useRef(0);
  const activeSecondsRef = useRef(0);
  const claimedActiveTicksRef = useRef(0);
  const earnXpRef = useRef(onEarnLiveXp);
  earnXpRef.current = onEarnLiveXp;
  const checkBountiesRef = useRef(onCheckLiveBounties);
  checkBountiesRef.current = onCheckLiveBounties;
  const quietLevelingRef = useRef(quietLeveling);
  quietLevelingRef.current = quietLeveling;
  const recordPlayTimeRef = useRef(onRecordPlayTime);
  recordPlayTimeRef.current = onRecordPlayTime;
  const sessionCompleteRef = useRef(onSessionComplete);
  sessionCompleteRef.current = onSessionComplete;
  const pendingPlaySecondsRef = useRef(0);
  const lastPlayClockAtRef = useRef<number | null>(null);
  const fractionalSecondCarryRef = useRef(0);

  const levelInfo = computeLevelFromXp(playerXp);
  const rankTier = getRankTier(levelInfo.level);
  const isScoredGame = GAME_SCORE_RULES[game.id]?.step !== null;
  const usesActivePlayXp = supportsActivePlayXp(game.id);
  const evaluatedQuests = useMemo(() => evaluateDailyQuests(dailyQuests), [dailyQuests]);
  const currentGameLevelBadge = formatGameLevelBadge(game.id, gameLevels[game.id]);
  const currentGamePlayCount =
    recentPlays.find((entry) => entry.gameId === game.id)?.playCount ?? 0;
  const totalGameSecondsWithPending =
    (gamePlaySeconds[game.id] ?? 0) + pendingPlaySecondsRef.current;

  useEffect(() => {
    setLiveScore(0);
    setSwitcherOpen(false);
    setPitStopOpen(false);
    setRunKey(0);
    setForceAutostart(autostartRef.current);
    setIsNewBest(false);
    setSessionSeconds(0);
    setSessionXpEarned(0);
    sessionXpRef.current = 0;
    sessionSecondsRef.current = 0;
    pendingPlaySecondsRef.current = 0;
    lastPlayClockAtRef.current = null;
    fractionalSecondCarryRef.current = 0;
    claimedMilestoneStepsRef.current = 0;
    activeSecondsRef.current = 0;
    claimedActiveTicksRef.current = 0;
    recordedRef.current = false;
    lastRunEndAtRef.current = 0;
    maxSessionScoreRef.current = 0;
    baselineBestRef.current = bestScore;
    celebratedBestRef.current = false;
    setIsFullscreen(Boolean(document.fullscreenElement));
    // Only reset session counters when switching to a different game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id]);

  const triggerLiveXp = useCallback((amount: number, reason: string, silentAudio = false) => {
    if (amount <= 0) return;
    sessionXpRef.current += amount;
    setSessionXpEarned((prev) => prev + amount);
    if (!quietLevelingRef.current) {
      setXpBurst({
        id: Date.now() + Math.random(),
        label: `+${amount} XP`,
      });
      if (!silentAudio) {
        soundFx.xpTick();
      }
    }
    earnXpRef.current(amount, reason);
  }, []);

  // Universal Active Play XP Ticker — runs reliably across ALL 18 games (native + WebGL + iframes)
  // whenever the game tab is visible and unpaused so leveling NEVER freezes at 0.
  useEffect(() => {
    if (!usesActivePlayXp) return;

    const interval = window.setInterval(() => {
      if (stealthActive || switcherOpen || pitStopOpen) return;
      if (document.visibilityState !== 'visible') return;

      activeSecondsRef.current += 1;
      const tick = evaluateActivePlayXpTick(
        activeSecondsRef.current,
        claimedActiveTicksRef.current,
        ACTIVE_PLAY_INTERVAL_SECONDS
      );
      if (tick.xpGained > 0) {
        claimedActiveTicksRef.current = tick.newClaimedTicks;
        triggerLiveXp(tick.xpGained, `${game.title} Play Bonus`);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [usesActivePlayXp, stealthActive, switcherOpen, pitStopOpen, game.title, triggerLiveXp]);

  // Universal active gameplay time tracker using wall-clock delta sampling so WebGL/WASM
  // frame drops never undercount seconds, flushing every 2s + synchronously on tab hide/close/reload.
  const isTimerPausedRef = useRef(false);
  isTimerPausedRef.current = stealthActive || switcherOpen || pitStopOpen;

  const sampleWallClockPlayTime = useCallback((allowHiddenSample = false) => {
    const paused =
      isTimerPausedRef.current || (!allowHiddenSample && document.visibilityState !== 'visible');
    if (paused) {
      lastPlayClockAtRef.current = null;
      return;
    }
    const now = Date.now();
    if (lastPlayClockAtRef.current === null) {
      lastPlayClockAtRef.current = now;
      return;
    }
    const elapsedSec = Math.min(15, Math.max(0, (now - lastPlayClockAtRef.current) / 1000));
    lastPlayClockAtRef.current = now;
    fractionalSecondCarryRef.current += elapsedSec;
    const wholeSeconds = Math.floor(fractionalSecondCarryRef.current);
    if (wholeSeconds > 0) {
      fractionalSecondCarryRef.current -= wholeSeconds;
      pendingPlaySecondsRef.current += wholeSeconds;
      sessionSecondsRef.current += wholeSeconds;
      setSessionSeconds(sessionSecondsRef.current);
    }
  }, []);

  const flushPendingPlayTime = useCallback(
    (targetGameId: GameId, sync = false) => {
      // Sample any elapsed wall-clock seconds right before flushing (e.g. during pagehide/beforeunload)
      sampleWallClockPlayTime(sync);
      const pending = pendingPlaySecondsRef.current;
      if (pending > 0) {
        pendingPlaySecondsRef.current = 0;
        recordPlayTimeRef.current?.(pending, targetGameId, sync ? { sync: true } : undefined);
      }
      if (!isScoredGame && !recordedRef.current && sessionSecondsRef.current >= 5) {
        recordedRef.current = true;
        sessionCompleteRef.current(targetGameId, 0, 0, true, sync);
      }
    },
    [isScoredGame, sampleWallClockPlayTime]
  );

  useEffect(() => {
    const activeGameId = game.id;
    const pausedNow = stealthActive || switcherOpen || pitStopOpen;
    if (pausedNow) {
      lastPlayClockAtRef.current = null;
    } else if (document.visibilityState === 'visible') {
      lastPlayClockAtRef.current = Date.now();
    }

    const flushAsync = () => flushPendingPlayTime(activeGameId, false);
    const flushSync = () => flushPendingPlayTime(activeGameId, true);

    const timer = window.setInterval(() => {
      if (stealthActive || switcherOpen || pitStopOpen || document.visibilityState !== 'visible') {
        lastPlayClockAtRef.current = null;
        return;
      }
      sampleWallClockPlayTime(false);

      // For unscored/sandbox games (WebGL & iframes), count the session automatically once
      // 5 active seconds are played so closing or refreshing the tab still logs the run.
      if (!isScoredGame && !recordedRef.current && sessionSecondsRef.current >= 5) {
        recordedRef.current = true;
        sessionCompleteRef.current(activeGameId, 0, 0, true, false);
      }

      if (pendingPlaySecondsRef.current >= 2) {
        flushAsync();
      }
    }, 500);

    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        flushSync();
        lastPlayClockAtRef.current = null;
      } else if (!isTimerPausedRef.current) {
        lastPlayClockAtRef.current = Date.now();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushSync);
    window.addEventListener('beforeunload', flushSync);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushSync);
      window.removeEventListener('beforeunload', flushSync);
      flushAsync();
    };
  }, [game.id, isScoredGame, stealthActive, switcherOpen, pitStopOpen, flushPendingPlayTime, sampleWallClockPlayTime]);

  useEffect(() => {
    if (!xpBurst) return;
    const t = window.setTimeout(() => setXpBurst(null), 1700);
    return () => window.clearTimeout(t);
  }, [xpBurst]);

  // Close switcher dropdown on outside click
  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [switcherOpen]);

  const handleScoreChange = (rawScore: number, options?: { isResume?: boolean }) => {
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.round(rawScore)) : 0;

    // Resumed board state (e.g., 2048 Nitro saved board): sync HUD and milestone floor
    // without re-awarding already earned milestones or counting an idle open as a new run.
    if (options?.isResume) {
      setLiveScore(score);
      const rule = GAME_SCORE_RULES[game.id];
      if (rule && rule.step && rule.step > 0) {
        claimedMilestoneStepsRef.current = Math.min(
          rule.maxStepsPerRun,
          Math.floor(score / rule.step)
        );
      }
      return;
    }

    const startingFreshRun =
      (score === 0 && (recordedRef.current || claimedMilestoneStepsRef.current > 0 || maxSessionScoreRef.current > 0)) ||
      (recordedRef.current && Date.now() - lastRunEndAtRef.current > 250);

    if (startingFreshRun) {
      recordedRef.current = false;
      maxSessionScoreRef.current = 0;
      claimedMilestoneStepsRef.current = 0;
      baselineBestRef.current = Math.max(baselineBestRef.current, bestScore);
      celebratedBestRef.current = false;
      setIsNewBest(false);
    }

    setLiveScore(score);
    if (score > maxSessionScoreRef.current) {
      maxSessionScoreRef.current = score;
    }

    // Evaluate live skill-based score milestones (0 score = 0 XP)
    const milestone = evaluateLiveScoreMilestone(game.id, score, claimedMilestoneStepsRef.current);
    if (milestone.xpGained > 0) {
      claimedMilestoneStepsRef.current = milestone.newClaimedSteps;
      triggerLiveXp(milestone.xpGained, `${score.toLocaleString()} pts milestone`);
    }

    // Beat an existing personal best -> instant +25 XP skill bonus
    if (
      score > 0 &&
      baselineBestRef.current > 0 &&
      score > baselineBestRef.current &&
      !celebratedBestRef.current
    ) {
      celebratedBestRef.current = true;
      setIsNewBest(true);
      if (!quietLevelingRef.current) {
        soundFx.newBest();
      }
      triggerLiveXp(NEW_BEST_XP_BONUS, 'New Personal Best!', true);
    }

    // Save high score immediately mid-run & auto-complete matching Skill Bounties
    if (score > 0) {
      checkBountiesRef.current(game.id, score);
    }
  };

  const handleRunEnd = (rawFinalScore: number) => {
    const safeFinal = Number.isFinite(rawFinalScore) ? Math.max(0, Math.round(rawFinalScore)) : 0;
    const runBestScore = Math.max(maxSessionScoreRef.current, safeFinal);
    if (runBestScore > liveScore) {
      setLiveScore(runBestScore);
    }

    if (
      runBestScore > 0 &&
      baselineBestRef.current > 0 &&
      runBestScore > baselineBestRef.current &&
      !celebratedBestRef.current
    ) {
      celebratedBestRef.current = true;
      setIsNewBest(true);
      if (!quietLevelingRef.current) {
        soundFx.newBest();
      }
      triggerLiveXp(NEW_BEST_XP_BONUS, 'New Personal Best!', true);
    }

    const bonusXp = computeSkillRunXp(game, runBestScore, true);
    if (bonusXp > 0) {
      setSessionXpEarned((prev) => prev + bonusXp);
      if (!quietLevelingRef.current) {
        setXpBurst({ id: Date.now(), label: `+${bonusXp} XP` });
      }
    }

    recordedRef.current = true;
    lastRunEndAtRef.current = Date.now();
    baselineBestRef.current = Math.max(baselineBestRef.current, bestScore, runBestScore);
    maxSessionScoreRef.current = 0;
    claimedMilestoneStepsRef.current = 0;

    onSessionComplete(game.id, runBestScore, bonusXp, runBestScore > 0 || bonusXp > 0);
  };

  const handleRestart = () => {
    soundFx.uiLaunch();
    if (!recordedRef.current && maxSessionScoreRef.current > 0) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      onSessionComplete(game.id, maxSessionScoreRef.current, xp, true);
    }
    if (game.id === 'nitro-2048') {
      onSave2048(null);
    }
    setLiveScore(0);
    setIsNewBest(false);
    recordedRef.current = false;
    lastRunEndAtRef.current = 0;
    maxSessionScoreRef.current = 0;
    claimedMilestoneStepsRef.current = 0;
    baselineBestRef.current = Math.max(baselineBestRef.current, bestScore);
    celebratedBestRef.current = false;
    setForceAutostart(true);
    setRunKey((k) => k + 1);
  };

  const handleSwitch = (target: GameMeta) => {
    setSwitcherOpen(false);
    if (target.id === game.id) {
      soundFx.uiClose();
      return;
    }
    flushPendingPlayTime(game.id, false);
    if (
      !recordedRef.current &&
      (maxSessionScoreRef.current > 0 ||
        sessionXpRef.current > 0 ||
        sessionSecondsRef.current >= 5)
    ) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      recordedRef.current = true;
      onSessionComplete(game.id, maxSessionScoreRef.current, xp, true);
    }
    onSwitchGame(target);
  };

  const getNativeFullscreenElement = useCallback((): Element | null => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      mozFullScreenElement?: Element | null;
      msFullscreenElement?: Element | null;
    };
    return (
      doc.fullscreenElement ??
      doc.webkitFullscreenElement ??
      doc.mozFullScreenElement ??
      doc.msFullscreenElement ??
      null
    );
  }, []);

  const exitFullscreenSafe = useCallback(() => {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore pointer lock exit errors
    }

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      mozFullScreenElement?: Element | null;
      msFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
      mozCancelFullScreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
    };

    try {
      if (doc.fullscreenElement && doc.exitFullscreen) {
        Promise.resolve(doc.exitFullscreen()).catch(() => {});
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
      } else if (doc.mozFullScreenElement && doc.mozCancelFullScreen) {
        Promise.resolve(doc.mozCancelFullScreen()).catch(() => {});
      } else if (doc.msFullscreenElement && doc.msExitFullscreen) {
        Promise.resolve(doc.msExitFullscreen()).catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }

    setIsNativeFullscreen(false);
    setIsFullscreen(false);
  }, []);

  const handleExit = () => {
    soundFx.uiClose();
    flushPendingPlayTime(game.id, false);
    if (
      !recordedRef.current &&
      (maxSessionScoreRef.current > 0 ||
        sessionXpRef.current > 0 ||
        sessionSecondsRef.current >= 5)
    ) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      recordedRef.current = true;
      onSessionComplete(game.id, maxSessionScoreRef.current, xp, true);
    }
    exitFullscreenSafe();
    onClose();
  };

  const requestNativeFullscreen = useCallback(() => {
    if (!stageRef.current) {
      setIsFullscreen(true);
      return;
    }
    const el = stageRef.current as HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
      mozRequestFullScreen?: () => Promise<void> | void;
      msRequestFullscreen?: () => Promise<void> | void;
    };

    const req =
      el.requestFullscreen?.() ??
      el.webkitRequestFullscreen?.() ??
      el.mozRequestFullScreen?.() ??
      el.msRequestFullscreen?.();

    if (req && typeof (req as Promise<void>).then === 'function') {
      (req as Promise<void>)
        .then(() => {
          setIsNativeFullscreen(true);
          setIsFullscreen(true);
        })
        .catch(() => {
          // If native Fullscreen API is blocked by an outer iframe, keep full-viewport mode active
          setIsFullscreen(true);
        });
    } else {
      setIsFullscreen(true);
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (getNativeFullscreenElement() || isFullscreen) {
      exitFullscreenSafe();
      return;
    }
    requestNativeFullscreen();
  }, [exitFullscreenSafe, getNativeFullscreenElement, isFullscreen, requestNativeFullscreen]);

  const toggleNativeFullscreen = useCallback(() => {
    if (getNativeFullscreenElement() || isFullscreen) {
      exitFullscreenSafe();
      return;
    }
    requestNativeFullscreen();
  }, [exitFullscreenSafe, getNativeFullscreenElement, isFullscreen, requestNativeFullscreen]);

  useEffect(() => {
    const onFs = () => {
      const active = Boolean(getNativeFullscreenElement());
      setIsNativeFullscreen(active);
      setIsFullscreen(active);
    };
    setIsNativeFullscreen(Boolean(getNativeFullscreenElement()));
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    document.addEventListener('mozfullscreenchange', onFs);
    document.addEventListener('MSFullscreenChange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      document.removeEventListener('mozfullscreenchange', onFs);
      document.removeEventListener('MSFullscreenChange', onFs);
    };
  }, [getNativeFullscreenElement]);

  // Exit fullscreen / pointer lock cleanly when Stealth Disguise activates mid-game
  useEffect(() => {
    if (stealthActive && (isFullscreen || getNativeFullscreenElement() || document.pointerLockElement)) {
      exitFullscreenSafe();
    }
  }, [stealthActive, isFullscreen, getNativeFullscreenElement, exitFullscreenSafe]);

  // Allow Escape (and ? for Pit-Stop Info + messages from embedded game iframes)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pitStopOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setPitStopOpen(false);
          return;
        }
        if (switcherOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setSwitcherOpen(false);
          return;
        }
        if (isFullscreen || getNativeFullscreenElement()) {
          exitFullscreenSafe();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (!isTyping && !stealthActive && e.key === '?') {
        e.preventDefault();
        setSwitcherOpen(false);
        setPitStopOpen((prev) => {
          const next = !prev;
          if (next) soundFx.uiOpen();
          else soundFx.uiClose();
          return next;
        });
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin && e.origin !== window.location.origin) return;
      const data = e.data as { type?: string } | null;
      if (data?.type === 'shiesty:exit-fullscreen') {
        exitFullscreenSafe();
      } else if (data?.type === 'gd:toggle-fullscreen') {
        toggleNativeFullscreen();
      } else if (data?.type === 'hub:toggle-pitstop' && !stealthActive) {
        setSwitcherOpen(false);
        setPitStopOpen((prev) => {
          const next = !prev;
          if (next) soundFx.uiOpen();
          else soundFx.uiClose();
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('message', onMessage);
    };
  }, [
    exitFullscreenSafe,
    getNativeFullscreenElement,
    isFullscreen,
    pitStopOpen,
    stealthActive,
    switcherOpen,
    toggleNativeFullscreen,
  ]);

  const switcherEntries = useMemo(
    () => filterAndOrderTheaterGames(allGames, recentPlays, switcherQuery, game.id),
    [allGames, recentPlays, switcherQuery, game.id]
  );

  useEffect(() => {
    if (switcherOpen) {
      const raf = window.requestAnimationFrame(() => {
        switcherInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setSwitcherQuery('');
  }, [switcherOpen]);

  const handleCurrentGameLevelProgress = useCallback(
    (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => {
      onLevelProgress(game.id, patch);
    },
    [game.id, onLevelProgress]
  );

  const sharedProps = {
    bestScore: Math.max(bestScore, liveScore),
    onScoreChange: handleScoreChange,
    onRunEnd: handleRunEnd,
    autostart: forceAutostart,
    isPausedExternally: stealthActive || switcherOpen || pitStopOpen,
    levelProgress: gameLevels[game.id] ?? null,
    onLevelProgress: handleCurrentGameLevelProgress,
  };

  const renderGame = () => {
    switch (game.id) {
      case 'shiesty':
        return (
          <ShiestyGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            cornerDockAutoHide={cornerDockAutoHide}
          />
        );
      case 'drive-mad-original':
        return (
          <DriveMadOriginalGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
          />
        );
      case 'drive-mad':
        return (
          <DriveMadGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            onEarnBonusXp={triggerLiveXp}
          />
        );
      case 'geometry-dash':
        return (
          <GeometryDashGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            isFullscreen={isFullscreen}
            isNativeFullscreen={isNativeFullscreen}
            soundEnabled={soundEnabled}
            onToggleFullscreen={toggleFullscreen}
            onToggleNativeFullscreen={toggleNativeFullscreen}
          />
        );
      case 'slope':
        return (
          <SlopeGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
          />
        );
      case 'ovo':
        return (
          <OvoGame
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            cornerDockAutoHide={cornerDockAutoHide}
            savedSnapshot={ovoSaveSnapshot}
            onSaveSnapshot={onSaveOvoSnapshot}
          />
        );
      case 'portal-2':
        return (
          <Portal2Game
            key={`${game.id}-${runKey}`}
            autostart={forceAutostart}
            isFullscreen={isFullscreen}
            savedProgress={gameLevels['portal-2']}
            onScoreUpdate={handleScoreChange}
            onGameOver={(finalScore) => handleRunEnd(finalScore)}
            onLevelProgress={handleCurrentGameLevelProgress}
          />
        );
      case 'portal-2-source':
        return (
          <Portal2SourceGame
            key={`${game.id}-${runKey}`}
            bestScore={Math.max(bestScore, liveScore)}
            onScoreChange={handleScoreChange}
            onRunEnd={handleRunEnd}
            isPausedExternally={stealthActive || switcherOpen || pitStopOpen}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            levelProgress={gameLevels['portal-2-source']}
            onLevelProgress={handleCurrentGameLevelProgress}
          />
        );
      case 'scritchy-scratchy':
        return (
          <ScritchyScratchyGame
            key={`${game.id}-${runKey}`}
            bestScore={Math.max(bestScore, liveScore)}
            onScoreChange={handleScoreChange}
            onRunEnd={handleRunEnd}
            isPausedExternally={stealthActive || switcherOpen || pitStopOpen}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            cornerDockAutoHide={cornerDockAutoHide}
            levelProgress={gameLevels['scritchy-scratchy']}
            onLevelProgress={handleCurrentGameLevelProgress}
          />
        );
      case 'dirtillion':
        return (
          <DirtillionGame
            key={`${game.id}-${runKey}`}
            bestScore={Math.max(bestScore, liveScore)}
            onScoreChange={handleScoreChange}
            onRunEnd={handleRunEnd}
            isPausedExternally={stealthActive || switcherOpen || pitStopOpen}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            cornerDockAutoHide={cornerDockAutoHide}
            levelProgress={gameLevels['dirtillion']}
            onLevelProgress={handleCurrentGameLevelProgress}
          />
        );
      case 'nitro-drift':
        return <NitroDriftGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'rocket-bounce':
        return <RocketBounceGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'joker-deck':
        return <JokerDeckGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'pulse-orbit':
        return <PulseOrbitGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'meteor-defense':
        return <MeteorDefenseGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'apex-breaker':
        return <ApexBreakerGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'turbo-snake':
        return <TurboSnakeGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'nitro-2048':
        return (
          <Game2048Nitro
            key={`${game.id}-${runKey}`}
            {...sharedProps}
            saved2048={saved2048}
            onSave2048={onSave2048}
          />
        );
      case 'apex-survivor':
        return <ApexSurvivorGame key={`${game.id}-${runKey}`} {...sharedProps} />;
      case 'stack-rush':
        return <StackRushGame key={`${game.id}-${runKey}`} {...sharedProps} soundEnabled={soundEnabled} />;
      case 'bastion-td':
        return <BastionTdGame key={`${game.id}-${runKey}`} {...sharedProps} soundEnabled={soundEnabled} />;
      case 'block-blast':
        return <BlockBlastGame key={`${game.id}-${runKey}`} {...sharedProps} soundEnabled={soundEnabled} />;
      case 'stack-game':
        return <StackGame key={`${game.id}-${runKey}`} {...sharedProps} soundEnabled={soundEnabled} />;
    }
  };

  return (
    <div
      ref={stageRef}
      className={`hub-theater-stage fixed inset-0 z-40 bg-[#030305] flex flex-col ${
        isFullscreen ? 'w-screen h-screen bg-black' : ''
      }`}
      role="dialog"
      aria-label={`Playing ${game.title}`}
    >
      {/* Frosted Obsidian Game Theater Control Bar (hidden in fullscreen for true edge-to-edge gameplay) */}
      {!isFullscreen && (
      <div
        data-cinema-dim={cinemaDim ? 'true' : 'false'}
        className={`h-14 px-3 sm:px-5 hub-console-topbar flex items-center justify-between gap-2 sm:gap-3 shrink-0 relative z-30 transition-opacity duration-300 ${
          cinemaDim && !pitStopOpen && !switcherOpen
            ? 'opacity-30 hover:opacity-100 focus-within:opacity-100'
            : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleExit}
            aria-label="Back to Hub"
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--hub-accent-bright)]" />
            <span className="hidden sm:inline">Back to Hub</span>
            <span className="sm:hidden">Hub</span>
          </button>

          {/* Interactive Quick Game Switcher */}
          <div ref={switcherRef} className="relative min-w-0">
            <button
              type="button"
              onClick={() => {
                setSwitcherOpen((prev) => {
                  const next = !prev;
                  if (next) soundFx.uiOpen();
                  else soundFx.uiClose();
                  return next;
                });
              }}
              aria-expanded={switcherOpen}
              aria-haspopup="menu"
              aria-label={`Switch game (currently ${game.title})`}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-white/[0.06] border border-transparent hover:border-white/10 transition-all cursor-pointer min-w-0 text-left"
            >
              {game.coverImage ? (
                <img
                  src={game.coverImage}
                  alt={game.title}
                  referrerPolicy="no-referrer"
                  className="hidden sm:block w-8 h-8 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                />
              ) : (
                <BrandEmblem size={30} className="hidden sm:block rounded-lg" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display text-sm sm:text-base text-white truncate leading-tight">
                    {game.title}
                  </h2>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0 transition-transform duration-200 ${
                      switcherOpen ? 'rotate-180' : ''
                    }`}
                  />
                </div>
                <p className="text-[11px] text-zinc-400 truncate hidden lg:block">{game.controls}</p>
              </div>
            </button>

            {switcherOpen && (
              <div
                role="menu"
                aria-label="Switch to another game"
                className="hub-pop-enter absolute left-0 top-full mt-2 w-76 sm:w-84 rounded-2xl hub-cabinet overflow-hidden z-50"
              >
                <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
                <div className="p-2.5 border-b border-white/[0.08] bg-black/35">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={switcherInputRef}
                      type="text"
                      value={switcherQuery}
                      onChange={(e) => setSwitcherQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const targetEntry =
                            switcherEntries.find((entry) => !entry.isCurrent) ?? switcherEntries[0];
                          if (targetEntry) {
                            handleSwitch(targetEntry.game);
                          }
                        }
                      }}
                      placeholder={`Switch among ${allGames.length} games...`}
                      aria-label="Filter games to switch"
                      className="w-full h-8 rounded-lg hub-recessed-well focus:border-[var(--hub-accent-border)] focus:outline-none pl-8 pr-7 text-xs text-white placeholder:text-zinc-500"
                    />
                    {switcherQuery && (
                      <button
                        type="button"
                        onClick={() => setSwitcherQuery('')}
                        aria-label="Clear game filter"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-2 max-h-[60vh] overflow-y-auto space-y-1">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    <span>{switcherQuery.trim() ? 'Matching Games' : 'Quick Switch Game'}</span>
                    <span className="font-mono-num">{switcherEntries.length}</span>
                  </div>
                  {switcherEntries.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-zinc-400">
                      No games match "{switcherQuery.trim()}".
                    </div>
                  ) : (
                    switcherEntries.map(({ game: item, isCurrent, isRecent }) => {
                      const itemBest = highScores[item.id] ?? 0;
                      const itemPlaySec = gamePlaySeconds[item.id] ?? 0;
                      const levelBadge = formatGameLevelBadge(item.id, gameLevels[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSwitch(item)}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-white/[0.08] border border-[var(--hub-accent-border)] text-white shadow-[0_8px_20px_-12px_rgba(var(--hub-accent-glow),0.55)]'
                              : 'border border-transparent hover:bg-white/[0.05] text-zinc-200'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {item.coverImage ? (
                              <img
                                src={item.coverImage}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                              />
                            ) : (
                              <BrandEmblem size={36} className="rounded-lg shrink-0" />
                            )}
                            <span className="min-w-0">
                              <span className="block font-display text-xs font-bold text-white truncate">
                                {item.title}
                              </span>
                              <span className="block text-[11px] text-zinc-400 truncate">
                                {levelBadge
                                  ? `${item.category} · ${levelBadge}`
                                  : isRecent
                                  ? `${item.category} · Recent`
                                  : item.category}
                              </span>
                            </span>
                          </span>
                          {itemBest > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[var(--hub-accent-bright)] shrink-0">
                              <Trophy className="w-3 h-3" />
                              {itemBest.toLocaleString()}
                            </span>
                          ) : isCurrent ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--hub-accent-bright)] shrink-0">
                              Playing
                            </span>
                          ) : itemPlaySec > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-zinc-400 shrink-0">
                              <Clock className="w-3 h-3 text-zinc-500" />
                              {formatDurationExact(itemPlaySec)}
                            </span>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Clean Level Progress Meter (always visible on sm+, hidden when Quiet Leveling is on) */}
          {!quietLeveling && (
          <div
            className={`hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl relative transition-all duration-300 ${
              recentRankUp
                ? 'hub-rankup-flash bg-white/[0.05] border border-[#ffb84d]/80'
                : 'hub-recessed-well'
            }`}
            title={`${rankTier.title} · ${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1}`}
            aria-label={`Level ${levelInfo.level} ${rankTier.title}, ${levelInfo.currentLevelXp} of ${levelInfo.nextLevelXp} XP`}
          >
            <div className="flex items-center gap-1.5">
              <RankBadge
                tier={recentRankUp ? recentRankUp.rankTier : rankTier}
                level={recentRankUp ? recentRankUp.newLevel : levelInfo.level}
                size="xs"
                celebrating={Boolean(recentRankUp)}
              />
              <span
                key={`theater-lvl-${levelInfo.level}`}
                className="hub-level-bump font-mono-num text-[11px] font-bold text-white whitespace-nowrap"
              >
                LVL {levelInfo.level}
              </span>
            </div>

            <div className="w-16 lg:w-20">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="relative h-full overflow-hidden transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(levelInfo.progressPercent > 0 ? 8 : 0, levelInfo.progressPercent)}%`,
                    background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                  }}
                >
                  <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
                </div>
              </div>
            </div>

            {sessionXpEarned > 0 && (
              <span className="font-mono-num text-[11px] font-bold text-emerald-400 whitespace-nowrap">
                +{sessionXpEarned} XP
              </span>
            )}

            {recentRankUp ? (
              <div
                key={`theater-rankup-${recentRankUp.timestamp}`}
                role="status"
                aria-live="polite"
                className="hub-rankup-ribbon pointer-events-none absolute right-0 top-[calc(100%+8px)] z-50 flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl bg-[#0b0a11]/95 border border-[#ff9a3c]/60 shadow-[0_16px_38px_-10px_rgba(0,0,0,0.95),0_0_24px_-8px_rgba(255,112,24,0.65)] backdrop-blur-md whitespace-nowrap"
              >
                <RankBadge tier={recentRankUp.rankTier} level={recentRankUp.newLevel} size="xs" celebrating />
                <span className="font-display font-extrabold text-[11px] tracking-[0.08em] uppercase text-[#ffc233]">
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
            ) : xpBurst ? (
              <span
                key={xpBurst.id}
                className="hub-pop-enter pointer-events-none absolute -bottom-7 right-2 px-2 py-0.5 rounded-lg hub-crimson-cta font-mono-num text-[10px] font-bold whitespace-nowrap shadow-lg"
              >
                {xpBurst.label}
              </span>
            ) : null}
          </div>
          )}

          {radioSnap.playing && soundEnabled && (
            <button
              type="button"
              onClick={() => {
                soundFx.uiOpen();
                setSwitcherOpen(false);
                setPitStopOpen(true);
              }}
              title="Synth Radio playing — open Pit-Stop audio controls"
              className="hidden lg:flex items-center gap-1.5 text-[11px] font-bold text-[var(--hub-accent-bright)] hover:text-white px-2.5 py-1.5 rounded-xl bg-[rgba(var(--hub-accent-glow),0.14)] border border-[var(--hub-accent-border)] cursor-pointer transition-all whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 animate-pulse shrink-0" />
              <span>{SYNTH_CHANNELS.find((c) => c.id === radioSnap.mood)?.title ?? 'Radio'}</span>
            </button>
          )}

          <div
            className="flex items-center gap-1.5 text-xs font-mono-num tabular-nums text-zinc-300 px-2.5 py-1.5 rounded-xl hub-recessed-well"
            title={`Active session playtime for ${game.title} (auto-saved)`}
            aria-label={`Session time ${formatSessionClock(sessionSeconds)}`}
          >
            <Clock className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
            <span>{formatSessionClock(sessionSeconds)}</span>
          </div>

          {isScoredGame && (
            <div className="hidden sm:flex items-center gap-2.5 text-xs font-mono-num tabular-nums text-zinc-300 px-3 py-1.5 rounded-xl hub-recessed-well">
              <span>
                Score <strong className="text-[var(--hub-accent-bright)]">{liveScore.toLocaleString()}</strong>
              </span>
              <span className="text-zinc-600" aria-hidden="true">/</span>
              <span>
                Best <strong className="text-white">{Math.max(bestScore, liveScore).toLocaleString()}</strong>
              </span>
              {isNewBest && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  <Trophy className="w-3 h-3" /> New Best
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSwitcherOpen(false);
              setPitStopOpen((prev) => {
                const next = !prev;
                if (next) soundFx.uiOpen();
                else soundFx.uiClose();
                return next;
              });
            }}
            aria-expanded={pitStopOpen}
            aria-label="Toggle Pit-Stop controls and quests panel (?)"
            title="Pit-Stop Info, Controls & Daily Quests (?)"
            className={`relative flex w-9 h-9 rounded-xl border items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0 ${
              pitStopOpen
                ? 'hub-crimson-cta border-transparent text-white'
                : evaluatedQuests.totalClaimableActions > 0
                ? 'border-amber-300/60 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                : 'border-white/10 bg-white/[0.04] hover:border-[var(--hub-accent-border)] hover:bg-white/[0.08] text-zinc-300 hover:text-white'
            }`}
          >
            <Info className="w-4 h-4" />
            {evaluatedQuests.totalClaimableActions > 0 && !pitStopOpen && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-black font-mono-num text-[10px] font-black flex items-center justify-center leading-none">
                {evaluatedQuests.totalClaimableActions}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="Restart Game"
            aria-label={`Restart ${game.title}`}
            className="hidden sm:flex w-9 h-9 rounded-xl border border-white/10 bg-white/[0.04] hover:border-[var(--hub-accent-border)] hover:bg-white/[0.08] text-zinc-300 hover:text-white items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? `Remove ${game.title} from Favorites` : `Favorite ${game.title}`}
            className={`hidden sm:flex w-9 h-9 rounded-xl border items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0 ${
              isFavorite
                ? 'hub-crimson-cta border-transparent'
                : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-[var(--hub-accent-border)] hover:text-[var(--hub-accent-bright)]'
            }`}
          >
            <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0 ${
              soundEnabled
                ? 'border-white/10 bg-white/[0.04] hover:border-[var(--hub-accent-border)] text-[var(--hub-accent-bright)] hover:text-white'
                : 'border-rose-500/40 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.uiClick();
              toggleFullscreen();
            }}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className={
              isFullscreen
                ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hub-crimson-cta text-xs font-bold text-white transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shadow-md shrink-0'
                : 'hidden sm:flex w-9 h-9 rounded-xl border border-white/10 bg-white/[0.04] hover:border-[var(--hub-accent-border)] hover:bg-white/[0.08] text-zinc-300 hover:text-white items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0'
            }
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Exit Fullscreen
              </>
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onActivateStealth}
            aria-label="Activate Stealth Mode"
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl border border-[var(--hub-accent-border)] bg-white/[0.04] hover:bg-[var(--hub-accent)] text-xs font-bold text-[var(--hub-accent-bright)] hover:text-white hover:border-transparent transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Stealth</span>
          </button>
        </div>
      </div>
      )}

      {/* Main Playable Viewport — in fullscreen, 100% of Hub chrome & corner buttons disappear (Esc exits) */}
      <div className="flex-1 min-h-0 w-full h-full relative">
        <div
          key={`${game.id}-${runKey}`}
          className={`w-full h-full ${isFullscreen ? '' : 'hub-stage-swap'}`}
        >
          {renderGame()}
        </div>

        {/* Theater Pit-Stop Overlay (? hotkey or Info button) */}
        {pitStopOpen && !stealthActive && (
          <div
            data-pit-stop-panel="true"
            className="absolute inset-0 z-40 bg-black/55 backdrop-blur-[3px] flex items-start justify-end p-3 sm:p-5"
            onClick={() => {
              soundFx.uiClose();
              setPitStopOpen(false);
            }}
          >
            <aside
              role="region"
              aria-label="Game Pit-Stop Info and Daily Quests"
              className="hub-pop-enter relative overflow-hidden w-full max-w-md max-h-full overflow-y-auto rounded-2xl hub-cabinet border border-white/14 p-5 space-y-4 shadow-[0_26px_70px_-14px_rgba(0,0,0,0.95)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-display font-bold uppercase tracking-[0.16em] text-[var(--hub-accent-bright)]">
                    <span>Pit-Stop Telemetry</span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="font-mono-num text-zinc-300 tracking-normal normal-case tabular-nums">
                      Session {formatSessionClock(sessionSeconds)}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-black text-white truncate">
                    {game.title}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                    {game.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClose();
                    setPitStopOpen(false);
                  }}
                  aria-label="Close Pit-Stop panel"
                  className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Controls Card */}
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <Gamepad2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  <span>Controls</span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-white">{game.controls}</p>
              </div>

              {/* Per-Game Stats Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Best Score
                  </div>
                  <div className="font-mono-num text-sm font-black text-amber-300 mt-1 tabular-nums">
                    {Math.max(bestScore, liveScore) > 0
                      ? Math.max(bestScore, liveScore).toLocaleString()
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Playtime
                  </div>
                  <div className="font-mono-num text-sm font-black text-white mt-1 tabular-nums">
                    {totalGameSecondsWithPending > 0
                      ? formatDurationExact(totalGameSecondsWithPending)
                      : formatSessionClock(sessionSeconds)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    {currentGameLevelBadge ? 'Progress' : 'Sessions'}
                  </div>
                  <div className="font-mono-num text-sm font-black text-emerald-300 mt-1 truncate">
                    {currentGameLevelBadge ?? `${currentGamePlayCount}x`}
                  </div>
                </div>
              </div>

              {/* Live Rank XP Progress Strip */}
              {!quietLeveling && (
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <RankBadge tier={rankTier} level={levelInfo.level} size="xs" />
                      <span className="font-display font-bold text-white truncate">
                        LVL {levelInfo.level} · {rankTier.title}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10.5px] text-zinc-400 shrink-0 tabular-nums">
                      {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp} XP
                      {sessionXpEarned > 0 && (
                        <strong className="text-emerald-300 ml-1.5">+{sessionXpEarned}</strong>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/75 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.max(levelInfo.progressPercent > 0 ? 6 : 0, levelInfo.progressPercent)}%`,
                        background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Quick Theater Controls (especially helpful on mobile & touchscreens) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPitStopOpen(false);
                    handleRestart();
                  }}
                  className="py-2 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] hover:border-[var(--hub-accent-border)] text-xs font-semibold text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-pressed={isFavorite}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isFavorite
                      ? 'bg-[var(--hub-accent)]/20 border-[var(--hub-accent-border)] text-[var(--hub-accent-bright)]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.09] text-zinc-200 hover:text-white'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                  <span>{isFavorite ? 'Saved' : 'Favorite'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="py-2 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] hover:border-[var(--hub-accent-border)] text-xs font-semibold text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-rose-300" />
                  )}
                  <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClick();
                    setPitStopOpen(false);
                    toggleFullscreen();
                  }}
                  className="py-2 px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] hover:border-[var(--hub-accent-border)] text-xs font-semibold text-zinc-200 hover:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  )}
                  <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                </button>
              </div>

              {/* Quick Shuffle & Cinema Dim Focus Controls */}
              <div className={`grid gap-2 ${allGames.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {allGames.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = pickNextRandomGame(allGames, game.id);
                      if (!next) return;
                      soundFx.uiNav();
                      setPitStopOpen(false);
                      flushPendingPlayTime(game.id);
                      onSwitchGame(next);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-100 hover:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
                    <span>Random Game</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClick();
                    setCinemaDim((prev) => !prev);
                  }}
                  aria-pressed={cinemaDim}
                  title="Dim the top bar during play for zero-distraction focus (reappears on hover)"
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    cinemaDim
                      ? 'bg-[rgba(var(--hub-accent-glow),0.16)] border-[var(--hub-accent-border)] text-white'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-zinc-200 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
                  <span>{cinemaDim ? 'Cinema Dim: On' : 'Cinema Dim'}</span>
                </button>
              </div>

              {/* Instant Hub Accent Switcher */}
              {onChangeAccent && (
                <div
                  data-theater-accent-switcher="true"
                  className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 shrink-0">
                    <Palette className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                    <span>Accent</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2" role="group" aria-label="Switch Hub accent color">
                    {HUB_ACCENT_PRESETS.map((preset) => {
                      const active = currentAccent === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            soundFx.uiClick();
                            onChangeAccent(preset.id);
                          }}
                          title={preset.label}
                          aria-label={`Set Hub accent to ${preset.label}`}
                          aria-pressed={active}
                          className={`w-6 h-6 rounded-lg transition-all cursor-pointer ${
                            active
                              ? 'ring-2 ring-white scale-110 shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                              : 'ring-1 ring-white/20 opacity-75 hover:opacity-100 hover:scale-105'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatchFrom}, ${preset.swatchTo})`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Up Next · Similar Games Quick Switcher */}
              {upNextGames.length > 0 && (
                <div
                  data-theater-up-next="true"
                  className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      <Gamepad2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                      <span>Up Next · Quick Switch</span>
                    </div>
                    <span className="text-[10px] font-mono-num text-zinc-500">
                      {game.category} Picks
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {upNextGames.map((rec) => {
                      const recBest = highScores[rec.id] ?? 0;
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => {
                            soundFx.uiNav();
                            setPitStopOpen(false);
                            flushPendingPlayTime(game.id);
                            onSwitchGame(rec);
                          }}
                          className="group w-full p-2 rounded-lg bg-black/35 hover:bg-white/[0.07] border border-white/[0.06] hover:border-[var(--hub-accent-border)] flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {rec.coverImage ? (
                              <img
                                src={rec.coverImage}
                                alt={rec.title}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                              />
                            ) : (
                              <span className="w-9 h-9 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                                <Gamepad2 className="w-4 h-4 text-[var(--hub-accent-bright)]" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="font-display text-xs font-bold text-white group-hover:text-[var(--hub-accent-bright)] transition-colors truncate">
                                {rec.title}
                              </div>
                              <div className="text-[10.5px] text-zinc-400 truncate">
                                {rec.category} · {recBest > 0 ? `Best ${recBest.toLocaleString()}` : rec.estimatedSession}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* In-Game Synth Radio Mini-Deck */}
              <div
                data-theater-synth-radio="true"
                className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <Radio className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                    <span>Synth Radio</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiClick();
                      ambientSynth.toggle();
                    }}
                    disabled={!soundEnabled}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                      radioSnap.playing && soundEnabled
                        ? 'bg-rose-500/18 border border-rose-400/45 text-rose-200 hover:bg-rose-500/28'
                        : 'hub-crimson-cta text-white'
                    }`}
                  >
                    {radioSnap.playing && soundEnabled ? (
                      <>
                        <Square className="w-2.5 h-2.5 fill-current" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-2.5 h-2.5 fill-current" />
                        Play Beats
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {SYNTH_CHANNELS.map((ch) => {
                    const active = radioSnap.mood === ch.id;
                    const shortLabel =
                      ch.id === 'obsidian-lofi'
                        ? 'Lo-Fi'
                        : ch.id === 'turbo-arcade'
                        ? 'Turbo'
                        : ch.id === 'night-drive'
                        ? 'Night Drive'
                        : ch.id === 'chill-rain'
                        ? 'Chill Rain'
                        : ch.id === 'cyber-drift'
                        ? 'Cyber Drift'
                        : 'Boss Rush';
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          soundFx.uiNav();
                          ambientSynth.setMood(ch.id as SynthMoodId);
                          if (!radioSnap.playing && soundEnabled) {
                            ambientSynth.start();
                          }
                        }}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold truncate cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--hub-accent-border)] bg-[rgba(var(--hub-accent-glow),0.16)] text-white'
                            : 'border-white/[0.08] bg-black/40 text-zinc-400 hover:text-white hover:border-white/20'
                        }`}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2.5 pt-0.5">
                  <Volume2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(radioSnap.volume * 100)}
                    aria-label="In-game Synth Radio volume"
                    onChange={(e) => ambientSynth.setVolume(Number(e.target.value) / 100)}
                    className="flex-1 h-1.5 accent-[var(--hub-accent)] cursor-pointer"
                  />
                  <span className="font-mono-num text-[10.5px] text-zinc-400 w-8 text-right tabular-nums">
                    {Math.round(radioSnap.volume * 100)}%
                  </span>
                </div>
              </div>

              {/* Per-Game Strategy Notes (Auto-Saved Locally) */}
              {onChangeGameNote && (
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`game-note-${game.id}`}
                      className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                      <span>{game.title} Notes</span>
                    </label>
                    <span className="text-[10px] font-mono-num text-zinc-500">Auto-saved</span>
                  </div>
                  <textarea
                    id={`game-note-${game.id}`}
                    data-game-note-input="true"
                    value={gameNote}
                    onChange={(e) => onChangeGameNote(game.id, e.target.value)}
                    rows={2}
                    maxLength={1200}
                    placeholder={`Jot down tips, strats, or level goals for ${game.title}...`}
                    className="w-full rounded-lg bg-[#07070c] border border-white/[0.09] focus:border-[var(--hub-accent-border)] focus:outline-none px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 resize-y"
                  />
                </div>
              )}

              {/* Compact Live Daily Quests Tracker */}
              <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-white">
                    <Target className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                    <span>Today’s Daily Quests</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-zinc-400 tabular-nums">
                    {evaluatedQuests.claimedCount}/3 claimed
                  </span>
                </div>

                <div className="space-y-2">
                  {evaluatedQuests.quests.map((item) => (
                    <div
                      key={item.quest.id}
                      className={`rounded-xl p-3 border space-y-1.5 ${
                        item.claimable
                          ? 'bg-amber-400/10 border-amber-300/50'
                          : item.claimed
                          ? 'bg-emerald-500/[0.06] border-emerald-400/25'
                          : 'bg-white/[0.025] border-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {item.quest.title}
                        </span>
                        {item.claimable && onClaimDailyQuest ? (
                          <button
                            type="button"
                            onClick={() => onClaimDailyQuest(item.quest.id)}
                            className="px-2.5 py-1 rounded-lg hub-crimson-cta text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Sparkles className="w-3 h-3" />
                            Claim
                          </button>
                        ) : item.claimed ? (
                          <span className="text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3" /> Done
                          </span>
                        ) : (
                          <span className="font-mono-num text-[11px] text-zinc-400 shrink-0 tabular-nums">
                            {item.progressLabel}
                          </span>
                        )}
                      </div>
                      <div className="h-1 rounded-full bg-black/75 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.completed || item.claimed ? 'bg-emerald-400' : ''
                          }`}
                          style={{
                            width: `${item.progressPercent}%`,
                            ...(item.completed || item.claimed
                              ? {}
                              : {
                                  background:
                                    'linear-gradient(90deg, var(--hub-red), var(--hub-accent-bright))',
                                }),
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {evaluatedQuests.sweepClaimable && onClaimDailySweep && (
                  <button
                    type="button"
                    onClick={onClaimDailySweep}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-[#ff7a18] hover:brightness-110 text-black font-display font-black text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    Open Daily Sweep Chest (+{evaluatedQuests.sweepXpReward} XP)
                  </button>
                )}
              </div>

              {/* Shortcuts Footer */}
              <div className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono-num text-zinc-200">?</kbd> to resume</span>
                <span>Stealth Panic: <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono-num text-zinc-200">{formatPanicKeyBadge(panicKey)}</kbd></span>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
