import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameId, GameMeta } from '../types';
import { ShiestyGame } from '../games/ShiestyGame';
import { DriveMadGame } from '../games/DriveMadGame';
import { GeometryDashGame } from '../games/GeometryDashGame';
import { NitroDriftGame } from '../games/NitroDriftGame';
import { RocketBounceGame } from '../games/RocketBounceGame';
import { JokerDeckGame } from '../games/JokerDeckGame';
import { PulseOrbitGame } from '../games/PulseOrbitGame';
import { MeteorDefenseGame } from '../games/MeteorDefenseGame';
import { ApexBreakerGame } from '../games/ApexBreakerGame';
import { TurboSnakeGame } from '../games/TurboSnakeGame';
import { Game2048Nitro } from '../games/Game2048Nitro';
import { computeLevelFromXp } from '../utils/storage';
import {
  GAME_SCORE_RULES,
  NEW_BEST_XP_BONUS,
  computeSkillRunXp,
  evaluateLiveScoreMilestone,
} from '../utils/progression';
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';

interface GameTheaterProps {
  game: GameMeta;
  allGames: GameMeta[];
  highScores: Partial<Record<GameId, number>>;
  playerXp: number;
  bestScore: number;
  isFavorite: boolean;
  soundEnabled: boolean;
  stealthActive: boolean;
  pausedByModal?: boolean;
  autostart?: boolean;
  onSwitchGame: (game: GameMeta) => void;
  onToggleFavorite: () => void;
  onToggleSound: () => void;
  onActivateStealth: () => void;
  onEarnLiveXp: (amount: number, reason: string) => void;
  onCheckLiveBounties: (gameId: GameId, liveScore: number) => void;
  onSessionComplete: (gameId: GameMeta['id'], finalScore: number, xpEarned: number) => void;
  onClose: () => void;
}

export const GameTheater: React.FC<GameTheaterProps> = ({
  game,
  allGames,
  highScores,
  playerXp,
  bestScore,
  isFavorite,
  soundEnabled,
  stealthActive,
  pausedByModal = false,
  autostart = false,
  onSwitchGame,
  onToggleFavorite,
  onToggleSound,
  onActivateStealth,
  onEarnLiveXp,
  onCheckLiveBounties,
  onSessionComplete,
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

  // Skill-based live XP & score milestone state (zero passive AFK timers)
  const [sessionXpEarned, setSessionXpEarned] = useState(0);
  const [milestoneInfo, setMilestoneInfo] = useState(() =>
    evaluateLiveScoreMilestone(game.id, 0, 0)
  );
  const [xpBurst, setXpBurst] = useState<{ id: number; label: string } | null>(null);

  const recordedRef = useRef(false);
  const maxSessionScoreRef = useRef(0);
  const baselineBestRef = useRef(bestScore);
  const celebratedBestRef = useRef(false);
  const claimedMilestoneStepsRef = useRef(0);
  const earnXpRef = useRef(onEarnLiveXp);
  earnXpRef.current = onEarnLiveXp;
  const checkBountiesRef = useRef(onCheckLiveBounties);
  checkBountiesRef.current = onCheckLiveBounties;

  const levelInfo = computeLevelFromXp(playerXp);
  const isScoredGame = GAME_SCORE_RULES[game.id]?.step !== null;

  useEffect(() => {
    setLiveScore(0);
    setSwitcherOpen(false);
    setRunKey(0);
    setForceAutostart(autostart);
    setIsNewBest(false);
    setSessionXpEarned(0);
    claimedMilestoneStepsRef.current = 0;
    setMilestoneInfo(evaluateLiveScoreMilestone(game.id, 0, 0));
    recordedRef.current = false;
    maxSessionScoreRef.current = 0;
    baselineBestRef.current = bestScore;
    celebratedBestRef.current = false;
    setIsFullscreen(Boolean(document.fullscreenElement));
  }, [game.id, autostart]);

  const triggerLiveXp = useCallback((amount: number, reason: string) => {
    if (amount <= 0) return;
    setSessionXpEarned((prev) => prev + amount);
    setXpBurst({ id: Date.now() + Math.random(), label: `+${amount} XP` });
    soundFx.xpTick();
    earnXpRef.current(amount, reason);
  }, []);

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
      soundFx.newBest();
      triggerLiveXp(NEW_BEST_XP_BONUS, 'New Personal Best!');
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
      setXpBurst({ id: Date.now(), label: `+${bonusXp} XP` });
    }
    onSessionComplete(game.id, maxSessionScoreRef.current, bonusXp);
  };

  const handleRestart = () => {
    soundFx.click();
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
    if (target.id === game.id) return;
    if (!recordedRef.current && maxSessionScoreRef.current > 0) {
      const xp = computeSkillRunXp(game, maxSessionScoreRef.current, false);
      onSessionComplete(game.id, maxSessionScoreRef.current, xp);
    }
    soundFx.nav();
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
    if (!recordedRef.current && maxSessionScoreRef.current > 0) {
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
    if (getNativeFullscreenElement()) {
      exitFullscreenSafe();
      return;
    }
    requestNativeFullscreen();
  }, [exitFullscreenSafe, getNativeFullscreenElement, requestNativeFullscreen]);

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

  // Allow Escape (and messages from embedded game iframes) to cleanly exit fullscreen at any time
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (isFullscreen || getNativeFullscreenElement())) {
        exitFullscreenSafe();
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
  }, [exitFullscreenSafe, getNativeFullscreenElement, isFullscreen, toggleNativeFullscreen]);

  const sharedProps = {
    bestScore: Math.max(bestScore, liveScore),
    onScoreChange: handleScoreChange,
    onRunEnd: handleRunEnd,
    autostart: forceAutostart,
    isPausedExternally: stealthActive || switcherOpen || pausedByModal,
  };

  const renderGame = () => {
    switch (game.id) {
      case 'shiesty':
        return <ShiestyGame key={`${game.id}-${runKey}`} {...sharedProps} />;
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
            onToggleFullscreen={toggleFullscreen}
            onToggleNativeFullscreen={toggleNativeFullscreen}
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
        return <Game2048Nitro key={`${game.id}-${runKey}`} {...sharedProps} />;
    }
  };

  return (
    <div
      ref={stageRef}
      className="fixed inset-0 z-40 bg-[#030305] flex flex-col"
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
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl hub-glass-btn hover:border-[#ff6a00]/65 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#ff8a2b]" />
            <span className="hidden sm:inline">Back to Hub</span>
            <span className="sm:hidden">Hub</span>
          </button>

          {/* Interactive Quick Game Switcher */}
          <div ref={switcherRef} className="relative min-w-0">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setSwitcherOpen((prev) => !prev);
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
                    className={`w-3.5 h-3.5 text-[#ff8524] shrink-0 transition-transform duration-200 ${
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
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSwitch(item)}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer ${
                          current
                            ? 'bg-gradient-to-r from-[#ff1e2d]/25 to-[#ff6a00]/18 border border-[#ff6a00]/55 text-white'
                            : 'border border-transparent hover:bg-white/[0.06] text-zinc-200'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              className="w-9 h-9 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                            />
                          ) : (
                            <BrandEmblem size={36} className="rounded-lg shrink-0" />
                          )}
                          <span className="min-w-0">
                            <span className="block font-display text-xs font-bold text-white truncate">
                              {item.title}
                            </span>
                            <span className="block text-[11px] text-zinc-400">{item.category}</span>
                          </span>
                        </span>
                        {itemBest > 0 ? (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#ff8524] shrink-0">
                            <Trophy className="w-3 h-3" />
                            {itemBest.toLocaleString()}
                          </span>
                        ) : current ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff8524] shrink-0">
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
          {/* Live Skill-Based Score Milestone & Level Meter (No AFK XP) */}
          <div
            className="hidden lg:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#06060a]/90 border border-[#ff6a00]/30 shadow-inner relative"
            title={
              isScoredGame
                ? milestoneInfo.nextTargetScore
                  ? `Score ${milestoneInfo.nextTargetScore.toLocaleString()} pts to earn +${milestoneInfo.xpPerStep} XP (${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1})`
                  : `All live score milestones cleared this run! (${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP to Level ${levelInfo.level + 1})`
                : `Sandbox mode · Score in hub games & complete Skill Bounties to level up (${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP)`
            }
            aria-label={`Level ${levelInfo.level}, ${levelInfo.currentLevelXp} of ${levelInfo.nextLevelXp} XP, ${sessionXpEarned} XP earned this session`}
          >
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#ff8a2b] shrink-0" />
              <span className="font-mono-num text-[11px] font-bold text-white whitespace-nowrap">
                LVL {levelInfo.level}
              </span>
            </div>

            <div className="w-24 space-y-1">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-[#facc15] transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(levelInfo.progressPercent > 0 ? 6 : 0, levelInfo.progressPercent)}%` }}
                />
              </div>
              {isScoredGame && (
                <div className="h-[2px] rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#ff8a2b] transition-all duration-300 ease-out"
                    style={{ width: `${milestoneInfo.progressPercent}%` }}
                  />
                </div>
              )}
            </div>

            <span className="font-mono-num text-[11px] font-bold text-[#ff8a2b] whitespace-nowrap">
              {isScoredGame
                ? milestoneInfo.nextTargetScore !== null
                  ? `Next +${milestoneInfo.xpPerStep} XP @ ${milestoneInfo.nextTargetScore.toLocaleString()}`
                  : sessionXpEarned > 0
                  ? `+${sessionXpEarned} XP`
                  : 'Maxed'
                : `${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP`}
            </span>

            {xpBurst && (
              <span
                key={xpBurst.id}
                className="hub-pop-enter pointer-events-none absolute -bottom-7 right-2 px-2 py-0.5 rounded-lg hub-crimson-cta font-mono-num text-[10px] font-bold whitespace-nowrap shadow-lg"
              >
                {xpBurst.label}
              </span>
            )}
          </div>

          {isScoredGame ? (
            <div className="hidden md:flex items-center gap-3 text-xs font-mono-num text-zinc-300 px-3 py-1.5 rounded-xl bg-black/75 border border-white/[0.11] shadow-inner">
              <span>
                Score: <strong className="text-[#ff8524]">{liveScore.toLocaleString()}</strong>
              </span>
              <span className="text-zinc-600" aria-hidden="true">/</span>
              <span>
                Best: <strong className="text-white">{Math.max(bestScore, liveScore).toLocaleString()}</strong>
              </span>
              {sessionXpEarned > 0 && (
                <>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <span className="text-emerald-400 font-bold">+{sessionXpEarned} XP</span>
                </>
              )}
              {isNewBest && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  <Trophy className="w-3 h-3" /> New Best
                </span>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-xs font-mono-num text-zinc-400 px-3 py-1.5 rounded-xl bg-black/75 border border-white/[0.11] shadow-inner">
              <span>Sandbox Mode</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleRestart}
            title="Restart Game"
            aria-label={`Restart ${game.title}`}
            className="hidden sm:flex w-9 h-9 rounded-xl border border-white/12 bg-white/[0.05] hover:border-[#ff6a00] text-zinc-300 hover:text-white items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0"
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
                : 'border-white/12 bg-white/[0.05] text-zinc-300 hover:border-[#ff6a00] hover:text-[#ff8524]'
            }`}
          >
            <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="w-9 h-9 rounded-xl border border-white/12 bg-white/[0.05] hover:border-[#ff6a00] text-zinc-300 hover:text-white flex items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#ff7a1a]" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className={
              isFullscreen
                ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hub-crimson-cta text-xs font-bold text-white transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shadow-md shrink-0'
                : 'hidden sm:flex w-9 h-9 rounded-xl border border-white/12 bg-white/[0.05] hover:border-[#ff6a00] text-zinc-300 hover:text-white items-center justify-center transition-all active:scale-[0.94] cursor-pointer shrink-0'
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
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border border-[#ff6a00]/70 bg-black/75 hover:bg-gradient-to-r hover:from-[#ff1e2d] hover:to-[#ff6a00] text-xs font-bold text-[#ff8524] hover:text-white hover:border-transparent transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Stealth</span>
          </button>
        </div>
      </div>
      )}

      {/* Main Playable Viewport */}
      <div className="flex-1 min-h-0 relative">
        {renderGame()}

        {/* Subtle floating corner controls so the player can always leave fullscreen or return to hub in one click */}
        {isFullscreen && !stealthActive && (
          <div className="absolute top-3 right-3 z-40 flex items-center gap-1.5 opacity-25 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
            <button
              type="button"
              onClick={handleExit}
              aria-label="Back to Hub"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b0b10]/85 hover:bg-white/15 backdrop-blur-md border border-white/15 text-xs font-bold text-white shadow-lg transition-all active:scale-[0.96] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#ff8a2b]" />
              Hub
            </button>
            <button
              type="button"
              onClick={exitFullscreenSafe}
              aria-label="Exit Fullscreen Overlay"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b0b10]/85 hover:bg-[#ff5714] backdrop-blur-md border border-white/15 hover:border-[#ff6a00] text-xs font-bold text-white shadow-lg transition-all active:scale-[0.96] cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Fullscreen
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
