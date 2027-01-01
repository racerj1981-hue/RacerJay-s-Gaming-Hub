import { GameId, GameMeta, HubSaveData, SkillBounty } from '../types';

export interface ScoreMilestoneConfig {
  /** Score increment needed for each live mid-run XP reward (null = sandbox game with no hub score) */
  step: number | null;
  /** XP granted each time the player crosses a score milestone step */
  xpPerStep: number;
  /** Max live score milestone steps awarded in a single run */
  maxStepsPerRun: number;
  /** Minimum score required for a run to count as a scored session & earn completion XP */
  minQualifyingScore: number;
}

export const NEW_BEST_XP_BONUS = 25;
export const ACTIVE_PLAY_INTERVAL_SECONDS = 15;
export const ACTIVE_PLAY_MAX_TICKS_PER_RUN = 240;

export const GAME_SCORE_RULES: Record<GameId, ScoreMilestoneConfig> = {
  shiesty: { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  'drive-mad-original': { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  'drive-mad': { step: 100, xpPerStep: 12, maxStepsPerRun: 10, minQualifyingScore: 50 },
  'geometry-dash': { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  slope: { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  ovo: { step: 100, xpPerStep: 20, maxStepsPerRun: 12, minQualifyingScore: 100 },
  'portal-2': { step: 150, xpPerStep: 20, maxStepsPerRun: 10, minQualifyingScore: 100 },
  'portal-2-source': { step: 250, xpPerStep: 25, maxStepsPerRun: 8, minQualifyingScore: 150 },
  'scritchy-scratchy': { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  dirtillion: { step: null, xpPerStep: 0, maxStepsPerRun: 0, minQualifyingScore: 0 },
  'nitro-drift': { step: 150, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 100 },
  'rocket-bounce': { step: 125, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 75 },
  'joker-deck': { step: 300, xpPerStep: 15, maxStepsPerRun: 10, minQualifyingScore: 150 },
  'pulse-orbit': { step: 100, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 50 },
  'meteor-defense': { step: 120, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 80 },
  'apex-breaker': { step: 120, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 80 },
  'turbo-snake': { step: 75, xpPerStep: 10, maxStepsPerRun: 10, minQualifyingScore: 40 },
  'nitro-2048': { step: 250, xpPerStep: 12, maxStepsPerRun: 10, minQualifyingScore: 120 },
  'apex-survivor': { step: 200, xpPerStep: 14, maxStepsPerRun: 12, minQualifyingScore: 100 },
  'stack-rush': { step: 350, xpPerStep: 14, maxStepsPerRun: 12, minQualifyingScore: 150 },
  'bastion-td': { step: 250, xpPerStep: 15, maxStepsPerRun: 12, minQualifyingScore: 100 },
  'block-blast': { step: 250, xpPerStep: 14, maxStepsPerRun: 12, minQualifyingScore: 100 },
  'stack-game': { step: 5, xpPerStep: 12, maxStepsPerRun: 12, minQualifyingScore: 3 },
};

/**
 * Returns true for EVERY game in the hub so playing any title reliably grants
 * live Active Play XP (in addition to score milestones, new bests, and bounties).
 */
export function supportsActivePlayXp(_gameId: GameId): boolean {
  return true;
}

/**
 * Evaluates live Active Play XP ticks for embedded / external games.
 * Requires verified active gameplay seconds (0 active seconds = 0 XP).
 * Rewards escalate smoothly across consecutive active play intervals:
 * Ticks 1-2: +20 XP, Ticks 3-5: +25 XP, Ticks 6+: +30 XP.
 */
export function evaluateActivePlayXpTick(
  activeSeconds: number,
  claimedTicks: number,
  intervalSec = ACTIVE_PLAY_INTERVAL_SECONDS
): {
  xpGained: number;
  newClaimedTicks: number;
  secondsUntilNext: number;
  progressPercent: number;
  nextRewardXp: number;
  maxed: boolean;
} {
  const safeInterval = Math.max(5, Math.floor(intervalSec));
  const safeSeconds = Math.max(0, Math.floor(activeSeconds));
  const safeClaimed = Math.max(0, Math.min(ACTIVE_PLAY_MAX_TICKS_PER_RUN, Math.floor(claimedTicks)));

  const rewardForTick = (tickNumber: number): number => {
    if (tickNumber <= 2) return 20;
    if (tickNumber <= 5) return 25;
    return 30;
  };

  const reachedTicks = Math.min(ACTIVE_PLAY_MAX_TICKS_PER_RUN, Math.floor(safeSeconds / safeInterval));
  const deltaTicks = Math.max(0, reachedTicks - safeClaimed);
  let xpGained = 0;
  for (let i = 1; i <= deltaTicks; i += 1) {
    xpGained += rewardForTick(safeClaimed + i);
  }
  const newClaimedTicks = safeClaimed + deltaTicks;

  if (newClaimedTicks >= ACTIVE_PLAY_MAX_TICKS_PER_RUN) {
    return {
      xpGained,
      newClaimedTicks,
      secondsUntilNext: 0,
      progressPercent: 100,
      nextRewardXp: 0,
      maxed: true,
    };
  }

  const secondsIntoCurrent = safeSeconds - newClaimedTicks * safeInterval;
  const secondsUntilNext = Math.max(1, safeInterval - secondsIntoCurrent);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((secondsIntoCurrent / safeInterval) * 100))
  );

  return {
    xpGained,
    newClaimedTicks,
    secondsUntilNext,
    progressPercent,
    nextRewardXp: rewardForTick(newClaimedTicks + 1),
    maxed: false,
  };
}

export const SKILL_BOUNTIES: SkillBounty[] = [
  {
    id: 'bounty-drive-mad-150',
    title: 'Bridge Runner',
    description: 'Score 150+ points in Drive Mad.',
    gameId: 'drive-mad',
    targetScore: 150,
    xpReward: 40,
    tier: 'Bronze',
  },
  {
    id: 'bounty-drive-mad-400',
    title: 'Stunt Champion',
    description: 'Score 400+ points in Drive Mad.',
    gameId: 'drive-mad',
    targetScore: 400,
    xpReward: 90,
    tier: 'Gold',
  },
  {
    id: 'bounty-nitro-drift-300',
    title: 'Midnight Drifter',
    description: 'Score 300+ points in Nitro Drift GT.',
    gameId: 'nitro-drift',
    targetScore: 300,
    xpReward: 40,
    tier: 'Bronze',
  },
  {
    id: 'bounty-nitro-drift-1000',
    title: 'Apex Velocity',
    description: 'Score 1,000+ points in Nitro Drift GT.',
    gameId: 'nitro-drift',
    targetScore: 1000,
    xpReward: 90,
    tier: 'Gold',
  },
  {
    id: 'bounty-rocket-250',
    title: 'Stratosphere Launch',
    description: 'Reach 250+ points in Rocket Bounce.',
    gameId: 'rocket-bounce',
    targetScore: 250,
    xpReward: 40,
    tier: 'Bronze',
  },
  {
    id: 'bounty-joker-500',
    title: 'High Roller Hand',
    description: 'Score 500+ points in Joker Deck.',
    gameId: 'joker-deck',
    targetScore: 500,
    xpReward: 50,
    tier: 'Silver',
  },
  {
    id: 'bounty-joker-1500',
    title: 'Ante Crusher',
    description: 'Score 1,500+ points in Joker Deck.',
    gameId: 'joker-deck',
    targetScore: 1500,
    xpReward: 100,
    tier: 'Gold',
  },
  {
    id: 'bounty-pulse-200',
    title: 'Locked to the Beat',
    description: 'Score 200+ points in Pulse Orbit.',
    gameId: 'pulse-orbit',
    targetScore: 200,
    xpReward: 40,
    tier: 'Bronze',
  },
  {
    id: 'bounty-meteor-300',
    title: 'Starfighter Ace',
    description: 'Score 300+ points in Meteor Defense.',
    gameId: 'meteor-defense',
    targetScore: 300,
    xpReward: 45,
    tier: 'Silver',
  },
  {
    id: 'bounty-breaker-300',
    title: 'Prism Shatterer',
    description: 'Score 300+ points in Apex Brick Breaker.',
    gameId: 'apex-breaker',
    targetScore: 300,
    xpReward: 45,
    tier: 'Silver',
  },
  {
    id: 'bounty-snake-150',
    title: 'Viper Reflex',
    description: 'Score 150+ points in Turbo Snake 360.',
    gameId: 'turbo-snake',
    targetScore: 150,
    xpReward: 40,
    tier: 'Bronze',
  },
  {
    id: 'bounty-2048-512',
    title: 'Reactor 512',
    description: 'Reach 512+ points in 2048 Nitro.',
    gameId: 'nitro-2048',
    targetScore: 512,
    xpReward: 45,
    tier: 'Silver',
  },
  {
    id: 'bounty-2048-2048',
    title: 'Core Meltdown',
    description: 'Reach 2,048+ points in 2048 Nitro.',
    gameId: 'nitro-2048',
    targetScore: 2048,
    xpReward: 100,
    tier: 'Gold',
  },
  {
    id: 'bounty-ovo-300',
    title: 'Parkour Runner',
    description: 'Reach Level 3+ (300 pts) in OvO Parkour.',
    gameId: 'ovo',
    targetScore: 300,
    xpReward: 60,
    tier: 'Silver',
  },
  {
    id: 'bounty-portal2-450',
    title: 'Thinking With Portals',
    description: 'Clear 3+ Aperture Test Chambers (450 pts) in Portal 2.',
    gameId: 'portal-2',
    targetScore: 450,
    xpReward: 70,
    tier: 'Silver',
  },
  {
    id: 'bounty-portal2-source-500',
    title: 'Source Chamber Architect',
    description: 'Clear 2+ 3D Source .vmf Chambers (500 pts) in Portal 2: Source.',
    gameId: 'portal-2-source',
    targetScore: 500,
    xpReward: 75,
    tier: 'Silver',
  },
  {
    id: 'bounty-scritchy-2m',
    title: 'Golden Scratcher',
    description: 'Play 2+ active minutes in Scritchy Scratchy.',
    gameId: 'scritchy-scratchy',
    targetPlaySeconds: 120,
    xpReward: 55,
    tier: 'Silver',
  },
  {
    id: 'bounty-scritchy-10m',
    title: 'Super Jackpot Mogul',
    description: 'Play 10+ active minutes in Scritchy Scratchy.',
    gameId: 'scritchy-scratchy',
    targetPlaySeconds: 600,
    xpReward: 110,
    tier: 'Gold',
  },
  {
    id: 'bounty-reaction-260',
    title: 'F1 Lights Out',
    description: 'Record a reaction time under 260ms in the F1 Reflex Tester.',
    targetMs: 260,
    xpReward: 60,
    tier: 'Silver',
  },
  {
    id: 'bounty-apex-survivor-800',
    title: 'Arena Survivor',
    description: 'Score 800+ points in Apex Survivor.',
    gameId: 'apex-survivor',
    targetScore: 800,
    xpReward: 65,
    tier: 'Silver',
  },
  {
    id: 'bounty-stack-rush-2000',
    title: 'Quad Blast Master',
    description: 'Score 2,000+ points in Stack Rush.',
    gameId: 'stack-rush',
    targetScore: 2000,
    xpReward: 70,
    tier: 'Silver',
  },
  {
    id: 'bounty-bastion-td-1500',
    title: 'Bastion Commander',
    description: 'Score 1,500+ points defending the core in Bastion TD.',
    gameId: 'bastion-td',
    targetScore: 1500,
    xpReward: 85,
    tier: 'Gold',
  },
  {
    id: 'bounty-block-blast-1500',
    title: 'Block Blaster',
    description: 'Score 1,500+ points in Block Blast.',
    gameId: 'block-blast',
    targetScore: 1500,
    xpReward: 70,
    tier: 'Silver',
  },
  {
    id: 'bounty-stack-game-25',
    title: 'Skyscraper Stacker',
    description: 'Stack 25+ blocks in a single run of Stack.',
    gameId: 'stack-game',
    targetScore: 25,
    xpReward: 65,
    tier: 'Silver',
  },
  {
    id: 'bounty-typing-60wpm',
    title: 'Nitro Keystroke',
    description: 'Hit 60+ net WPM in the Typing Sprint tool.',
    targetWpm: 60,
    xpReward: 55,
    tier: 'Silver',
  },
];

/**
 * Evaluates live mid-run score milestones. Sitting AFK at 0 score always returns 0 XP.
 */
export function evaluateLiveScoreMilestone(
  gameId: GameId,
  score: number,
  claimedSteps: number
): {
  xpGained: number;
  newClaimedSteps: number;
  nextTargetScore: number | null;
  progressPercent: number;
  xpPerStep: number;
} {
  const rule = GAME_SCORE_RULES[gameId];
  if (!rule || rule.step === null || rule.step <= 0) {
    return {
      xpGained: 0,
      newClaimedSteps: 0,
      nextTargetScore: null,
      progressPercent: 0,
      xpPerStep: 0,
    };
  }

  const safeScore = Math.max(0, Math.floor(score));
  const safeClaimed = Math.max(0, Math.min(rule.maxStepsPerRun, Math.floor(claimedSteps)));
  const reachedSteps = Math.min(rule.maxStepsPerRun, Math.floor(safeScore / rule.step));
  const deltaSteps = Math.max(0, reachedSteps - safeClaimed);
  const newClaimedSteps = safeClaimed + deltaSteps;
  const xpGained = deltaSteps * rule.xpPerStep;

  if (newClaimedSteps >= rule.maxStepsPerRun) {
    return {
      xpGained,
      newClaimedSteps,
      nextTargetScore: null,
      progressPercent: 100,
      xpPerStep: rule.xpPerStep,
    };
  }

  const prevFloor = newClaimedSteps * rule.step;
  const nextTargetScore = (newClaimedSteps + 1) * rule.step;
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round(((safeScore - prevFloor) / rule.step) * 100))
  );

  return {
    xpGained,
    newClaimedSteps,
    nextTargetScore,
    progressPercent,
    xpPerStep: rule.xpPerStep,
  };
}

/**
 * Computes end-of-run completion XP strictly from actual scored gameplay (0 XP if AFK or below threshold).
 */
export function computeSkillRunXp(
  game: Pick<GameMeta, 'id' | 'xpPerRun' | 'dailyPick'>,
  finalScore: number,
  isFullRunCompletion: boolean
): number {
  const rule = GAME_SCORE_RULES[game.id];
  if (!rule || rule.step === null) return 0;

  const safeScore = Math.max(0, Math.floor(finalScore));
  if (safeScore < rule.minQualifyingScore) {
    return 0;
  }

  // Scale completion XP by how well the player actually performed above the qualifying floor
  const performanceScale = Math.min(1.5, Math.max(0.5, safeScore / (rule.step * 2)));
  const baseCompletion = isFullRunCompletion
    ? Math.round(game.xpPerRun * 0.55 * performanceScale)
    : Math.round(game.xpPerRun * 0.25 * performanceScale);
  const dailyBonus = isFullRunCompletion && game.dailyPick ? 15 : 0;

  return Math.max(5, baseCompletion + dailyBonus);
}

/**
 * Evaluates skill bounties newly completed from high scores, live scores, active playtime, or F1 reflex time.
 */
export function evaluateNewBounties(
  save: HubSaveData,
  liveOverride?: { gameId: GameId; score: number }
): SkillBounty[] {
  const done = new Set(save.completedBounties);
  const newlyCompleted: SkillBounty[] = [];

  for (const bounty of SKILL_BOUNTIES) {
    if (done.has(bounty.id)) continue;

    if (bounty.gameId && bounty.targetScore !== undefined) {
      const savedBest = save.highScores[bounty.gameId] ?? 0;
      const liveScore = liveOverride && liveOverride.gameId === bounty.gameId ? liveOverride.score : 0;
      if (Math.max(savedBest, liveScore) >= bounty.targetScore) {
        newlyCompleted.push(bounty);
      }
    } else if (bounty.gameId && bounty.targetPlaySeconds !== undefined) {
      const savedSeconds = save.gamePlaySeconds?.[bounty.gameId] ?? 0;
      if (savedSeconds >= bounty.targetPlaySeconds) {
        newlyCompleted.push(bounty);
      }
    } else if (bounty.targetMs !== undefined) {
      if (save.bestReactionMs !== null && save.bestReactionMs < bounty.targetMs) {
        newlyCompleted.push(bounty);
      }
    } else if (bounty.targetWpm !== undefined) {
      if (typeof save.bestWpm === 'number' && save.bestWpm >= bounty.targetWpm) {
        newlyCompleted.push(bounty);
      }
    }
  }

  return newlyCompleted;
}

/**
 * Computes skill-based XP for an F1 Reflex Tester attempt (0 XP for slow/AFK clicks).
 */
export function computeReactionSkillXp(
  ms: number,
  prevBestMs: number | null
): { xpGained: number; isNewBest: boolean } {
  const safeMs = Math.max(1, Math.round(ms));
  if (safeMs >= 350) {
    return { xpGained: 0, isNewBest: false };
  }
  const isNewBest = prevBestMs === null || safeMs < prevBestMs;
  const speedXp = safeMs < 220 ? 20 : safeMs < 260 ? 15 : 8;
  const recordBonus = isNewBest ? 10 : 0;
  return { xpGained: speedXp + recordBonus, isNewBest };
}
