'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Play,
  Target,
  Trophy,
  AlertCircle
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatDayLabel } from '@/lib/date';
import { cn, formatDuration, formatHours, STREAK_MESSAGES } from '@/lib/utils';
import type { FocusSession, MajorTask, MinorTask } from '@/types/database';

interface DashboardData {
  profile: { full_name: string; timezone: string } | null;
  today: string;
  timezone: string;
  dailyGoalMinutes: number;
  stats: {
    todaySeconds: number;
    todaySessions: number;
    weekSeconds: number;
    monthSeconds: number;
    completedToday: number;
    remainingTasks: number;
    overdueTasks: number;
    currentStreak: number;
    longestStreak: number;
    todayGoalMet: boolean;
    graceDaysUsedThisWeek: number;
  };
  week: { day: string; label: string; dateLabel: string; seconds: number; hours: number; goalMet: boolean }[];
  heatmap: { day: string; seconds: number; goalMet: boolean; isGraceDay: boolean }[];
  upcomingMajor: MajorTask[];
  upcomingMinor: MinorTask[];
  recentSessions: FocusSession[];
}

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load dashboard');
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your dashboard…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card flex items-center justify-between gap-4 border-danger/40 text-danger">
        <span className="flex items-center gap-2 text-sm">
          <AlertCircle className="h-4 w-4" /> {error || 'Could not load dashboard.'}
        </span>
        <button type="button" onClick={load} className="btn">Retry</button>
      </div>
    );
  }

  const goalSeconds = data.dailyGoalMinutes * 60;
  const progressPct = Math.min(100, Math.round((data.stats.todaySeconds / goalSeconds) * 100));
  const greetingName = data.profile?.full_name?.split(' ')[0] || '';
  const formattedDate = formatDayLabel(data.today, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            {greetingName ? `Welcome back, ${greetingName}` : 'Welcome back'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {formattedDate} · {data.timezone}
          </p>
        </div>
        <Link href="/focus" className="btn btn-primary shrink-0 px-5 py-2.5">
          <Play className="h-4 w-4 fill-current" /> Start Focus Session
        </Link>
      </div>

      {/* Daily Progress Hero Card */}
      <section className="card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Today&apos;s Study Progress
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-4xl font-extrabold tabular-nums">
                {formatHours(data.stats.todaySeconds)}
              </span>
              <span className="text-sm text-muted">
                of {formatHours(goalSeconds)} daily goal ({progressPct}%)
              </span>
            </div>
            <p className="mt-2 text-sm text-muted">
              {data.stats.todayGoalMet
                ? STREAK_MESSAGES.hit(data.stats.currentStreak)
                : STREAK_MESSAGES.pending(data.stats.currentStreak)}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-accentSoft px-4 py-3 text-accent">
            <Flame className="h-5 w-5" />
            <div>
              <p className="text-xl font-extrabold leading-none tabular-nums">
                {data.stats.currentStreak}
              </p>
              <p className="text-xs font-medium">day streak</p>
            </div>
          </div>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-surfaceMuted">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              data.stats.todayGoalMet ? 'bg-success' : 'bg-accent'
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-semibold uppercase tracking-wide">Focus Sessions</span>
            <Clock className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">{data.stats.todaySessions}</p>
          <p className="mt-1 text-xs text-muted">completed today</p>
        </div>

        <div className="card">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-semibold uppercase tracking-wide">Longest Streak</span>
            <Trophy className="h-4 w-4 text-warning" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">
            {data.stats.longestStreak} days
          </p>
          <p className="mt-1 text-xs text-muted">personal best</p>
        </div>

        <div className="card">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-semibold uppercase tracking-wide">This Week</span>
            <Target className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">
            {formatHours(data.stats.weekSeconds)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {formatHours(data.stats.monthSeconds)} this month
          </p>
        </div>

        <div className="card">
          <div className="flex items-center justify-between text-muted">
            <span className="text-xs font-semibold uppercase tracking-wide">Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums">
            {data.stats.completedToday} done
          </p>
          <p className="mt-1 text-xs text-muted">
            {data.stats.remainingTasks} remaining
            {data.stats.overdueTasks > 0 && (
              <span className="text-danger"> · {data.stats.overdueTasks} overdue</span>
            )}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Last 7 Days</h2>
              <p className="text-xs text-muted">
                {formatHours(data.stats.weekSeconds)} focused across the past week
              </p>
            </div>
            <Link href="/analytics" className="text-xs font-semibold text-accent hover:underline flex items-center gap-1">
              Full analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.week} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--line))" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'hsl(var(--muted))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'hsl(var(--muted))', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--surface-muted))' }}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--surface))',
                    borderColor: 'hsl(var(--line))',
                    borderRadius: 12,
                    fontSize: 13
                  }}
                  formatter={(val) => [`${Number(val ?? 0).toFixed(2)} h`, 'Focused']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.dateLabel ?? ''}
                />
                <Bar dataKey="hours" radius={[8, 8, 0, 0]} maxBarSize={42}>
                  {data.week.map((entry) => (
                    <Cell
                      key={entry.day}
                      fill={entry.goalMet ? 'hsl(var(--success))' : 'hsl(var(--accent))'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">35-Day Heatmap</h2>
              <p className="text-xs text-muted">Green = daily goal met</p>
            </div>
            <Link href="/calendar" className="text-xs font-semibold text-accent hover:underline">
              Calendar
            </Link>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {data.heatmap.map((cell) => {
              const title = `${cell.day}: ${formatDuration(cell.seconds)}${
                cell.goalMet ? ' (goal met)' : cell.isGraceDay ? ' (grace day)' : ''
              }`;
              return (
                <div
                  key={cell.day}
                  title={title}
                  className={cn(
                    'aspect-square rounded-md transition',
                    cell.goalMet
                      ? 'bg-success'
                      : cell.isGraceDay
                      ? 'bg-warning/70'
                      : cell.seconds > 0
                      ? 'bg-accent/45'
                      : 'bg-surfaceMuted'
                  )}
                />
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-surfaceMuted" /> None</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-accent/45" /> Partial</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-success" /> Goal met</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-warning/70" /> Grace</span>
          </div>
        </section>
      </div>

      {/* Tasks & Recent Sessions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Upcoming Tasks</h2>
            <Link href="/tasks" className="text-xs font-semibold text-accent hover:underline">
              Manage all
            </Link>
          </div>
          {data.upcomingMajor.length === 0 && data.upcomingMinor.length === 0 ? (
            <p className="text-sm text-muted">All caught up! Add a task to plan your next session.</p>
          ) : (
            <div className="space-y-2.5">
              {data.upcomingMajor.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surfaceMuted/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{t.title}</p>
                    <p className="text-xs text-muted">
                      Major · {t.priority}
                      {t.due_date ? ` · Due ${t.due_date}` : ''}
                    </p>
                  </div>
                  <Link href={`/focus?majorTaskId=${t.id}`} className="btn px-2.5 py-1 text-xs">
                    Focus
                  </Link>
                </div>
              ))}
              {data.upcomingMinor.slice(0, 3).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line/60 px-3.5 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-muted">
                      Minor{t.due_date ? ` · Due ${t.due_date}` : ''}
                    </p>
                  </div>
                  <Link href={`/focus?minorTaskId=${t.id}`} className="btn px-2.5 py-1 text-xs">
                    Focus
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Focus Sessions</h2>
            <Link href="/focus" className="text-xs font-semibold text-accent hover:underline">
              Open timer
            </Link>
          </div>
          {data.recentSessions.length === 0 ? (
            <p className="text-sm text-muted">No focus sessions recorded yet. Start your first session!</p>
          ) : (
            <div className="space-y-2">
              {data.recentSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line/60 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.subject?.color ?? '#64748b' }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {s.subject?.name ?? 'General Focus'}
                      </p>
                      <p className="text-xs text-muted">
                        {s.study_day} · {s.completed ? 'Completed' : 'Ended early'}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-accent">
                    {formatDuration(s.actual_seconds)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
