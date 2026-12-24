import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Clock,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CornerDockAutoHideMode, GameId, GameLevelProgress, GameMeta, Saved2048State } from '../types';
import { ShiestyGame } from '../games/ShiestyGame';
import { DriveMadOriginalGame } from '../games/DriveMadOriginalGame';
import { DriveMadGame } from '../games/DriveMadGame';
import { GeometryDashGame } from '../games/GeometryDashGame';
import { SlopeGame } from '../games/SlopeGame';
import { OvoGame } from '../games/OvoGame';
import { Portal2Game } from '../games/Portal2Game';
import { Portal2SourceGame } from '../games/Portal2SourceGame';
import { ScritchyScratchyGame } from '../games/ScritchyScratchyGame';
import { NitroDriftGame } from '../games/NitroDriftGame';
import { RocketBounceGame } from '../games/RocketBounceGame';
import { JokerDeckGame } from '../games/JokerDeckGame';
import { PulseOrbitGame } from '../games/PulseOrbitGame';
import { MeteorDefenseGame } from '../games/MeteorDefenseGame';
import { ApexBreakerGame } from '../games/ApexBreakerGame';
import { TurboSnakeGame } from '../games/TurboSnakeGame';
import { Game2048Nitro } from '../games/Game2048Nitro';
import { computeLevelFromXp, formatGameLevelBadge } from '../utils/storage';
import { formatSessionClock } from '../utils/activityStats';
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
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';
import { RankBadge } from './RankBadge';

interface GameTheaterProps {
  game: GameMeta;
  allGames: GameMeta[];
  highScores: Partial<Record<GameId, number>>;
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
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
  onLevelProgress: (gameId: GameId, patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  onSave2048: (state: Saved2048State | null) => void;
  onSaveOvoSnapshot: (snapshot: Record<string, string>) => void;
  onSessionComplete: (gameId: GameMeta['id'], finalScore: number, xpEarned: number) => void;
  onRecordPlayTime?: (deltaSeconds: number, gameId: GameId) => void;
  onClose: () => void;
}

export const GameTheater: React.FC<GameTheaterProps> = ({
  game,
  allGames,
  highScores,
  gameLevels,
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
  onLevelProgress,
  onSave2048,
  onSaveOvoSnapshot,
  onSessionComplete,
  onRecordPlayTime,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const [liveScore, setLiveScore] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [forceAutostart, setForceAutostart] = useState(autostart);
  const [isNewBest, setIsNewBest] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Skill-based live XP & score milestone state + Universal Active Play XP for embedded games
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [milestoneInfo, setMilestoneInfo] = useState(() =>
    evaluateLiveScoreMilestone(game.id, 0, 0)
  );
  const [xpBurst, setXpBurst] = useState<{ id: number; label: string } | null>(null);

  const recordedRef = useRef(false);
  const maxSessionScoreRef = useRef(0);
  const sessionXpRef = useRef(0);
  const baselineBestRef = useRef(bestScore);
  const celebratedBestRef = useRef(false);
  const claimedMilestoneStepsRef = useRef(0);
  const activeSecondsRef = useRef(0);
  const claimedActiveTicksRef = useRef(0);
  const lastUserActivityRef = useRef(Date.now());
  const earnXpRef = useRef(onEarnLiveXp);
  earnXpRef.current = onEarnLiveXp;
  const checkBountiesRef = useRef(onCheckLiveBounties);
  checkBountiesRef.current = onCheckLiveBounties;
  const quietLevelingRef = useRef(quietLeveling);
  quietLevelingRef.current = quietLeveling;
  const recordPlayTimeRef = useRef(onRecordPlayTime);
  recordPlayTimeRef.current = onRecordPlayTime;
  const pendingPlaySecondsRef = useRef(0);

  const levelInfo = computeLevelFromXp(playerXp);
  const rankTier = getRankTier(levelInfo.level);
  const isScoredGame = GAME_SCORE_RULES[game.id]?.step !== null;
  const usesActivePlayXp = supportsActivePlayXp(game.id);

  useEffect(() => {
    setLiveScore(0);
    setSwitcherOpen(false);
    setRunKey(0);
    setForceAutostart(autostart);
    setIsNewBest(false);
    setSessionSeconds(0);
    setSessionXpEarned(0);
    sessionXpRef.current = 0;
    claimedMilestoneStepsRef.current = 0;
    activeSecondsRef.current = 0;
    claimedActiveTicksRef.current = 0;
    lastUserActivityRef.current = Date.now();
    setMilestoneInfo(evaluateLiveScoreMilestone(game.id, 0, 0));
    recordedRef.current = false;
    maxSessionScoreRef.current = 0;
    baselineBestRef.current = bestScore;
    celebratedBestRef.current = false;
    setIsFullscreen(Boolean(document.fullscreenElement));
  }, [game.id, autostart]);

  const triggerLiveXp = useCallback((amount: number, reason: string, silentAudio = false) => {
    if (amount <= 0) return;
    sessionXpRef.current += amount;
    setSessionXpEarned((prev) => prev + amount);
    if (!quietLevelingRef.current) {
      setXpBurst({ id: Date.now() + Math.random(), label: `+${amount} XP` });
      if (!silentAudio) {
        soundFx.xpTick();
      }
    }
    earnXpRef.current(amount, reason);
  }, []);

  // Universal Active Play XP Ticker for embedded / external / user-given games (Shiesty, Geometry Dash, OvO, etc.)
  useEffect(() => {
    if (!usesActivePlayXp) return;

    const markActive = () => {
      lastUserActivityRef.current = Date.now();
    };

    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string } | null;
      if (data?.type === 'hub:active-input' || data?.type === 'hub:game-score') {
        markActive();
      }
    };

    window.addEventListener('keydown', markActive, { passive: true, capture: true });
    window.addEventListener('pointerdown', markActive, { passive: true, capture: true });
    window.addEventListener('message', onMessage);

    const interval = window.setInterval(() => {
      if (stealthActive || switcherOpen) return;
      if (document.visibilityState !== 'visible') return;

      const iframeFocused =
        document.hasFocus() && document.activeElement?.tagName === 'IFRAME';
      const recentInput = Date.now() - lastUserActivityRef.current < 15_000;
      if (!iframeFocused && !recentInput) return;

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
      window.removeEventListener('keydown', markActive, true);
      window.removeEventListener('pointerdown', markActive, true);
      window.removeEventListener('message', onMessage);
    };
  }, [usesActivePlayXp, stealthActive, switcherOpen, game.title, triggerLiveXp]);

  // Universal active gameplay time tracker (flushes every 5s + on tab hide/close/unmount)
  useEffect(() => {
    const activeGameId = game.id;
    const flushPending = () => {
      const pending = pendingPlaySecondsRef.current;
      if (pending > 0) {
        pendingPlaySecondsRef.current = 0;
        recordPlayTimeRef.current?.(pending, activeGameId);
      }
    };

    const timer = window.setInterval(() => {
      if (stealthActive || switcherOpen) return;
      if (document.visibilityState !== 'visible') return;
      pendingPlaySecondsRef.current += 1;
      setSessionSeconds((prev) => prev + 1);
      if (pendingPlaySecondsRef.current >= 5) {
        flushPending();
      }
    }, 1000);

    const onVis = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      flushPending();
    };
  }, [game.id, stealthActive, switcherOpen]);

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

  const handleScoreChange = (score: number) => {
    if (score === 0 && (recordedRef.current || claimedMilestoneStepsRef.current > 0)) {
      recordedRef.current = false;
      maxSessionScoreRef.current = 0;
      claimedMilestoneStepsRef.current = 0;
      baselineBestRef.current = Math.max(baselineBestRef.current, bestScore);
      celebratedBestRef.current = false;
      setIsNewBest(false);
      setMilestoneInfo(evaluateLiveScoreMilestone(game.id, 0, 0));
    }

    setLiveScore(score);
    if (score > maxSessionScoreRef.current) {
      maxSessionScoreRef.current = score;
    }

    // Evaluate live skill-based score milestones (0 score = 0 XP)
    const milestone = evaluateLiveScoreMilestone(game.id, score, claimedMilestoneStepsRef.current);
    setMilestoneInfo(milestone);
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

    // Auto-complete any matching Skill Bounties mid-run
    if (score > 0) {
      checkBountiesRef.current(game.id, score);
    }
  };

  const handleRunEnd = (finalScore: number) => {
    recordedRef.current = true;
    maxSessionScoreRef.current = Math.max(maxSessionScoreRef.current, finalScore);
    const bonusXp = computeSkillRunXp(game, maxSessionScoreRef.current, true);
    if (bonusXp > 0) {
      setSessionXpEarned((prev) => prev + bonusXp);
      if (!quietLevelingRef.current) {
        setXpBurst({ id: Date.now(), label: `+${bonusXp} XP` });
      }
    }
    onSessionComplete(game.id, maxSessionScoreRef.current, bonusXp);
  };

  const handleRestart = () => {
    soundFx.uiLaunch();
    setLiveScore(0);
    setIsNewBest(false);
    recordedRef.current = false;
    maxSessionScoreRef.current = 0;
    claimedMilestoneStepsRef.current = 0;
    setMilestoneInfo(evaluateLiveScoreMilestone(game.id, 0, 0));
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
    if (!recordedRef.current && (maxSessionScoreRef.current > 0 || sessionXpRef.current > 0)) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      onSessionComplete(game.id, maxSessionScoreRef.current, xp);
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
    if (!recordedRef.current && (maxSessionScoreRef.current > 0 || sessionXpRef.current > 0)) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      onSessionComplete(game.id, maxSessionScoreRef.current, xp);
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

  // Allow Escape (and messages from embedded game iframes) to cleanly close switcher or exit fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (switcherOpen) {
          e.preventDefault();
          soundFx.uiClose();
          setSwitcherOpen(false);
          return;
        }
        if (isFullscreen || getNativeFullscreenElement()) {
          exitFullscreenSafe();
        }
      }
    };
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string } | null;
      if (data?.type === 'shiesty:exit-fullscreen') {
        exitFullscreenSafe();
      } else if (data?.type === 'gd:toggle-fullscreen') {
        toggleNativeFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('message', onMessage);
    };
  }, [exitFullscreenSafe, getNativeFullscreenElement, isFullscreen, switcherOpen, toggleNativeFullscreen]);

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
    isPausedExternally: stealthActive || switcherOpen,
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
            isPausedExternally={stealthActive || switcherOpen}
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
            isPausedExternally={stealthActive || switcherOpen}
            soundEnabled={soundEnabled}
            isFullscreen={isFullscreen}
            cornerDockAutoHide={cornerDockAutoHide}
            levelProgress={gameLevels['scritchy-scratchy']}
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
    }
  };

  return (
    <div
      ref={stageRef}
      className={`hub-theater-stage fixed inset-0 z-40 bg-[#030305] flex flex-col ${
        isFullscreen ? 'w-screen h-screen bg-black' : 'hub-theater-enter'
      }`}
      role="dialog"
      aria-label={`Playing ${game.title}`}
    >
      {/* Frosted Obsidian Game Theater Control Bar (hidden in fullscreen for true edge-to-edge gameplay) */}
      {!isFullscreen && (
      <div className="h-14 px-3 sm:px-5 hub-console-topbar flex items-center justify-between gap-2 sm:gap-3 shrink-0 relative z-30">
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
                className="hub-pop-enter absolute left-0 top-full mt-2 w-72 sm:w-80 rounded-2xl hub-cabinet overflow-hidden z-50"
              >
                <div className="p-2 max-h-[65vh] overflow-y-auto space-y-1">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    Quick Switch Game
                  </div>
                  {allGames.map((item) => {
                    const current = item.id === game.id;
                    const itemBest = highScores[item.id] ?? 0;
                    const levelBadge = formatGameLevelBadge(item.id, gameLevels[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSwitch(item)}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                          current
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
                            <span className="block text-[11px] text-zinc-400">
                              {levelBadge ? `${item.category} · ${levelBadge}` : item.category}
                            </span>
                          </span>
                        </span>
                        {itemBest > 0 ? (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[var(--hub-accent-bright)] shrink-0">
                            <Trophy className="w-3 h-3" />
                            {itemBest.toLocaleString()}
                          </span>
                        ) : current ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--hub-accent-bright)] shrink-0">
                            Playing
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Clean Level Progress Meter (hidden completely when Quiet Leveling is on) */}
          {!quietLeveling && (
          <div
            className={`hidden lg:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/[0.035] shadow-inner relative transition-all duration-300 ${
              recentRankUp
                ? 'hub-rankup-flash border border-[#ffb84d]/80'
                : 'border border-white/[0.09]'
            }`}
            title={
              isScoredGame && !usesActivePlayXp
                ? milestoneInfo.nextTargetScore
                  ? `${rankTier.title} · Score ${milestoneInfo.nextTargetScore.toLocaleString()} pts for +${milestoneInfo.xpPerStep} XP (${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1})`
                  : `${rankTier.title} · ${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1}`
                : `${rankTier.title} · ${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1}`
            }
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

            <div className="w-20">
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

          <div
            className="hidden sm:flex items-center gap-1.5 text-xs font-mono-num tabular-nums text-zinc-300 px-2.5 py-1.5 rounded-xl bg-white/[0.035] border border-white/[0.09]"
            title={`Active session playtime for ${game.title} (auto-saved)`}
            aria-label={`Session time ${formatSessionClock(sessionSeconds)}`}
          >
            <Clock className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
            <span>{formatSessionClock(sessionSeconds)}</span>
          </div>

          {isScoredGame && (
            <div className="hidden md:flex items-center gap-2.5 text-xs font-mono-num tabular-nums text-zinc-300 px-3 py-1.5 rounded-xl bg-white/[0.035] border border-white/[0.09]">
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
      </div>
    </div>
  );
};
