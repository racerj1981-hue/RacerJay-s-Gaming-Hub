import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Clock, Play, Trophy } from 'lucide-react';
import { GAMES_CATALOG } from '../data/catalog';
import { DailyActivityEntry, GameId, GameLevelProgress, GameMeta, RecentPlayEntry } from '../types';
import {
  buildActivityChartData,
  buildGamePerformanceRows,
  DailyChartPoint,
  formatCompactScore,
  formatDurationExact,
  formatPlaytimeClear,
  summarize7DayActivity,
} from '../utils/activityStats';
import { soundFx } from '../utils/sound';

interface ProfileStatsChartProps {
  dailyActivity: DailyActivityEntry[];
  highScores: Partial<Record<GameId, number>>;
  gamePlaySeconds: Partial<Record<GameId, number>>;
  recentPlays: RecentPlayEntry[];
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
  totalPlaySeconds?: number;
  bestOverallScore?: number;
  onPlayGame?: (game: GameMeta) => void;
}

type ChartMode = 'combined' | 'playtime' | 'scores';
type WindowDays = 7 | 14;

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: DailyChartPoint;
  }>;
  mode: ChartMode;
  gameTitleById: Map<GameId, string>;
}

const ActivityTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  mode,
  gameTitleById,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const topGameTitle = point.topGameId ? gameTitleById.get(point.topGameId) : null;

  return (
    <div className="rounded-xl border border-white/20 bg-[#09090f]/98 backdrop-blur-xl px-4 py-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.95)] min-w-[224px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2.5 border-b border-white/[0.1]">
        <span className="text-sm font-display font-bold text-white tracking-tight">
          {point.fullDate}
        </span>
        {point.isToday && (
          <span className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-amber-300">
            Today
          </span>
        )}
      </div>

      <div className="space-y-2.5 text-xs">
        {(mode === 'combined' || mode === 'playtime') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-zinc-300 font-medium">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#ff7518]" />
              Playtime
            </span>
            <span className="font-mono-num text-sm font-bold text-white tabular-nums">
              {formatPlaytimeClear(point.playSeconds)}
            </span>
          </div>
        )}

        {(mode === 'combined' || mode === 'scores') && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-zinc-300 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#facc15]" />
                High Score
              </span>
              <span className="font-mono-num text-sm font-bold text-amber-300 tabular-nums">
                {point.highScore > 0 ? `${point.highScore.toLocaleString()} pts` : 'No score'}
              </span>
            </div>
            {topGameTitle && point.highScore > 0 && (
              <div className="text-xs text-zinc-300 text-right truncate">
                Set in <span className="text-white font-semibold">{topGameTitle}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.08] text-xs">
          <span className="text-zinc-400">Games Played</span>
          <span className="font-mono-num font-bold text-zinc-100 tabular-nums">
            {point.sessions}
          </span>
        </div>
      </div>
    </div>
  );
};

export const ProfileStatsChart: React.FC<ProfileStatsChartProps> = ({
  dailyActivity,
  highScores,
  gamePlaySeconds,
  recentPlays,
  gameLevels,
  totalPlaySeconds = 0,
  bestOverallScore = 0,
  onPlayGame,
}) => {
  const [mode, setMode] = useState<ChartMode>('combined');
  const [windowDays, setWindowDays] = useState<WindowDays>(7);

  const gameTitleById = useMemo(
    () => new Map<GameId, string>(GAMES_CATALOG.map((g) => [g.id, g.title])),
    []
  );

  const chartData = useMemo(
    () => buildActivityChartData(dailyActivity, windowDays),
    [dailyActivity, windowDays]
  );
  const summary = useMemo(() => summarize7DayActivity(chartData), [chartData]);

  // Show the most recent 7 days in the quick-read breakdown strip
  const recentBreakdownDays = useMemo(() => chartData.slice(-7), [chartData]);

  const topPlayedGames = useMemo(
    () =>
      buildGamePerformanceRows(
        GAMES_CATALOG,
        { highScores, gamePlaySeconds, recentPlays, gameLevels },
        'playtime'
      )
        .filter((row) => row.playSeconds > 0)
        .slice(0, 5),
    [highScores, gamePlaySeconds, recentPlays, gameLevels]
  );

  const peakGameTitle = summary.peakScoreGameId
    ? gameTitleById.get(summary.peakScoreGameId) ?? null
    : null;

  const maxMinutes = useMemo(() => {
    const raw = Math.max(...chartData.map((d) => d.minutes), 0);
    if (raw <= 0.85) return 1;
    if (raw <= 2) return 2;
    if (raw <= 4) return 4;
    const step = raw <= 16 ? 4 : raw <= 40 ? 10 : raw <= 100 ? 20 : 30;
    return Math.ceil((raw * 1.2) / step) * step;
  }, [chartData]);

  const maxScore = useMemo(() => {
    const raw = Math.max(...chartData.map((d) => d.highScore), 0);
    if (raw <= 100) return 100;
    const target = raw * 1.18;
    const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
    const normalized = target / magnitude;
    const niceMultiplier =
      normalized <= 1.25
        ? 1.25
        : normalized <= 1.5
        ? 1.5
        : normalized <= 2
        ? 2
        : normalized <= 2.5
        ? 2.5
        : normalized <= 4
        ? 4
        : normalized <= 5
        ? 5
        : normalized <= 8
        ? 8
        : 10;
    return Math.ceil(niceMultiplier * magnitude);
  }, [chartData]);

  const avgPlaytimeMinutes =
    summary.activeDays > 0 && summary.avgSecondsPerActiveDay > 0
      ? Math.max(0.02, Number((summary.avgSecondsPerActiveDay / 60).toFixed(2)))
      : 0;

  const formatMinutesTick = (v: number): string => {
    if (v <= 0) return '0m';
    if (v < 1) return `${Math.round(v * 60)}s`;
    const clean = Number.isInteger(v) ? `${v}` : v.toFixed(1).replace(/\.0$/, '');
    return `${clean}m`;
  };

  const featuredStarterGame = GAMES_CATALOG[0];

  return (
    <section
      data-testid="profile-stats-chart"
      aria-label="Gameplay Time and High Scores Analytics"
      className="rounded-3xl hub-card-glass overflow-hidden relative"
    >
      {/* Subtle Top Gradient Accent Hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            'linear-gradient(90deg, var(--hub-red), var(--hub-accent), var(--hub-accent-bright), transparent)',
        }}
      />

      {/* Ambient Atmospheric Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 w-80 h-80 rounded-full blur-3xl opacity-15"
        style={{ background: 'radial-gradient(circle, var(--hub-accent), transparent 72%)' }}
      />

      {/* Header & Controls */}
      <div className="relative z-10 px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Activity className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
            <span className="font-semibold text-[var(--hub-accent-bright)]">Activity Summary</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className="font-mono-num tabular-nums">{summary.dateRangeLabel}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-[26px] font-extrabold text-white tracking-[-0.02em]">
            Gameplay Time &amp; High Scores
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 7D / 14D Time Window Segmented Control */}
          <div
            role="tablist"
            aria-label="Time window"
            className="inline-flex items-center rounded-xl bg-black/55 p-1 border border-white/[0.1]"
          >
            {([7, 14] as const).map((days) => {
              const active = windowDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (!active) {
                      soundFx.uiNav();
                      setWindowDays(days);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/[0.15] text-white shadow-sm'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Last {days} Days
                </button>
              );
            })}
          </div>

          {/* Combined / Playtime / High Scores Metric Switcher */}
          <div
            role="tablist"
            aria-label="Chart metric view"
            className="inline-flex items-center rounded-xl bg-black/55 p-1 border border-white/[0.1]"
          >
            {(
              [
                { id: 'combined', label: 'Both' },
                { id: 'playtime', label: 'Playtime' },
                { id: 'scores', label: 'High Scores' },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (!active) {
                      soundFx.uiNav();
                      setMode(tab.id);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'hub-segment-active text-white'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* High-Contrast 4-Column KPI Ribbon (Spelled-Out Units & Easy-to-Scan Numbers) */}
      <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 border-b border-white/[0.08] bg-black/30">
        <div className="px-5 sm:px-6 py-4 space-y-1 border-b lg:border-b-0 border-r border-white/[0.08]">
          <div className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#ff8a2b] shrink-0" />
            <span>{windowDays}-Day Playtime</span>
          </div>
          <div className="font-mono-num text-2xl sm:text-[26px] font-black text-white tabular-nums tracking-tight leading-tight">
            {formatPlaytimeClear(summary.totalSeconds)}
          </div>
          <div className="text-xs text-zinc-300 font-mono-num tabular-nums truncate">
            {summary.activeDays > 0
              ? `Today: ${formatPlaytimeClear(summary.todaySeconds)}`
              : totalPlaySeconds > 0
              ? `All-time: ${formatPlaytimeClear(totalPlaySeconds)}`
              : 'Tracks automatically as you play'}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
          <div className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>{windowDays}-Day Best Score</span>
          </div>
          <div className="font-mono-num text-2xl sm:text-[26px] font-black text-amber-300 tabular-nums tracking-tight leading-tight">
            {summary.peakScore > 0 ? (
              <>
                {summary.peakScore.toLocaleString()}
                <span className="text-sm font-bold text-amber-200/80 ml-1">pts</span>
              </>
            ) : (
              '0 pts'
            )}
          </div>
          <div className="text-xs text-zinc-300 truncate">
            {summary.peakScore > 0
              ? peakGameTitle
                ? `${peakGameTitle} · ${summary.peakScoreDateLabel}`
                : summary.peakScoreDateLabel
              : bestOverallScore > 0
              ? `All-time: ${bestOverallScore.toLocaleString()} pts`
              : 'Play any game to set a score'}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1 border-r border-white/[0.08]">
          <div className="text-xs font-semibold text-zinc-300">
            Longest Day
          </div>
          <div className="font-mono-num text-2xl sm:text-[26px] font-black text-white tabular-nums tracking-tight leading-tight">
            {summary.bestDaySeconds > 0 ? formatPlaytimeClear(summary.bestDaySeconds) : '0 min'}
          </div>
          <div className="text-xs text-zinc-300 truncate">
            {summary.bestDayLabel
              ? `${summary.bestDayLabel} · ${summary.activeDays} of ${windowDays} days`
              : `${summary.activeDays} of ${windowDays} active days`}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1">
          <div className="text-xs font-semibold text-zinc-300">
            {windowDays}-Day Runs
          </div>
          <div className="font-mono-num text-2xl sm:text-[26px] font-black text-white tabular-nums tracking-tight leading-tight">
            {summary.totalSessions.toLocaleString()}
            <span className="text-sm font-semibold text-zinc-400 ml-1">
              {summary.totalSessions === 1 ? 'run' : 'runs'}
            </span>
          </div>
          <div className="text-xs text-zinc-300 font-mono-num tabular-nums truncate">
            {bestOverallScore > 0
              ? `Best ever: ${bestOverallScore.toLocaleString()} pts`
              : 'Auto-saved on this computer'}
          </div>
        </div>
      </div>

      {/* Main Recharts Dual-Metric Visualization */}
      <div className="relative z-10 px-4 sm:px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs sm:text-[13px]">
          <div className="flex flex-wrap items-center gap-5">
            {(mode === 'combined' || mode === 'playtime') && (
              <span className="inline-flex items-center gap-2 font-semibold text-zinc-200">
                <span className="w-3.5 h-3 rounded-[3px] bg-gradient-to-t from-[#ff2e1f] to-[#ff8c1a]" />
                Orange Bars = Playtime
              </span>
            )}
            {(mode === 'combined' || mode === 'scores') && (
              <span className="inline-flex items-center gap-2 font-semibold text-amber-200">
                <span className="w-3 h-3 rounded-full bg-[#facc15] ring-2 ring-[#facc15]/35" />
                Gold Line = Daily High Score (points)
              </span>
            )}
            {(mode === 'combined' || mode === 'playtime') && summary.avgSecondsPerActiveDay > 0 && (
              <span className="inline-flex items-center gap-1.5 text-zinc-300 font-mono-num tabular-nums text-xs">
                <span className="w-3.5 border-t-2 border-dashed border-[#ff8c1a]/80" />
                Daily Avg: {formatPlaytimeClear(summary.avgSecondsPerActiveDay)}
              </span>
            )}
          </div>
        </div>

        <div className="relative w-full h-[264px] sm:h-[292px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 12, right: mode === 'combined' ? 12 : 16, left: -4, bottom: 4 }}
            >
              <defs>
                <linearGradient id="rjPlaytimeBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff9436" stopOpacity={0.98} />
                  <stop offset="55%" stopColor="#ff5a14" stopOpacity={0.82} />
                  <stop offset="100%" stopColor="#ff2229" stopOpacity={0.34} />
                </linearGradient>
                <linearGradient id="rjPlaytimeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff7a18" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#ff4500" stopOpacity={0.04} />
                </linearGradient>
                <linearGradient id="rjScoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#facc15" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="#facc15" stopOpacity={0.04} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="rgba(255,255,255,0.09)"
                strokeDasharray="3 4"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                tickLine={false}
                tick={{ fill: '#e4e4e7', fontSize: 12, fontWeight: 600 }}
                dy={8}
                interval={windowDays === 14 ? 1 : 0}
              />

              {(mode === 'combined' || mode === 'playtime') && (
                <YAxis
                  yAxisId="minutes"
                  orientation="left"
                  domain={[0, maxMinutes]}
                  allowDecimals={maxMinutes <= 2}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#e4e4e7', fontSize: 12, fontWeight: 600 }}
                  tickFormatter={formatMinutesTick}
                  width={48}
                />
              )}

              {(mode === 'combined' || mode === 'scores') && (
                <YAxis
                  yAxisId="score"
                  orientation={mode === 'combined' ? 'right' : 'left'}
                  domain={[0, maxScore]}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#fde047', fontSize: 12, fontWeight: 700 }}
                  tickFormatter={formatCompactScore}
                  width={54}
                />
              )}

              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                content={<ActivityTooltip mode={mode} gameTitleById={gameTitleById} />}
              />

              {(mode === 'combined' || mode === 'playtime') && avgPlaytimeMinutes > 0 && (
                <ReferenceLine
                  yAxisId="minutes"
                  y={avgPlaytimeMinutes}
                  stroke="rgba(255, 148, 54, 0.55)"
                  strokeDasharray="4 4"
                />
              )}

              {mode === 'combined' && (
                <>
                  <Bar
                    yAxisId="minutes"
                    dataKey="minutes"
                    name="Playtime (min)"
                    fill="url(#rjPlaytimeBarGrad)"
                    background={{ fill: 'rgba(255,255,255,0.03)', radius: 6 }}
                    radius={[6, 6, 2, 2]}
                    maxBarSize={windowDays === 14 ? 22 : 42}
                    minPointSize={(value: number | null | undefined) => (typeof value === 'number' && value > 0 ? 5 : 0)}
                    animationDuration={380}
                  />
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="highScore"
                    name="High Score"
                    stroke="#facc15"
                    strokeWidth={3}
                    dot={{ r: windowDays === 14 ? 3.5 : 4.5, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2.5 }}
                    activeDot={{ r: 6.5, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
                    animationDuration={380}
                  />
                </>
              )}

              {mode === 'playtime' && (
                <Area
                  yAxisId="minutes"
                  type="monotone"
                  dataKey="minutes"
                  name="Playtime (min)"
                  stroke="#ff7a18"
                  strokeWidth={2.8}
                  fill="url(#rjPlaytimeAreaGrad)"
                  dot={{ r: windowDays === 14 ? 3.5 : 4.5, fill: '#0b0a10', stroke: '#ff7a18', strokeWidth: 2.5 }}
                  activeDot={{ r: 6.5, fill: '#ff7a18', stroke: '#ffffff', strokeWidth: 2 }}
                  animationDuration={380}
                />
              )}

              {mode === 'scores' && (
                <Area
                  yAxisId="score"
                  type="monotone"
                  dataKey="highScore"
                  name="High Score"
                  stroke="#facc15"
                  strokeWidth={2.8}
                  fill="url(#rjScoreAreaGrad)"
                  dot={{ r: windowDays === 14 ? 3.5 : 4.5, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2.5 }}
                  activeDot={{ r: 6.5, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
                  animationDuration={380}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Clean Interactive Empty State Overlay */}
          {!summary.hasAnyData && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
              <div className="pointer-events-auto rounded-2xl bg-[#090910]/94 backdrop-blur-md border border-white/[0.12] px-5 py-4 text-center max-w-sm space-y-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.85)]">
                <p className="font-display font-bold text-base text-white">
                  {totalPlaySeconds > 0 || bestOverallScore > 0
                    ? `No games logged in the last ${windowDays} days`
                    : 'Ready to track your gameplay'}
                </p>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {totalPlaySeconds > 0 || bestOverallScore > 0
                    ? `Your all-time records (${formatPlaytimeClear(totalPlaySeconds)}${bestOverallScore > 0 ? ` · ${bestOverallScore.toLocaleString()} pts best` : ''}) are saved. Play today to chart a new streak.`
                    : 'Play any game and your playtime, high scores, and levels will show up automatically here.'}
                </p>
                {onPlayGame && featuredStarterGame && (
                  <button
                    type="button"
                    onClick={() => onPlayGame(featuredStarterGame)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play {featuredStarterGame.title}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Instant-Read 7-Day Daily Breakdown Strip (No Hover Needed!) */}
      <div className="relative z-10 border-t border-white/[0.08] bg-black/25 px-5 sm:px-6 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-zinc-200">
            Daily Breakdown (Last 7 Days)
          </span>
          <span className="text-xs text-zinc-400">
            Exact time &amp; best score per day
          </span>
        </div>

        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 sm:grid sm:grid-cols-4 lg:grid-cols-7 sm:overflow-visible sm:pb-0">
          {recentBreakdownDays.map((day) => {
            const hasDayData = day.playSeconds > 0 || day.highScore > 0 || day.sessions > 0;
            const topTitle = day.topGameId ? gameTitleById.get(day.topGameId) : null;
            return (
              <div
                key={day.date}
                className={`snap-start shrink-0 w-[138px] sm:w-auto rounded-xl px-3 py-2.5 border transition-colors ${
                  day.isToday
                    ? 'bg-[rgba(var(--hub-accent-glow),0.1)] border-[var(--hub-accent-border)]'
                    : hasDayData
                    ? 'bg-white/[0.04] border-white/[0.1]'
                    : 'bg-white/[0.015] border-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className={`font-bold ${day.isToday ? 'text-[var(--hub-accent-bright)]' : 'text-zinc-200'}`}>
                    {day.isToday ? 'Today' : day.weekday}
                  </span>
                  <span className="font-mono-num text-[11px] text-zinc-400">
                    {day.shortDate}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="text-zinc-400">Time</span>
                    <span className={`font-mono-num font-bold tabular-nums ${day.playSeconds > 0 ? 'text-white' : 'text-zinc-500'}`}>
                      {day.playSeconds > 0 ? formatDurationExact(day.playSeconds) : '0m'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="text-zinc-400">Score</span>
                    <span className={`font-mono-num font-bold tabular-nums ${day.highScore > 0 ? 'text-amber-300' : 'text-zinc-500'}`}>
                      {day.highScore > 0 ? day.highScore.toLocaleString() : '—'}
                    </span>
                  </div>
                  {topTitle && day.highScore > 0 && (
                    <div className="text-[11px] text-zinc-300 truncate pt-0.5" title={topTitle}>
                      {topTitle}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Game Time Breakdown Strip */}
      {topPlayedGames.length > 0 && (
        <div className="relative z-10 border-t border-white/[0.08] bg-black/20 px-5 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-200">
              <Clock className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              <span>Most Played Games</span>
            </div>
            <span className="font-mono-num text-xs text-zinc-300 tabular-nums">
              Lifetime Total: {formatPlaytimeClear(Math.max(totalPlaySeconds, summary.totalSeconds))}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {topPlayedGames.map((row) => (
              <div
                key={row.game.id}
                className="flex flex-col justify-between gap-2 py-2.5 px-3 rounded-xl bg-white/[0.03] border border-white/[0.08]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {row.game.coverImage && (
                    <img
                      src={row.game.coverImage}
                      alt={row.game.title}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">
                      {row.game.title}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-xs font-mono-num tabular-nums text-zinc-300">
                      <span>{formatPlaytimeClear(row.playSeconds)}</span>
                      <span className="text-zinc-400">{row.playSharePercent}%</span>
                    </div>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-black/70 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${row.timeBarPercent}%`,
                      background: `linear-gradient(90deg, ${row.game.accentColor || '#ff6a00'}, #facc15)`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

