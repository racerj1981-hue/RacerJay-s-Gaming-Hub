import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Clock, Flame, Trophy } from 'lucide-react';
import { DailyActivityEntry } from '../types';
import {
  buildLast7DaysChartData,
  DailyChartPoint,
  formatMinutesReadable,
  summarize7DayActivity,
} from '../utils/activityStats';

interface ProfileStatsChartProps {
  dailyActivity: DailyActivityEntry[];
  bestOverallScore?: number;
}

type ChartMode = 'combined' | 'playtime' | 'scores';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: DailyChartPoint;
  }>;
  mode: ChartMode;
}

const ActivityTooltip: React.FC<CustomTooltipProps> = ({ active, payload, mode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-white/15 bg-[#0b0a10]/95 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.85)] min-w-[172px]">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/[0.08]">
        <span className="text-[11px] font-bold text-white tracking-wide">{point.fullDate}</span>
        {point.isToday && (
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
            Today
          </span>
        )}
      </div>

      <div className="space-y-1.5 text-xs">
        {(mode === 'combined' || mode === 'playtime') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-[#ff6a1a]" />
              Playtime
            </span>
            <span className="font-mono-num font-bold text-white">
              {point.playSeconds > 0 ? formatMinutesReadable(point.playSeconds) : '0m'}
            </span>
          </div>
        )}

        {(mode === 'combined' || mode === 'scores') && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-[#facc15]" />
              High Score
            </span>
            <span className="font-mono-num font-bold text-amber-300">
              {point.highScore.toLocaleString()}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1 border-t border-white/[0.06] text-[11px]">
          <span className="text-zinc-500">Scored Runs</span>
          <span className="font-mono-num font-semibold text-zinc-300">{point.sessions}</span>
        </div>
      </div>
    </div>
  );
};

export const ProfileStatsChart: React.FC<ProfileStatsChartProps> = ({
  dailyActivity,
  bestOverallScore = 0,
}) => {
  const [mode, setMode] = useState<ChartMode>('combined');

  const chartData = useMemo(() => buildLast7DaysChartData(dailyActivity), [dailyActivity]);
  const summary = useMemo(() => summarize7DayActivity(chartData), [chartData]);

  const maxMinutes = useMemo(() => {
    const raw = Math.max(...chartData.map((d) => d.minutes), 0);
    if (raw <= 4) return 4;
    const step = raw <= 16 ? 4 : raw <= 40 ? 10 : 20;
    return Math.ceil((raw * 1.2) / step) * step;
  }, [chartData]);

  const maxScore = useMemo(() => {
    const raw = Math.max(...chartData.map((d) => d.highScore), 0);
    if (raw <= 100) return 100;
    const step = raw <= 400 ? 100 : raw <= 2000 ? 250 : raw <= 10000 ? 1000 : 5000;
    return Math.ceil((raw * 1.15) / step) * step;
  }, [chartData]);

  return (
    <section
      data-testid="profile-stats-chart"
      aria-label="7-Day Gameplay Activity and High Scores"
      className="rounded-3xl hub-card-glass p-5 sm:p-6 space-y-5 relative overflow-hidden"
    >
      {/* Subtle Ambient Corner Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full blur-3xl opacity-20"
        style={{ background: 'radial-gradient(circle, var(--hub-accent), transparent 70%)' }}
      />

      {/* Header + Mode Switcher */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--hub-accent-bright)]">
            <Activity className="w-3.5 h-3.5" />
            <span>7-Day Activity</span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight mt-0.5">
            Gameplay Time &amp; High Scores
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Rolling 7-day breakdown of your active play minutes and daily peak scores.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chart metric view"
          className="inline-flex items-center rounded-xl bg-black/50 p-1 border border-white/[0.08] self-start sm:self-auto"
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
                onClick={() => setMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white/[0.12] text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 7-Day Summary Metrics Strip */}
      <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-black/35 border border-white/[0.07] px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
            <Clock className="w-3.5 h-3.5 text-[#ff6a1a]" />
            <span>7-Day Time</span>
          </div>
          <div className="font-mono-num text-lg sm:text-xl font-black text-white mt-1">
            {formatMinutesReadable(summary.totalSeconds)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {summary.activeDays > 0
              ? `Avg ${summary.avgMinutesPerActiveDay}m / active day`
              : 'Play any game to log'}
          </div>
        </div>

        <div className="rounded-2xl bg-black/35 border border-white/[0.07] px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
            <Trophy className="w-3.5 h-3.5 text-[#facc15]" />
            <span>7-Day Peak</span>
          </div>
          <div className="font-mono-num text-lg sm:text-xl font-black text-amber-300 mt-1">
            {summary.peakScore.toLocaleString()}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
            {summary.peakScoreDateLabel
              ? summary.peakScoreDateLabel
              : bestOverallScore > 0
              ? `All-time ${bestOverallScore.toLocaleString()}`
              : 'No scored runs yet'}
          </div>
        </div>

        <div className="rounded-2xl bg-black/35 border border-white/[0.07] px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
            <span>Active Days</span>
          </div>
          <div className="font-mono-num text-lg sm:text-xl font-black text-white mt-1">
            {summary.activeDays}
            <span className="text-xs font-semibold text-zinc-500"> / 7</span>
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {summary.totalSessions} {summary.totalSessions === 1 ? 'run' : 'runs'} logged
          </div>
        </div>
      </div>

      {/* Recharts Interactive Dual-Metric Visualization */}
      <div className="relative z-10 rounded-2xl bg-black/40 border border-white/[0.07] p-3 sm:p-4">
        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-white/[0.06] text-[11px]">
          <div className="flex items-center gap-4">
            {(mode === 'combined' || mode === 'playtime') && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-t from-[#ff4500] to-[#ff8c1a]" />
                Gameplay Time (min)
              </span>
            )}
            {(mode === 'combined' || mode === 'scores') && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-300">
                <span className="w-2.5 h-2.5 rounded-full bg-[#facc15] ring-2 ring-[#facc15]/30" />
                Daily High Score (pts)
              </span>
            )}
          </div>
          {!summary.hasAnyData && (
            <span className="text-[11px] text-zinc-500">
              Live tracking starts as soon as you launch a game
            </span>
          )}
        </div>

        <div className="w-full h-[240px] sm:h-[268px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: mode === 'combined' ? 6 : 12, left: -12, bottom: 2 }}
            >
              <defs>
                <linearGradient id="rjPlaytimeBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff7a18" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#ff2e1f" stopOpacity={0.35} />
                </linearGradient>
                <linearGradient id="rjPlaytimeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff6a1a" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#ff6a1a" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="rjScoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#facc15" stopOpacity={0.38} />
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
              />

              {(mode === 'combined' || mode === 'playtime') && (
                <YAxis
                  yAxisId="minutes"
                  orientation="left"
                  domain={[0, maxMinutes]}
                  allowDecimals={false}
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
                  width={46}
                />
              )}

              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                content={<ActivityTooltip mode={mode} />}
              />

              {mode === 'combined' && (
                <>
                  <Bar
                    yAxisId="minutes"
                    dataKey="minutes"
                    name="Playtime (min)"
                    fill="url(#rjPlaytimeBarGrad)"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={36}
                    animationDuration={420}
                  />
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="highScore"
                    name="High Score"
                    stroke="#facc15"
                    strokeWidth={2.75}
                    dot={{ r: 4, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2.25 }}
                    activeDot={{ r: 6, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
                    animationDuration={420}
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
                  strokeWidth={2.5}
                  fill="url(#rjPlaytimeAreaGrad)"
                  dot={{ r: 4, fill: '#0b0a10', stroke: '#ff7a18', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#ff7a18', stroke: '#ffffff', strokeWidth: 2 }}
                  animationDuration={420}
                />
              )}

              {mode === 'scores' && (
                <Area
                  yAxisId="score"
                  type="monotone"
                  dataKey="highScore"
                  name="High Score"
                  stroke="#facc15"
                  strokeWidth={2.5}
                  fill="url(#rjScoreAreaGrad)"
                  dot={{ r: 4, fill: '#0b0a10', stroke: '#facc15', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#facc15', stroke: '#ffffff', strokeWidth: 2 }}
                  animationDuration={420}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
