import { DailyQuestProgressState, GameId } from '../types';
import { getLocalDateKey } from './dailyStreak';

export type DailyQuestMetric = 'playSeconds' | 'uniqueGames' | 'sessions' | 'peakScore';

export interface DailyQuestDef {
  id: string;
  slot: 1 | 2 | 3;
  title: string;
  description: string;
  metric: DailyQuestMetric;
  target: number;
  xpReward: number;
}

export interface EvaluatedDailyQuest {
  quest: DailyQuestDef;
  current: number;
  target: number;
  progressPercent: number;
  progressLabel: string;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface EvaluatedDailyQuests {
  date: string;
  quests: EvaluatedDailyQuest[];
  completedCount: number;
  claimedCount: number;
  claimableCount: number;
  allQuestsClaimed: boolean;
  sweepClaimed: boolean;
  sweepClaimable: boolean;
  sweepXpReward: number;
  totalClaimableActions: number;
}

export const DAILY_SWEEP_XP_REWARD = 150;

const SLOT_1_PLAYTIME_POOL: DailyQuestDef[] = [
  {
    id: 'dq-play-90s',
    slot: 1,
    title: 'Warm-Up Lap',
    description: 'Play any game for 90 seconds today.',
    metric: 'playSeconds',
    target: 90,
    xpReward: 55,
  },
  {
    id: 'dq-play-2m',
    slot: 1,
    title: 'Track Session',
    description: 'Log 2 minutes of active gameplay today.',
    metric: 'playSeconds',
    target: 120,
    xpReward: 70,
  },
  {
    id: 'dq-play-4m',
    slot: 1,
    title: 'Endurance Stint',
    description: 'Log 4 minutes of active gameplay today.',
    metric: 'playSeconds',
    target: 240,
    xpReward: 105,
  },
];

const SLOT_2_EXPLORER_POOL: DailyQuestDef[] = [
  {
    id: 'dq-games-2',
    slot: 2,
    title: 'Multi-Class Driver',
    description: 'Play 2 different games today.',
    metric: 'uniqueGames',
    target: 2,
    xpReward: 65,
  },
  {
    id: 'dq-games-3',
    slot: 2,
    title: 'Circuit Explorer',
    description: 'Try 3 different games in the hub today.',
    metric: 'uniqueGames',
    target: 3,
    xpReward: 95,
  },
  {
    id: 'dq-sessions-2',
    slot: 2,
    title: 'Back-to-Back Runs',
    description: 'Finish 2 scored game runs today.',
    metric: 'sessions',
    target: 2,
    xpReward: 75,
  },
];

const SLOT_3_SCORE_POOL: DailyQuestDef[] = [
  {
    id: 'dq-score-100',
    slot: 3,
    title: 'First Points',
    description: 'Hit a score of 100+ in any scored game today.',
    metric: 'peakScore',
    target: 100,
    xpReward: 65,
  },
  {
    id: 'dq-score-250',
    slot: 3,
    title: 'Score Chaser',
    description: 'Hit a score of 250+ in any scored game today.',
    metric: 'peakScore',
    target: 250,
    xpReward: 90,
  },
  {
    id: 'dq-score-500',
    slot: 3,
    title: 'Apex High Score',
    description: 'Score 500+ in a single run today.',
    metric: 'peakScore',
    target: 500,
    xpReward: 125,
  },
];

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function createDefaultDailyQuests(
  dateKey: string = getLocalDateKey()
): DailyQuestProgressState {
  return {
    date: dateKey,
    playSecondsToday: 0,
    gamesPlayedToday: [],
    sessionsToday: 0,
    peakScoreToday: 0,
    claimedQuestIds: [],
    sweepClaimed: false,
  };
}

/**
 * Deterministically picks 3 balanced daily quests for a given YYYY-MM-DD local date.
 */
export function getDailyQuestsForDate(
  dateKey: string = getLocalDateKey()
): DailyQuestDef[] {
  const seed = hashDateKey(dateKey);
  const q1 = SLOT_1_PLAYTIME_POOL[seed % SLOT_1_PLAYTIME_POOL.length];
  const q2 = SLOT_2_EXPLORER_POOL[Math.floor(seed / 7) % SLOT_2_EXPLORER_POOL.length];
  const q3 = SLOT_3_SCORE_POOL[Math.floor(seed / 31) % SLOT_3_SCORE_POOL.length];
  return [q1, q2, q3];
}

/**
 * Ensures the daily quest progress belongs to `todayKey`; automatically rolls over
 * cleanly to a fresh slate when a new calendar day starts.
 */
export function ensureDailyQuestsForDate(
  state: DailyQuestProgressState | undefined | null,
  todayKey: string = getLocalDateKey()
): DailyQuestProgressState {
  if (!state || state.date !== todayKey) {
    return createDefaultDailyQuests(todayKey);
  }
  return state;
}

export function validateDailyQuests(
  raw: unknown,
  todayKey: string = getLocalDateKey()
): DailyQuestProgressState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultDailyQuests(todayKey);
  }
  const obj = raw as Record<string, unknown>;
  const date =
    typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
      ? obj.date
      : todayKey;

  if (date !== todayKey) {
    return createDefaultDailyQuests(todayKey);
  }

  const playSecondsToday =
    typeof obj.playSecondsToday === 'number' && Number.isFinite(obj.playSecondsToday)
      ? Math.max(0, Math.min(86_400, Math.floor(obj.playSecondsToday)))
      : 0;
  const gamesPlayedToday = Array.isArray(obj.gamesPlayedToday)
    ? Array.from(
        new Set(
          obj.gamesPlayedToday.filter(
            (id): id is GameId => typeof id === 'string' && id.length > 0 && id.length <= 32
          )
        )
      ).slice(0, 24)
    : [];
  const sessionsToday =
    typeof obj.sessionsToday === 'number' && Number.isFinite(obj.sessionsToday)
      ? Math.max(0, Math.min(999, Math.floor(obj.sessionsToday)))
      : 0;
  const peakScoreToday =
    typeof obj.peakScoreToday === 'number' && Number.isFinite(obj.peakScoreToday)
      ? Math.max(0, Math.min(100_000_000, Math.round(obj.peakScoreToday)))
      : 0;
  const claimedQuestIds = Array.isArray(obj.claimedQuestIds)
    ? Array.from(
        new Set(obj.claimedQuestIds.filter((id): id is string => typeof id === 'string'))
      ).slice(0, 6)
    : [];
  const sweepClaimed = typeof obj.sweepClaimed === 'boolean' ? obj.sweepClaimed : false;

  return {
    date,
    playSecondsToday,
    gamesPlayedToday,
    sessionsToday,
    peakScoreToday,
    claimedQuestIds,
    sweepClaimed,
  };
}

export function mergeDailyQuests(
  primary: DailyQuestProgressState,
  secondary: DailyQuestProgressState
): DailyQuestProgressState {
  if (primary.date > secondary.date) return primary;
  if (secondary.date > primary.date) return secondary;
  return {
    date: primary.date,
    playSecondsToday: Math.max(primary.playSecondsToday, secondary.playSecondsToday),
    gamesPlayedToday: Array.from(
      new Set([...primary.gamesPlayedToday, ...secondary.gamesPlayedToday])
    ).slice(0, 24),
    sessionsToday: Math.max(primary.sessionsToday, secondary.sessionsToday),
    peakScoreToday: Math.max(primary.peakScoreToday, secondary.peakScoreToday),
    claimedQuestIds: Array.from(
      new Set([...primary.claimedQuestIds, ...secondary.claimedQuestIds])
    ).slice(0, 6),
    sweepClaimed: primary.sweepClaimed || secondary.sweepClaimed,
  };
}

export function recordQuestPlayTime(
  state: DailyQuestProgressState | undefined,
  deltaSeconds: number,
  gameId?: GameId,
  todayKey: string = getLocalDateKey()
): DailyQuestProgressState {
  const base = ensureDailyQuestsForDate(state, todayKey);
  const safeDelta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.round(deltaSeconds)) : 0;
  const nextGames =
    gameId && !base.gamesPlayedToday.includes(gameId)
      ? [...base.gamesPlayedToday, gameId].slice(0, 24)
      : base.gamesPlayedToday;

  if (safeDelta <= 0 && nextGames === base.gamesPlayedToday) {
    return base;
  }

  return {
    ...base,
    playSecondsToday: Math.min(86_400, base.playSecondsToday + safeDelta),
    gamesPlayedToday: nextGames,
  };
}

export function recordQuestGameActivity(
  state: DailyQuestProgressState | undefined,
  gameId: GameId,
  score: number,
  countedSession: boolean,
  todayKey: string = getLocalDateKey()
): DailyQuestProgressState {
  const base = ensureDailyQuestsForDate(state, todayKey);
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  const nextGames = base.gamesPlayedToday.includes(gameId)
    ? base.gamesPlayedToday
    : [...base.gamesPlayedToday, gameId].slice(0, 24);
  const nextSessions = base.sessionsToday + (countedSession ? 1 : 0);
  const nextPeak = Math.max(base.peakScoreToday, safeScore);

  if (
    nextGames === base.gamesPlayedToday &&
    nextSessions === base.sessionsToday &&
    nextPeak === base.peakScoreToday
  ) {
    return base;
  }

  return {
    ...base,
    gamesPlayedToday: nextGames,
    sessionsToday: nextSessions,
    peakScoreToday: nextPeak,
  };
}

function formatQuestProgressLabel(
  metric: DailyQuestMetric,
  current: number,
  target: number
): string {
  const clamped = Math.min(current, target);
  if (metric === 'playSeconds') {
    const fmt = (s: number) =>
      s >= 60
        ? s % 60 === 0
          ? `${Math.floor(s / 60)}m`
          : `${Math.floor(s / 60)}m ${s % 60}s`
        : `${s}s`;
    return `${fmt(clamped)} / ${fmt(target)}`;
  }
  if (metric === 'uniqueGames') {
    return `${clamped} / ${target} games`;
  }
  if (metric === 'sessions') {
    return `${clamped} / ${target} runs`;
  }
  return `${clamped.toLocaleString()} / ${target.toLocaleString()} pts`;
}

export function evaluateDailyQuests(
  state: DailyQuestProgressState | undefined,
  todayKey: string = getLocalDateKey()
): EvaluatedDailyQuests {
  const current = ensureDailyQuestsForDate(state, todayKey);
  const defs = getDailyQuestsForDate(todayKey);
  const claimedSet = new Set(current.claimedQuestIds);

  const quests: EvaluatedDailyQuest[] = defs.map((quest) => {
    let rawValue = 0;
    if (quest.metric === 'playSeconds') rawValue = current.playSecondsToday;
    else if (quest.metric === 'uniqueGames') rawValue = current.gamesPlayedToday.length;
    else if (quest.metric === 'sessions') rawValue = current.sessionsToday;
    else if (quest.metric === 'peakScore') rawValue = current.peakScoreToday;

    const completed = rawValue >= quest.target;
    const claimed = claimedSet.has(quest.id);
    const claimable = completed && !claimed;
    const progressPercent = Math.min(100, Math.round((rawValue / Math.max(1, quest.target)) * 100));

    return {
      quest,
      current: Math.min(rawValue, quest.target),
      target: quest.target,
      progressPercent,
      progressLabel: formatQuestProgressLabel(quest.metric, rawValue, quest.target),
      completed,
      claimed,
      claimable,
    };
  });

  const completedCount = quests.filter((q) => q.completed).length;
  const claimedCount = quests.filter((q) => q.claimed).length;
  const claimableCount = quests.filter((q) => q.claimable).length;
  const allQuestsClaimed = claimedCount === quests.length;
  const sweepClaimable = allQuestsClaimed && !current.sweepClaimed;

  return {
    date: todayKey,
    quests,
    completedCount,
    claimedCount,
    claimableCount,
    allQuestsClaimed,
    sweepClaimed: current.sweepClaimed,
    sweepClaimable,
    sweepXpReward: DAILY_SWEEP_XP_REWARD,
    totalClaimableActions: claimableCount + (sweepClaimable ? 1 : 0),
  };
}

export function claimDailyQuestReward(
  state: DailyQuestProgressState | undefined,
  questId: string,
  todayKey: string = getLocalDateKey()
): {
  claimed: boolean;
  updated: DailyQuestProgressState;
  xpReward: number;
  questTitle: string;
} {
  const current = ensureDailyQuestsForDate(state, todayKey);
  const evaluated = evaluateDailyQuests(current, todayKey);
  const match = evaluated.quests.find((q) => q.quest.id === questId);
  if (!match || !match.claimable) {
    return {
      claimed: false,
      updated: current,
      xpReward: 0,
      questTitle: match?.quest.title ?? '',
    };
  }

  return {
    claimed: true,
    updated: {
      ...current,
      claimedQuestIds: [...current.claimedQuestIds, questId],
    },
    xpReward: match.quest.xpReward,
    questTitle: match.quest.title,
  };
}

export function claimDailySweepChest(
  state: DailyQuestProgressState | undefined,
  todayKey: string = getLocalDateKey()
): {
  claimed: boolean;
  updated: DailyQuestProgressState;
  xpReward: number;
} {
  const current = ensureDailyQuestsForDate(state, todayKey);
  const evaluated = evaluateDailyQuests(current, todayKey);
  if (!evaluated.sweepClaimable) {
    return {
      claimed: false,
      updated: current,
      xpReward: 0,
    };
  }

  return {
    claimed: true,
    updated: {
      ...current,
      sweepClaimed: true,
    },
    xpReward: DAILY_SWEEP_XP_REWARD,
  };
}

/**
 * Formats the remaining time until the user's next local midnight reset (e.g. "14h 12m", "42m", "<1m").
 */
export function formatTimeUntilLocalMidnight(now: Date = new Date()): string {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) return '<1m';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

