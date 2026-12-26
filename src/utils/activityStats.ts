import { DailyActivityEntry, GameId, GameLevelProgress, GameMeta, HubSaveData } from '../types';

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
  weekday: string;
  shortDate: string;
  fullDate: string;
  isToday: boolean;
  playSeconds: number;
  minutes: number;
  highScore: number;
  sessions: number;
  topGameId?: GameId;
}

export interface Activity7DaySummary {
  windowDays: number;
  totalMinutes: number;
  totalSeconds: number;
  peakScore: number;
  peakScoreDateLabel: string | null;
  peakScoreGameId: GameId | null;
  bestDayLabel: string | null;
  bestDaySeconds: number;
  todaySeconds: number;
  todayScore: number;
  activeDays: number;
  totalSessions: number;
  avgMinutesPerActiveDay: number;
  avgSecondsPerActiveDay: number;
  dateRangeLabel: string;
  hasAnyData: boolean;
}

export type ActivityWindowSummary = Activity7DaySummary;

export type GameRecordSortMode = 'score' | 'playtime' | 'runs';

export interface GamePerformanceRow {
  game: GameMeta;
  bestScore: number;
  playSeconds: number;
  runs: number;
  lastPlayedAt: number;
  levelProgress: GameLevelProgress | null;
  playSharePercent: number;
  scoreBarPercent: number;
  timeBarPercent: number;
  hasActivity: boolean;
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

function sanitizeOptionalGameId(value: unknown): GameId | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 48) return undefined;
  return trimmed as GameId;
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
    const topGameId = sanitizeOptionalGameId(obj.topGameId);

    const existing = byDate.get(obj.date);
    if (existing) {
      const nextHighScore = Math.max(existing.highScore, highScore);
      const resolvedTopGameId =
        highScore > existing.highScore
          ? topGameId ?? existing.topGameId
          : existing.topGameId ?? topGameId;
      byDate.set(obj.date, {
        date: obj.date,
        playSeconds: Math.max(existing.playSeconds, playSeconds),
        highScore: nextHighScore,
        sessions: Math.max(existing.sessions, sessions),
        ...(resolvedTopGameId ? { topGameId: resolvedTopGameId } : {}),
      });
    } else {
      byDate.set(obj.date, {
        date: obj.date,
        playSeconds,
        highScore,
        sessions,
        ...(topGameId ? { topGameId } : {}),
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
  todayKey: string = getLocalActivityDateKey(),
  gameId?: GameId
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
    const beatDailyBest = safeScore > cur.highScore;
    const nextTopGameId = beatDailyBest
      ? gameId ?? cur.topGameId
      : cur.topGameId ?? (safeScore > 0 ? gameId : undefined);
    updated[idx] = {
      ...cur,
      highScore: Math.max(cur.highScore, safeScore),
      sessions: Math.min(MAX_DAILY_SESSIONS, cur.sessions + (incrementSession ? 1 : 0)),
      ...(nextTopGameId ? { topGameId: nextTopGameId } : {}),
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
      ...(safeScore > 0 && gameId ? { topGameId: gameId } : {}),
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
      const nextTopGameId =
        item.highScore > existing.highScore
          ? item.topGameId ?? existing.topGameId
          : existing.topGameId ?? item.topGameId;
      byDate.set(item.date, {
        date: item.date,
        playSeconds: Math.max(existing.playSeconds, item.playSeconds),
        highScore: Math.max(existing.highScore, item.highScore),
        sessions: Math.max(existing.sessions, item.sessions),
        ...(nextTopGameId ? { topGameId: nextTopGameId } : {}),
      });
    }
  }
  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAILY_ACTIVITY_DAYS);
}

export function buildActivityChartData(
  entries: DailyActivityEntry[],
  windowDays: 7 | 14 = CHART_WINDOW_DAYS,
  todayKey: string = getLocalActivityDateKey()
): DailyChartPoint[] {
  const safeToday = isValidActivityDateKey(todayKey) ? todayKey : getLocalActivityDateKey();
  const normalized = validateDailyActivity(entries);
  const lookup = new Map(normalized.map((e) => [e.date, e]));

  const points: DailyChartPoint[] = [];
  for (let offset = -(windowDays - 1); offset <= 0; offset += 1) {
    const dateKey = shiftDateKey(safeToday, offset);
    const [y, m, d] = dateKey.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const weekday = SHORT_WEEKDAYS[utcDate.getUTCDay()];
    const monthName = SHORT_MONTHS[m - 1];
    const entry = lookup.get(dateKey);
    const playSeconds = entry?.playSeconds ?? 0;
    // Preserve sub-minute precision so 1-5s sessions never round down to 0.0 and vanish from the chart
    const minutes =
      playSeconds > 0 ? Math.max(0.02, Number((playSeconds / 60).toFixed(2))) : 0;
    const isToday = offset === 0;
    const shortDate = `${monthName} ${d}`;

    points.push({
      date: dateKey,
      label: isToday ? 'Today' : windowDays === 14 ? `${m}/${d}` : weekday,
      weekday,
      shortDate,
      fullDate: `${weekday}, ${shortDate}`,
      isToday,
      playSeconds,
      minutes,
      highScore: entry?.highScore ?? 0,
      sessions: entry?.sessions ?? 0,
      ...(entry?.topGameId ? { topGameId: entry.topGameId } : {}),
    });
  }

  return points;
}

export function buildLast7DaysChartData(
  entries: DailyActivityEntry[],
  todayKey: string = getLocalActivityDateKey()
): DailyChartPoint[] {
  return buildActivityChartData(entries, 7, todayKey);
}

export function summarize7DayActivity(chartData: DailyChartPoint[]): Activity7DaySummary {
  let totalSeconds = 0;
  let peakScore = 0;
  let peakScoreDateLabel: string | null = null;
  let peakScoreGameId: GameId | null = null;
  let bestDayLabel: string | null = null;
  let bestDaySeconds = 0;
  let activeDays = 0;
  let totalSessions = 0;
  let todaySeconds = 0;
  let todayScore = 0;

  for (const point of chartData) {
    totalSeconds += point.playSeconds;
    totalSessions += point.sessions;
    if (point.isToday) {
      todaySeconds = point.playSeconds;
      todayScore = point.highScore;
    }
    if (point.playSeconds > 0 || point.highScore > 0 || point.sessions > 0) {
      activeDays += 1;
    }
    if (point.highScore > peakScore) {
      peakScore = point.highScore;
      peakScoreDateLabel = point.isToday ? 'Today' : point.fullDate;
      peakScoreGameId = point.topGameId ?? null;
    }
    if (point.playSeconds > bestDaySeconds) {
      bestDaySeconds = point.playSeconds;
      bestDayLabel = point.isToday ? 'Today' : point.fullDate;
    }
  }

  const totalMinutes = Number((totalSeconds / 60).toFixed(1));
  const avgMinutesPerActiveDay =
    activeDays > 0 ? Number((totalMinutes / activeDays).toFixed(1)) : 0;
  const avgSecondsPerActiveDay = activeDays > 0 ? Math.round(totalSeconds / activeDays) : 0;
  const firstPoint = chartData[0];
  const lastPoint = chartData[chartData.length - 1];
  const dateRangeLabel =
    firstPoint && lastPoint ? `${firstPoint.shortDate} – ${lastPoint.shortDate}` : '';

  return {
    windowDays: chartData.length,
    totalMinutes,
    totalSeconds,
    peakScore,
    peakScoreDateLabel,
    peakScoreGameId,
    bestDayLabel,
    bestDaySeconds,
    todaySeconds,
    todayScore,
    activeDays,
    totalSessions,
    avgMinutesPerActiveDay,
    avgSecondsPerActiveDay,
    dateRangeLabel,
    hasAnyData: totalSeconds > 0 || peakScore > 0 || totalSessions > 0,
  };
}

export function formatMinutesReadable(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  if (safe === 0) return '0m';
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function formatDurationExact(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  if (safe === 0) return '0s';
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * Extra-readable duration format with clear spelled-out units (e.g., "45 sec", "4 min 20 sec", "1 hr 12 min").
 */
export function formatPlaytimeClear(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  if (safe === 0) return '0 min';
  if (safe < 60) return `${safe} sec`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins} min ${secs} sec` : `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} hr ${remMins} min` : `${hrs} hr`;
}

export function formatSessionClock(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Compact chart-axis formatter for high scores (e.g., 0, 500, 1k, 2.5k, 1.2M).
 */
export function formatCompactScore(score: number): string {
  const safe = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  if (safe >= 1_000_000) {
    const m = (safe / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }
  if (safe >= 1_000) {
    const k = (safe / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${k}k`;
  }
  return `${safe}`;
}

export function buildGamePerformanceRows(
  games: GameMeta[],
  save: Pick<HubSaveData, 'highScores' | 'gamePlaySeconds' | 'recentPlays' | 'gameLevels'>,
  sortBy: GameRecordSortMode = 'score'
): GamePerformanceRow[] {
  const recentMap = new Map(save.recentPlays.map((entry) => [entry.gameId, entry]));

  let totalPlaySeconds = 0;
  let maxScore = 0;
  let maxPlaySeconds = 0;

  const rawRows = games.map((game) => {
    const recent = recentMap.get(game.id);
    const bestScore = Math.max(save.highScores[game.id] ?? 0, recent?.bestScore ?? 0);
    const playSeconds = Math.max(0, Math.round(save.gamePlaySeconds?.[game.id] ?? 0));
    const runs = recent?.playCount ?? 0;
    const lastPlayedAt = recent?.lastPlayedAt ?? 0;
    const levelProgress = save.gameLevels[game.id] ?? null;
    const hasLevel = Boolean(
      levelProgress &&
        (levelProgress.highestLevel > 1 || (levelProgress.completedLevels?.length ?? 0) > 0)
    );

    totalPlaySeconds += playSeconds;
    if (bestScore > maxScore) maxScore = bestScore;
    if (playSeconds > maxPlaySeconds) maxPlaySeconds = playSeconds;

    return {
      game,
      bestScore,
      playSeconds,
      runs,
      lastPlayedAt,
      levelProgress,
      hasActivity: bestScore > 0 || playSeconds > 0 || runs > 0 || hasLevel,
    };
  });

  const rows: GamePerformanceRow[] = rawRows.map((row) => ({
    ...row,
    playSharePercent:
      totalPlaySeconds > 0 && row.playSeconds > 0
        ? Math.max(1, Math.round((row.playSeconds / totalPlaySeconds) * 100))
        : 0,
    scoreBarPercent:
      maxScore > 0 && row.bestScore > 0
        ? Math.max(6, Math.round((row.bestScore / maxScore) * 100))
        : 0,
    timeBarPercent:
      maxPlaySeconds > 0 && row.playSeconds > 0
        ? Math.max(6, Math.round((row.playSeconds / maxPlaySeconds) * 100))
        : 0,
  }));

  rows.sort((a, b) => {
    if (sortBy === 'playtime') {
      if (b.playSeconds !== a.playSeconds) return b.playSeconds - a.playSeconds;
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      return b.runs - a.runs;
    }
    if (sortBy === 'runs') {
      if (b.runs !== a.runs) return b.runs - a.runs;
      if (b.playSeconds !== a.playSeconds) return b.playSeconds - a.playSeconds;
      return b.bestScore - a.bestScore;
    }
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (b.playSeconds !== a.playSeconds) return b.playSeconds - a.playSeconds;
    return b.runs - a.runs;
  });

  return rows;
}
