'use client';

import * as React from 'react';
import { Award, Calendar, Clock, Flame, Loader2, Target, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { cn, formatDuration, formatHours } from '@/lib/utils';

type RangeKey = '7d' | '30d' | 'month' | 'custom';

interface AnalyticsPayload {
  from: string;
  to: string;
  range: string;
  dailyGoalMinutes: number;
  summary: {
    totalSeconds: number;
    avgDailySeconds: number;
    totalSessions: number;
    completedSessions: number;
    earlyEndedSessions: number;
    goalHitDays: number;
    totalDaysInRange: number;
    goalCompletionPct: number;
    mostProductiveDay: { day: string; label: string; seconds: number } | null;
   mostStudiedSubject: { name: string; color: string; seconds: number; hours: number; sessions: number } | null;
    currentStreak: number;
    longestStreak: number;
  };
  dailySeries: { day: string; label: string; hours: number; goalHours: number; seconds: number; goalMet: boolean }[];
  weeklySeries: { weekStart: string; label: string; hours: number }[];
  monthlySeries: { month: string; label: string; hours: number }[];
  subjectDistribution: { name: string; color: string; seconds: number; hours: number; sessions: number }[];
  taskBreakdown: { name: string; completed: number; pending: number }[];
  streakHistory: { day: string; seconds: number; goalMet: boolean; isGraceDay: boolean }[];
}

export default function AnalyticsPage() {
  const [range, setRange] = React.useState<RangeKey>('30d');
  const [customFrom, setCustomFrom] = React.useState('');
  const [customTo, setCustomTo] = React.useState('');
  const [data, setData] = React.useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async (r: RangeKey, from?: string, to?: string) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ range: r });
      if (r === 'custom' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      const res = await fetch(`/api/analytics?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load analytics.');
      setData(json);
      if (!from && !to) {
        setCustomFrom(json.from);
        setCustomTo(json.to);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (range !== 'custom') {
      load(range);
    }
  }, [load, range]);

  const tooltipStyle = {
    backgroundColor: 'hsl(var(--surface))',
    borderColor: 'hsl(var(--line))',
    borderRadius: 12,
    fontSize: 13
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Study Analytics</h1>
          <p className="text-sm text-muted">
            Live insights generated from your recorded focus sessions and tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            ['7d', 'Last 7 Days'],
            ['30d', 'Last 30 Days'],
            ['month', 'This Month'],
            ['custom', 'Custom']
          ] as [RangeKey, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={cn(
                'btn px-3 py-1.5 text-xs',
                range === key && 'bg-accentSoft border-accent text-accent'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {range === 'custom' && (
        <div className="card flex flex-wrap items-end gap-3">
          <div>
            <label className="label">From</label>
            <input
              type="date"
              className="input"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="label">To</label>
            <input
              type="date"
              className="input"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
          <button
            type="button"
            disabled={!customFrom || !customTo}
            onClick={() => load('custom', customFrom, customTo)}
            className="btn btn-primary"
          >
            Apply range
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="flex h-64 items-center justify-center text-muted">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Crunching your study analytics…
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Total Studied</span>
                <Clock className="h-4 w-4 text-accent" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {formatHours(data.summary.totalSeconds)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.from} to {data.to}
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Daily Average</span>
                <TrendingUp className="h-4 w-4 text-accent" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {formatHours(data.summary.avgDailySeconds)}
              </p>
              <p className="mt-1 text-xs text-muted">
                across {data.summary.totalDaysInRange} day{data.summary.totalDaysInRange === 1 ? '' : 's'}
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Goal Completion</span>
                <Target className="h-4 w-4 text-success" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {data.summary.goalCompletionPct}%
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.summary.goalHitDays} of {data.summary.totalDaysInRange} days hit goal
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Most Productive Day</span>
                <Calendar className="h-4 w-4 text-warning" />
              </div>
              <p className="mt-2 text-xl font-extrabold truncate">
                {data.summary.mostProductiveDay ? data.summary.mostProductiveDay.label : '—'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.summary.mostProductiveDay
                  ? formatDuration(data.summary.mostProductiveDay.seconds)
                  : 'No sessions in range'}
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Top Subject</span>
                <Award className="h-4 w-4 text-accent" />
              </div>
              <p className="mt-2 text-xl font-extrabold truncate">
                {data.summary.mostStudiedSubject ? data.summary.mostStudiedSubject.name : '—'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.summary.mostStudiedSubject
                  ? `${formatHours(data.summary.mostStudiedSubject.seconds)} (${data.summary.mostStudiedSubject.sessions} sessions)`
                  : 'No sessions in range'}
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-muted">
                <span className="text-xs font-semibold uppercase tracking-wide">Focus Sessions</span>
                <Flame className="h-4 w-4 text-danger" />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {data.summary.totalSessions}
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.summary.completedSessions} full · {data.summary.earlyEndedSessions} ended early
              </p>
            </div>
          </div>

          {/* Daily Hours Chart */}
          <section className="card">
            <h2 className="mb-1 text-base font-bold">Daily Study Hours</h2>
            <p className="mb-4 text-xs text-muted">
              Green bars reached your {data.dailyGoalMinutes}-minute daily goal.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} unit="h" />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v ?? 0).toFixed(2)} h`, 'Focused']} />
                  <Bar dataKey="hours" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {data.dailySeries.map((d) => (
                      <Cell key={d.day} fill={d.goalMet ? 'hsl(var(--success))' : 'hsl(var(--accent))'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Weekly & Monthly */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card">
              <h2 className="mb-4 text-base font-bold">Weekly Comparison</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} unit="h" />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v ?? 0).toFixed(2)} h`, 'Weekly total']} />
                    <Bar dataKey="hours" fill="hsl(var(--accent))" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card">
              <h2 className="mb-4 text-base font-bold">Monthly Trend (6 Months)</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} unit="h" />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v ?? 0).toFixed(2)} h`, 'Monthly total']} />
                    <Area
                      type="monotone"
                      dataKey="hours"
                      stroke="hsl(var(--accent))"
                      fill="hsl(var(--accent) / 0.18)"
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Subject Distribution & Task Completion */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card">
              <h2 className="mb-4 text-base font-bold">Subject-Wise Distribution</h2>
              {data.subjectDistribution.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted">
                  No subject data for this date range yet.
                </p>
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-2">
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.subjectDistribution}
                          dataKey="hours"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={3}
                        >
                          {data.subjectDistribution.map((s) => (
                            <Cell key={s.name} fill={s.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v ?? 0).toFixed(2)} h`, 'Focused']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2">
                    {data.subjectDistribution.map((s) => (
                      <div key={s.name} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 min-w-0">
                          <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{s.hours.toFixed(1)} h</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="card">
              <h2 className="mb-4 text-base font-bold">Completed vs Pending Tasks</h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.taskBreakdown} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="completed" name="Completed" fill="hsl(var(--success))" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    <Bar dataKey="pending" name="Pending" fill="hsl(var(--warning))" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* 12-week Streak Heatmap */}
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Streak History (Last 12 Weeks)</h2>
                <p className="text-xs text-muted">
                  Current streak: {data.summary.currentStreak} days · Longest: {data.summary.longestStreak} days
                </p>
              </div>
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:grid-cols-14" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
              {data.streakHistory.map((cell) => (
                <div
                  key={cell.day}
                  title={`${cell.day}: ${formatDuration(cell.seconds)}${
                    cell.goalMet ? ' (goal met)' : cell.isGraceDay ? ' (grace day)' : ''
                  }`}
                  className={cn(
                    'aspect-square rounded-md',
                    cell.goalMet
                      ? 'bg-success'
                      : cell.isGraceDay
                      ? 'bg-warning/70'
                      : cell.seconds > 0
                      ? 'bg-accent/45'
                      : 'bg-surfaceMuted'
                  )}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
