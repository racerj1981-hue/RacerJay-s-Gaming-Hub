import { DailyActivityEntry } from '../types';

export const MAX_DAILY_ACTIVITY_DAYS = 14;
export const CHART_WINDOW_DAYS = 7;
export const MAX_DAILY_PLAY_SECONDS = 86_400; // 24 hours cap per day
export const MAX_DAILY_HIGH_SCORE = 100_000_000;
export const MAX_DAILY_SESSIONS = 10_000;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface DailyChartPoint {
  date: string;
  label: string;
  fullDate: string;
  isToday: boolean;
  playSeconds: number;
  minutes: number;
  highScore: number;
  sessions: number;
}

export interface Activity7DaySummary {
  totalMinutes: number;
  totalSeconds: number;
  peakScore: number;
  peakScoreDateLabel: string | null;
  activeDays: number;
  totalSessions: number;
  avgMinutesPerActiveDay: number;
  hasAnyData: boolean;
}

export function isValidActivityDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getLocalActivityDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function validateDailyActivity(raw: unknown): DailyActivityEntry[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, DailyActivityEntry>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<DailyActivityEntry>;
    if (!isValidActivityDateKey(obj.date)) continue;

    const playSeconds =
      typeof obj.playSeconds === 'number' && Number.isFinite(obj.playSeconds)
        ? Math.max(0, Math.min(MAX_DAILY_PLAY_SECONDS, Math.round(obj.playSeconds)))
        : 0;
    const highScore =
      typeof obj.highScore === 'number' && Number.isFinite(obj.highScore)
        ? Math.max(0, Math.min(MAX_DAILY_HIGH_SCORE, Math.round(obj.highScore)))
        : 0;
    const sessions =
      typeof obj.sessions === 'number' && Number.isFinite(obj.sessions)
        ? Math.max(0, Math.min(MAX_DAILY_SESSIONS, Math.round(obj.sessions)))
        : 0;

    const existing = byDate.get(obj.date);
    if (existing) {
      byDate.set(obj.date, {
        date: obj.date,
        playSeconds: Math.max(existing.playSeconds, playSeconds),
        highScore: Math.max(existing.highScore, highScore),
        sessions: Math.max(existing.sessions, sessions),
      });
    } else {
      byDate.set(obj.date, {
        date: obj.date,
        playSeconds,
        highScore,
        sessions,
      });
    }
  }

  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAILY_ACTIVITY_DAYS);
}

export function recordDailyPlayTime(
  entries: DailyActivityEntry[],
  deltaSeconds: number,
  todayKey: string = getLocalActivityDateKey()
): DailyActivityEntry[] {
  const safeDelta = Number.isFinite(deltaSeconds) ? Math.max(0, Math.round(deltaSeconds)) : 0;
  if (safeDelta <= 0 || !isValidActivityDateKey(todayKey)) {
    return validateDailyActivity(entries);
  }

  const normalized = validateDailyActivity(entries);
  const idx = normalized.findIndex((e) => e.date === todayKey);

  if (idx >= 0) {
    const updated = normalized.slice();
    const cur = updated[idx];
    updated[idx] = {
      ...cur,
      playSeconds: Math.min(MAX_DAILY_PLAY_SECONDS, cur.playSeconds + safeDelta),
    };
    return updated;
  }

  return validateDailyActivity([
    ...normalized,
    {
      date: todayKey,
      playSeconds: Math.min(MAX_DAILY_PLAY_SECONDS, safeDelta),
      highScore: 0,
      sessions: 0,
    },
  ]);
}

export function recordDailyHighScore(
  entries: DailyActivityEntry[],
  score: number,
  incrementSession = false,
  todayKey: string = getLocalActivityDateKey()
): DailyActivityEntry[] {
  const safeScore = Number.isFinite(score)
    ? Math.max(0, Math.min(MAX_DAILY_HIGH_SCORE, Math.round(score)))
    : 0;
  if (!isValidActivityDateKey(todayKey)) {
    return validateDailyActivity(entries);
  }
  if (safeScore <= 0 && !incrementSession) {
    return validateDailyActivity(entries);
  }

  const normalized = validateDailyActivity(entries);
  const idx = normalized.findIndex((e) => e.date === todayKey);

  if (idx >= 0) {
    const updated = normalized.slice();
    const cur = updated[idx];
    updated[idx] = {
      ...cur,
      highScore: Math.max(cur.highScore, safeScore),
      sessions: Math.min(MAX_DAILY_SESSIONS, cur.sessions + (incrementSession ? 1 : 0)),
    };
    return updated;
  }

  return validateDailyActivity([
    ...normalized,
    {
      date: todayKey,
      playSeconds: 0,
      highScore: safeScore,
      sessions: incrementSession ? 1 : 0,
    },
  ]);
}

export function mergeDailyActivity(
  primary: DailyActivityEntry[],
  secondary: DailyActivityEntry[]
): DailyActivityEntry[] {
  const byDate = new Map<string, DailyActivityEntry>();
  for (const item of [...validateDailyActivity(primary), ...validateDailyActivity(secondary)]) {
    const existing = byDate.get(item.date);
    if (!existing) {
      byDate.set(item.date, { ...item });
    } else {
      byDate.set(item.date, {
        date: item.date,
        playSeconds: Math.max(existing.playSeconds, item.playSeconds),
        highScore: Math.max(existing.highScore, item.highScore),
        sessions: Math.max(existing.sessions, item.sessions),
      });
    }
  }
  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAILY_ACTIVITY_DAYS);
}

export function buildLast7DaysChartData(
  entries: DailyActivityEntry[],
  todayKey: string = getLocalActivityDateKey()
): DailyChartPoint[] {
  const safeToday = isValidActivityDateKey(todayKey) ? todayKey : getLocalActivityDateKey();
  const normalized = validateDailyActivity(entries);
  const lookup = new Map(normalized.map((e) => [e.date, e]));

  const points: DailyChartPoint[] = [];
  for (let offset = -(CHART_WINDOW_DAYS - 1); offset <= 0; offset += 1) {
    const dateKey = shiftDateKey(safeToday, offset);
    const [y, m, d] = dateKey.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const weekday = SHORT_WEEKDAYS[utcDate.getUTCDay()];
    const monthName = SHORT_MONTHS[m - 1];
    const entry = lookup.get(dateKey);
    const playSeconds = entry?.playSeconds ?? 0;
    const minutes = Number((playSeconds / 60).toFixed(1));
    const isToday = offset === 0;

    points.push({
      date: dateKey,
      label: isToday ? 'Today' : weekday,
      fullDate: `${weekday}, ${monthName} ${d}`,
      isToday,
      playSeconds,
      minutes,
      highScore: entry?.highScore ?? 0,
      sessions: entry?.sessions ?? 0,
    });
  }

  return points;
}

export function summarize7DayActivity(chartData: DailyChartPoint[]): Activity7DaySummary {
  let totalSeconds = 0;
  let peakScore = 0;
  let peakScoreDateLabel: string | null = null;
  let activeDays = 0;
  let totalSessions = 0;

  for (const point of chartData) {
    totalSeconds += point.playSeconds;
    totalSessions += point.sessions;
    if (point.playSeconds > 0 || point.highScore > 0 || point.sessions > 0) {
      activeDays += 1;
    }
    if (point.highScore > peakScore) {
      peakScore = point.highScore;
      peakScoreDateLabel = point.fullDate;
    }
  }

  const totalMinutes = Number((totalSeconds / 60).toFixed(1));
  const avgMinutesPerActiveDay =
    activeDays > 0 ? Number((totalMinutes / activeDays).toFixed(1)) : 0;

  return {
    totalMinutes,
    totalSeconds,
    peakScore,
    peakScoreDateLabel,
    activeDays,
    totalSessions,
    avgMinutesPerActiveDay,
    hasAnyData: totalSeconds > 0 || peakScore > 0 || totalSessions > 0,
  };
}

export function formatMinutesReadable(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe === 0) return '0m';
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}
