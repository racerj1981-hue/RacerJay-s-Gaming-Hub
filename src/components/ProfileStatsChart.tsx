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
  formatDurationExact,
  formatMinutesReadable,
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
    <div className="rounded-xl border border-white/15 bg-[#09090f]/95 backdrop-blur-xl px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)] min-w-[204px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-white/[0.08]">
        <span className="text-xs font-display font-bold text-white tracking-tight">
          {point.fullDate}
        </span>
        {point.isToday && (
          <span className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-amber-300">
            Today
          </span>
        )}
      </div>

      <div className="space-y-2 text-xs">
        {(mode === 'combined' || mode === 'playtime') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-zinc-400">
              <span className="w-2 h-2 rounded-sm bg-[#ff7518]" />
              Gameplay Time
            </span>
            <span className="font-mono-num font-bold text-white tabular-nums">
              {point.playSeconds > 0 ? formatDurationExact(point.playSeconds) : '0m'}
            </span>
          </div>
        )}

        {(mode === 'combined' || mode === 'scores') && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-zinc-400">
                <span className="w-2 h-2 rounded-full bg-[#facc15]" />
                Peak High Score
              </span>
              <span className="font-mono-num font-bold text-amber-300 tabular-nums">
                {point.highScore > 0 ? point.highScore.toLocaleString() : '—'}
              </span>
            </div>
            {topGameTitle && point.highScore > 0 && (
              <div className="text-[11px] text-zinc-400 text-right truncate">
                Set in <span className="text-zinc-200 font-medium">{topGameTitle}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-white/[0.07] text-[11px]">
          <span className="text-zinc-500">Scored Sessions</span>
          <span className="font-mono-num font-semibold text-zinc-200 tabular-nums">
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
    if (raw <= 2) return 2;
    if (raw <= 4) return 4;
    const step = raw <= 16 ? 4 : raw <= 40 ? 10 : raw <= 100 ? 20 : 30;
    return Math.ceil((raw * 1.2) / step) * step;
  }, [chartData]);

  const maxScore = useMemo(() => {
    const raw = Math.max(...chartData.map((d) => d.highScore), 0);
    if (raw <= 100) return 100;
    const step = raw <= 400 ? 100 : raw <= 2000 ? 250 : raw <= 10000 ? 1000 : 5000;
    return Math.ceil((raw * 1.18) / step) * step;
  }, [chartData]);

  const avgPlaytimeMinutes =
    summary.activeDays > 0 && summary.totalSeconds > 0
      ? Number((summary.avgSecondsPerActiveDay / 60).toFixed(1))
      : 0;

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
        className="h-[2px] w-full bg-gradient-to-r from-[#ff3b24] via-[#ff7a18] to-[#facc15]/60"
      />

      {/* Ambient Atmospheric Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 w-80 h-80 rounded-full blur-3xl opacity-15"
        style={{ background: 'radial-gradient(circle, var(--hub-accent), transparent 72%)' }}
      />

      {/* Header & Controls */}
      <div className="relative z-10 px-5 sm:px-6 pt-5 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.07]">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Activity className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
            <span className="font-semibold text-[var(--hub-accent-bright)]">Activity Telemetry</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono-num tabular-nums">{summary.dateRangeLabel}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-[-0.02em]">
            Gameplay Time &amp; High Scores
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 7D / 14D Time Window Segmented Control */}
          <div
            role="tablist"
            aria-label="Time window"
            className="inline-flex items-center rounded-xl bg-black/55 p-1 border border-white/[0.08]"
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
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/[0.13] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {days}D
                </button>
              );
            })}
          </div>

          {/* Combined / Playtime / High Scores Metric Switcher */}
          <div
            role="tablist"
            aria-label="Chart metric view"
            className="inline-flex items-center rounded-xl bg-black/55 p-1 border border-white/[0.08]"
          >
            {(
              [
                { id: 'combined', label: 'Combined' },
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
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Unified 4-Column Hairline KPI Ribbon (Single-Elevation, Zero Nested Card Clutter) */}
      <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07] border-b border-white/[0.07] bg-black/25">
        <div className="px-5 sm:px-6 py-4 space-y-1">
          <div className="text-xs text-zinc-400 font-medium">
            {windowDays}-Day Playtime
          </div>
          <div className="font-mono-num text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
            {summary.totalSeconds > 0 ? formatDurationExact(summary.totalSeconds) : '0m'}
          </div>
          <div className="text-[11px] text-zinc-500 font-mono-num tabular-nums truncate">
            {summary.activeDays > 0
              ? `Avg ${formatMinutesReadable(summary.avgSecondsPerActiveDay)}/day · Today ${formatMinutesReadable(summary.todaySeconds)}`
              : totalPlaySeconds > 0
              ? `All-time ${formatDurationExact(totalPlaySeconds)}`
              : 'Auto-tracks while playing'}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1">
          <div className="text-xs text-zinc-400 font-medium">
            {windowDays}-Day Peak Score
          </div>
          <div className="font-mono-num text-xl sm:text-2xl font-black text-amber-300 tabular-nums tracking-tight">
            {summary.peakScore > 0 ? summary.peakScore.toLocaleString() : '—'}
          </div>
          <div className="text-[11px] text-zinc-400 truncate">
            {summary.peakScore > 0
              ? peakGameTitle
                ? `${peakGameTitle} · ${summary.peakScoreDateLabel}`
                : summary.peakScoreDateLabel
              : bestOverallScore > 0
              ? `All-time best ${bestOverallScore.toLocaleString()}`
              : 'Score in any game to chart'}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1">
          <div className="text-xs text-zinc-400 font-medium">
            Most Active Day
          </div>
          <div className="font-mono-num text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
            {summary.bestDaySeconds > 0 ? formatMinutesReadable(summary.bestDaySeconds) : '—'}
          </div>
          <div className="text-[11px] text-zinc-500 truncate">
            {summary.bestDayLabel
              ? `${summary.bestDayLabel} · ${summary.activeDays}/${windowDays} active days`
              : `${summary.activeDays} / ${windowDays} active days`}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 space-y-1">
          <div className="text-xs text-zinc-400 font-medium">
            Scored Runs
          </div>
          <div className="font-mono-num text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight">
            {summary.totalSessions.toLocaleString()}
          </div>
          <div className="text-[11px] text-zinc-500 font-mono-num tabular-nums truncate">
            {bestOverallScore > 0
              ? `All-time best ${bestOverallScore.toLocaleString()} pts`
              : 'Every run saves automatically'}
          </div>
        </div>
      </div>

      {/* Main Recharts Dual-Metric Visualization */}
      <div className="relative z-10 px-4 sm:px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {(mode === 'combined' || mode === 'playtime') && (
              <span className="inline-flex items-center gap-2 font-medium text-zinc-300">
                <span className="w-3 h-2.5 rounded-[3px] bg-gradient-to-t from-[#ff2e1f] to-[#ff8c1a]" />
                Gameplay Time (min)
              </span>
            )}
            {(mode === 'combined' || mode === 'scores') && (
              <span className="inline-flex items-center gap-2 font-medium text-zinc-300">
                <span className="w-2.5 h-2.5 rounded-full bg-[#facc15] ring-2 ring-[#facc15]/30" />
                Daily High Score (pts)
              </span>
            )}
            {(mode === 'combined' || mode === 'playtime') && avgPlaytimeMinutes > 0 && (
              <span className="inline-flex items-center gap-1.5 text-zinc-400 font-mono-num tabular-nums text-[11px]">
                <span className="w-3 border-t border-dashed border-[#ff8c1a]/70" />
                Avg {avgPlaytimeMinutes}m
              </span>
            )}
          </div>

          {summary.hasAnyData && (
            <span className="text-[11px] text-zinc-500">
              Hover any day for exact time &amp; winning game
            </span>
          )}
        </div>

        <div className="relative w-full h-[256px] sm:h-[284px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 12, right: mode === 'combined' ? 8 : 14, left: -10, bottom: 2 }}
            >
              <defs>
                <linearGradient id="rjPlaytimeBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff8a2b" stopOpacity={0.96} />
                  <stop offset="55%" stopColor="#ff5514" stopOpacity={0.78} />
                  <stop offset="100%" stopColor="#ff2229" stopOpacity={0.28} />
                </linearGradient>
                <linearGradient id="rjPlaytimeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff7a18" stopOpacity={0.42} />
                  <stop offset="100%" stopColor="#ff4500" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="rjScoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#facc15" stopOpacity={0.36} />
                  <stop offset="100%" stopColor="#facc15" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 4"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#a1a1aa', fontSize: 11, fontWeight: 600 }}
                dy={6}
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
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  tickFormatter={(v: number) => `${v}m`}
                  width={44}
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
                  tick={{ fill: '#fde047', fontSize: 11 }}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)}
                  width={48}
                />
              )}

              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.045)' }}
                content={<ActivityTooltip mode={mode} gameTitleById={gameTitleById} />}
              />

              {(mode === 'combined' || mode === 'playtime') && avgPlaytimeMinutes > 0 && (
                <ReferenceLine
                  yAxisId="minutes"
                  y={avgPlaytimeMinutes}
                  stroke="rgba(255, 138, 43, 0.45)"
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
                    background={{ fill: 'rgba(255,255,255,0.025)', radius: 6 }}
                    radius={[6, 6, 2, 2]}
                    maxBarSize={windowDays === 14 ? 20 : 38}
                    animationDuration={380}
                  />
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="highScore"
                    name="High Score"
                    stroke="#facc15"
                    strokeWidth={2.75}
                    dot={{ r: windowDays === 14 ? 3 : 4, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2.25 }}
                    activeDot={{ r: 6, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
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
                  strokeWidth={2.6}
                  fill="url(#rjPlaytimeAreaGrad)"
                  dot={{ r: windowDays === 14 ? 3 : 4, fill: '#0b0a10', stroke: '#ff7a18', strokeWidth: 2.25 }}
                  activeDot={{ r: 6, fill: '#ff7a18', stroke: '#ffffff', strokeWidth: 2 }}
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
                  strokeWidth={2.6}
                  fill="url(#rjScoreAreaGrad)"
                  dot={{ r: windowDays === 14 ? 3 : 4, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2.25 }}
                  activeDot={{ r: 6, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
                  animationDuration={380}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Clean Interactive Empty State Overlay (Zero Clutter) */}
          {!summary.hasAnyData && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
              <div className="pointer-events-auto rounded-2xl bg-[#090910]/90 backdrop-blur-md border border-white/[0.1] px-5 py-4 text-center max-w-sm space-y-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.8)]">
                <p className="font-display font-bold text-sm text-white">
                  Ready to track your gameplay
                </p>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Play any game and your time, high scores, and levels will auto-save right here on this computer.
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

      {/* Per-Game Time Breakdown Strip (Shown Automatically Once Any Game Has Playtime) */}
      {topPlayedGames.length > 0 && (
        <div className="relative z-10 border-t border-white/[0.07] bg-black/20 px-5 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Clock className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              <span>Time by Game</span>
            </div>
            <span className="font-mono-num text-[11px] text-zinc-500 tabular-nums">
              Lifetime total {formatDurationExact(Math.max(totalPlaySeconds, summary.totalSeconds))}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {topPlayedGames.map((row) => (
              <div
                key={row.game.id}
                className="flex flex-col justify-between gap-2 py-2.5 px-3 rounded-xl bg-white/[0.025] border border-white/[0.06]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {row.game.coverImage && (
                    <img
                      src={row.game.coverImage}
                      alt={row.game.title}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-lg object-cover ring-1 ring-white/15 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      {row.game.title}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] font-mono-num tabular-nums text-zinc-400">
                      <span>{formatDurationExact(row.playSeconds)}</span>
                      <span className="text-zinc-500">{row.playSharePercent}%</span>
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
