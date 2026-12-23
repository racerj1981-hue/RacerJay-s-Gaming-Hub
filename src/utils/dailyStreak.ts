import { DailyLoginStreak } from '../types';

/**
 * Escalating 7-day consecutive daily visit XP rewards.
 * Day 7 is a weekly milestone bonus; subsequent 7-day cycles add a veteran bonus.
 */
export const DAILY_STREAK_BASE_REWARDS = [35, 50, 70, 95, 125, 160, 225] as const;
export const DAILY_STREAK_CYCLE_LENGTH = DAILY_STREAK_BASE_REWARDS.length;
export const DAILY_STREAK_VETERAN_CYCLE_BONUS = 15;
export const DAILY_STREAK_MAX_REWARD_XP = 300;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function createDefaultDailyStreak(): DailyLoginStreak {
  return {
    currentStreak: 0,
    bestStreak: 0,
    lastClaimDate: null,
    totalDaysClaimed: 0,
  };
}

/**
 * Formats a Date into a local calendar YYYY-MM-DD string so daily resets align
 * with the player's local midnight rather than UTC.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) return false;
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Computes exact whole calendar days elapsed from `fromDateKey` to `toDateKey`
 * using UTC midnight math so daylight saving transitions never drift.
 */
export function diffCalendarDays(fromDateKey: string, toDateKey: string): number {
  if (!isValidDateKey(fromDateKey) || !isValidDateKey(toDateKey)) return NaN;
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Computes the bonus XP earned on a given consecutive streak day (1-indexed).
 */
export function getRewardXpForStreakDay(streakDay: number): number {
  const safeDay = Math.max(1, Math.floor(streakDay));
  const cycleIndex = (safeDay - 1) % DAILY_STREAK_CYCLE_LENGTH;
  const completedWeeks = Math.floor((safeDay - 1) / DAILY_STREAK_CYCLE_LENGTH);
  const baseXp = DAILY_STREAK_BASE_REWARDS[cycleIndex];
  const veteranBonus = completedWeeks * DAILY_STREAK_VETERAN_CYCLE_BONUS;
  return Math.min(DAILY_STREAK_MAX_REWARD_XP, baseXp + veteranBonus);
}

export function validateDailyStreak(raw: unknown): DailyLoginStreak {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultDailyStreak();
  }
  const obj = raw as Record<string, unknown>;
  const lastClaimDate = isValidDateKey(obj.lastClaimDate) ? obj.lastClaimDate : null;
  const currentStreak =
    lastClaimDate && typeof obj.currentStreak === 'number' && Number.isFinite(obj.currentStreak)
      ? Math.max(0, Math.min(36500, Math.floor(obj.currentStreak)))
      : 0;
  const bestRaw =
    typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak)
      ? Math.max(0, Math.min(36500, Math.floor(obj.bestStreak)))
      : 0;
  const totalRaw =
    typeof obj.totalDaysClaimed === 'number' && Number.isFinite(obj.totalDaysClaimed)
      ? Math.max(0, Math.min(36500, Math.floor(obj.totalDaysClaimed)))
      : 0;

  return {
    currentStreak,
    bestStreak: Math.max(bestRaw, currentStreak),
    lastClaimDate,
    totalDaysClaimed: Math.max(totalRaw, currentStreak),
  };
}

export interface DailyStreakCycleSlot {
  dayNumber: number;
  cycleDay: number;
  xpReward: number;
  isMilestone: boolean;
  state: 'claimed' | 'available' | 'locked';
}

export interface DailyStreakStatus {
  claimedToday: boolean;
  canClaimToday: boolean;
  streakBroken: boolean;
  effectiveStreak: number;
  nextClaimStreak: number;
  todayRewardXp: number;
  tomorrowRewardXp: number;
  cycleNumber: number;
  cycleDays: DailyStreakCycleSlot[];
}

/**
 * Computes the live status of a player's daily login streak for `todayKey`,
 * including whether today's bonus can be claimed and the 7-day visual track.
 */
export function getDailyStreakStatus(
  streak: DailyLoginStreak,
  todayKey: string = getLocalDateKey()
): DailyStreakStatus {
  const safe = validateDailyStreak(streak);
  const diff = safe.lastClaimDate ? diffCalendarDays(safe.lastClaimDate, todayKey) : null;

  const claimedToday = diff === 0;
  // Guard against clock skew backwards: if lastClaimDate is in the future (diff < 0), treat as already claimed today
  const canClaimToday = diff === null || diff >= 1;
  const isConsecutive = diff === 1;
  const streakBroken = diff !== null && diff > 1 && safe.currentStreak > 0;

  let effectiveStreak = 0;
  if (claimedToday || (diff !== null && diff < 0)) {
    effectiveStreak = Math.max(1, safe.currentStreak);
  } else if (isConsecutive) {
    effectiveStreak = Math.max(1, safe.currentStreak);
  } else {
    effectiveStreak = 0;
  }

  const nextClaimStreak = claimedToday || !canClaimToday ? effectiveStreak + 1 : effectiveStreak + 1;
  const todayRewardXp = canClaimToday
    ? getRewardXpForStreakDay(effectiveStreak + 1)
    : getRewardXpForStreakDay(Math.max(1, effectiveStreak));
  const tomorrowRewardXp = getRewardXpForStreakDay(
    canClaimToday ? effectiveStreak + 2 : effectiveStreak + 1
  );

  // Anchor the 7-day visual ladder on the current active week cycle
  const anchorDay = canClaimToday ? effectiveStreak + 1 : Math.max(1, effectiveStreak);
  const cycleIndexZeroBased = Math.floor((anchorDay - 1) / DAILY_STREAK_CYCLE_LENGTH);
  const cycleStartDay = cycleIndexZeroBased * DAILY_STREAK_CYCLE_LENGTH + 1;

  const cycleDays: DailyStreakCycleSlot[] = [];
  for (let i = 0; i < DAILY_STREAK_CYCLE_LENGTH; i += 1) {
    const dayNumber = cycleStartDay + i;
    const cycleDay = i + 1;
    let state: DailyStreakCycleSlot['state'] = 'locked';
    if (dayNumber <= effectiveStreak) {
      state = 'claimed';
    } else if (canClaimToday && dayNumber === effectiveStreak + 1) {
      state = 'available';
    }
    cycleDays.push({
      dayNumber,
      cycleDay,
      xpReward: getRewardXpForStreakDay(dayNumber),
      isMilestone: cycleDay === DAILY_STREAK_CYCLE_LENGTH,
      state,
    });
  }

  return {
    claimedToday: claimedToday || !canClaimToday,
    canClaimToday,
    streakBroken,
    effectiveStreak,
    nextClaimStreak,
    todayRewardXp,
    tomorrowRewardXp,
    cycleNumber: cycleIndexZeroBased + 1,
    cycleDays,
  };
}

/**
 * Claims today's consecutive daily login bonus. Idempotent on the same calendar day.
 */
export function claimDailyLoginStreak(
  streak: DailyLoginStreak,
  todayKey: string = getLocalDateKey()
): {
  claimed: boolean;
  xpGained: number;
  newStreakCount: number;
  updatedStreak: DailyLoginStreak;
} {
  const safe = validateDailyStreak(streak);
  const status = getDailyStreakStatus(safe, todayKey);

  if (!status.canClaimToday) {
    return {
      claimed: false,
      xpGained: 0,
      newStreakCount: status.effectiveStreak,
      updatedStreak: safe,
    };
  }

  const newStreakCount = status.effectiveStreak + 1;
  const xpGained = getRewardXpForStreakDay(newStreakCount);
  const updatedStreak: DailyLoginStreak = {
    currentStreak: newStreakCount,
    bestStreak: Math.max(safe.bestStreak, newStreakCount),
    lastClaimDate: todayKey,
    totalDaysClaimed: safe.totalDaysClaimed + 1,
  };

  return {
    claimed: true,
    xpGained,
    newStreakCount,
    updatedStreak,
  };
}

/**
 * Merges two DailyLoginStreak records non-destructively (local + cloud save).
 */
export function mergeDailyStreaks(
  primary: DailyLoginStreak,
  secondary: DailyLoginStreak
): DailyLoginStreak {
  const a = validateDailyStreak(primary);
  const b = validateDailyStreak(secondary);

  let latestDate: string | null = a.lastClaimDate;
  let currentStreak = a.currentStreak;

  if (b.lastClaimDate && (!a.lastClaimDate || b.lastClaimDate > a.lastClaimDate)) {
    latestDate = b.lastClaimDate;
    currentStreak = b.currentStreak;
  } else if (a.lastClaimDate && b.lastClaimDate && a.lastClaimDate === b.lastClaimDate) {
    currentStreak = Math.max(a.currentStreak, b.currentStreak);
  }

  return {
    currentStreak,
    bestStreak: Math.max(a.bestStreak, b.bestStreak, currentStreak),
    lastClaimDate: latestDate,
    totalDaysClaimed: Math.max(a.totalDaysClaimed, b.totalDaysClaimed, currentStreak),
  };
}
