'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Flame, Loader2 } from 'lucide-react';
import { formatDayLabel } from '@/lib/date';
import { cn, formatDuration, formatHours } from '@/lib/utils';
import type { DailyStreakRow, FocusSession, StudyRecord } from '@/types/database';

interface CalendarTask {
  id: string;
  title: string;
  due_date: string;
  status?: string;
  completed?: boolean;
  priority?: string;
  subject?: { id: string; name: string; color: string } | null;
}

interface CalendarPayload {
  month: string;
  today: string;
  firstDay: string;
  lastDay: string;
  records: StudyRecord[];
  streaks: DailyStreakRow[];
  sessions: FocusSession[];
  majorTasks: CalendarTask[];
  minorTasks: CalendarTask[];
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

export default function CalendarPage() {
  const [month, setMonth] = React.useState('');
  const [data, setData] = React.useState<CalendarPayload | null>(null);
  const [selectedDay, setSelectedDay] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async (targetMonth?: string) => {
    setLoading(true);
    setError('');
    try {
      const url = targetMonth ? `/api/calendar?month=${encodeURIComponent(targetMonth)}` : '/api/calendar';
      const res = await fetch(url, { cache: 'no-store' });
      const json: CalendarPayload & { error?: string } = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load calendar.');
      setData(json);
      setMonth(json.month);
      setSelectedDay((prev) => (prev && prev.startsWith(json.month) ? prev : json.today.startsWith(json.month) ? json.today : json.firstDay));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const recordMap = React.useMemo(() => {
    const m: Record<string, StudyRecord> = {};
    for (const r of data?.records ?? []) m[r.study_day] = r;
    return m;
  }, [data]);

  const streakMap = React.useMemo(() => {
    const m: Record<string, DailyStreakRow> = {};
    for (const s of data?.streaks ?? []) m[s.study_day] = s;
    return m;
  }, [data]);

  const cells = React.useMemo(() => {
    if (!data) return [];
    const [y, m] = data.month.split('-').map(Number);
    const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
    const totalDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const arr: (string | null)[] = [];
    for (let i = 0; i < firstDow; i++) arr.push(null);
    for (let d = 1; d <= totalDays; d++) {
      arr.push(`${data.month}-${String(d).padStart(2, '0')}`);
    }
    return arr;
  }, [data]);

  const selectedRecord = selectedDay ? recordMap[selectedDay] : undefined;
  const selectedStreak = selectedDay ? streakMap[selectedDay] : undefined;
  const selectedSessions = (data?.sessions ?? []).filter((s) => s.study_day === selectedDay);
  const selectedMajor = (data?.majorTasks ?? []).filter((t) => t.due_date === selectedDay);
  const selectedMinor = (data?.minorTasks ?? []).filter((t) => t.due_date === selectedDay);

  const monthTotalSeconds = (data?.records ?? []).reduce((a, r) => a + r.total_seconds, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted">
            Select any day to inspect sessions, deadlines, and streak milestones.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => month && load(shiftMonth(month, -1))}
            className="btn p-2"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[150px] text-center text-sm font-bold">
            {data ? formatDayLabel(data.firstDay, { month: 'long', year: 'numeric' }) : '—'}
          </span>
          <button
            type="button"
            onClick={() => month && load(shiftMonth(month, 1))}
            className="btn p-2"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => load()}
            className="btn px-3 py-2 text-xs"
          >
            Today
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="flex h-64 items-center justify-center text-muted">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading calendar…
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Month Grid */}
          <section className="card lg:col-span-2">
            <div className="mb-3 flex items-center justify-between text-xs text-muted">
              <span>Month total: <strong className="text-ink">{formatHours(monthTotalSeconds)}</strong></span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-success" /> Streak day</span>
                <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-accent" /> Deadline</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-muted mb-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((dayStr, idx) => {
                if (!dayStr) return <div key={`empty-${idx}`} />;
                const rec = recordMap[dayStr];
                const st = streakMap[dayStr];
                const hasDeadline =
                  data.majorTasks.some((t) => t.due_date === dayStr) ||
                  data.minorTasks.some((t) => t.due_date === dayStr);
                const isToday = dayStr === data.today;
                const isSelected = dayStr === selectedDay;

                return (
                  <button
                    key={dayStr}
                    type="button"
                    onClick={() => setSelectedDay(dayStr)}
                    className={cn(
                      'flex min-h-[70px] flex-col items-start justify-between rounded-xl border p-2 text-left transition',
                      isSelected
                        ? 'border-accent bg-accentSoft/70 ring-1 ring-accent'
                        : rec?.goal_met
                        ? 'border-success/30 bg-success/10 hover:bg-success/15'
                        : st?.is_grace_day
                        ? 'border-warning/30 bg-warning/10'
                        : rec?.total_seconds
                        ? 'border-accent/20 bg-accent/5 hover:bg-accent/10'
                        : 'border-line/60 hover:bg-surfaceMuted'
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={cn(
                          'text-xs font-bold tabular-nums',
                          isToday && 'rounded-full bg-accent px-1.5 py-0.5 text-white dark:text-bg'
                        )}
                      >
                        {Number(dayStr.slice(8))}
                      </span>
                      <div className="flex items-center gap-1">
                        {rec?.goal_met && <Flame className="h-3 w-3 text-success" />}
                        {hasDeadline && <i className="h-1.5 w-1.5 rounded-full bg-accent" />}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-muted tabular-nums">
                      {rec?.total_seconds ? formatHours(rec.total_seconds) : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Day Detail */}
          <section className="card space-y-5 h-fit">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Selected Day</p>
              <h2 className="mt-1 text-xl font-extrabold">
                {selectedDay
                  ? formatDayLabel(selectedDay, { weekday: 'long', month: 'short', day: 'numeric' })
                  : 'Pick a date'}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {selectedRecord
                  ? `${formatDuration(selectedRecord.total_seconds)} across ${selectedRecord.session_count} session${selectedRecord.session_count === 1 ? '' : 's'}`
                  : 'No focus sessions recorded.'}
              </p>
              {selectedStreak && (
                <p className={cn('mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', selectedStreak.goal_met ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>
                  <Flame className="h-3.5 w-3.5" />
                  {selectedStreak.goal_met
                    ? `Goal met · Day ${selectedStreak.streak_count} streak`
                    : `Grace day · Preserved ${selectedStreak.streak_count}-day streak`}
                </p>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Focus Sessions
              </h3>
              {selectedSessions.length === 0 ? (
                <p className="text-xs text-muted">None on this date.</p>
              ) : (
                <div className="space-y-2">
                  {selectedSessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-surfaceMuted/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{s.subject?.name ?? 'General Focus'}</p>
                        {s.note && <p className="truncate text-muted">{s.note}</p>}
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-accent">
                        {formatDuration(s.actual_seconds)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Task Deadlines
              </h3>
              {selectedMajor.length === 0 && selectedMinor.length === 0 ? (
                <p className="text-xs text-muted">No deadlines due.</p>
              ) : (
                <div className="space-y-2">
                  {selectedMajor.map((t) => (
                    <div key={t.id} className="rounded-xl border border-line/60 px-3 py-2 text-xs">
                      <p className={cn('font-semibold', t.status === 'completed' && 'line-through text-muted')}>
                        {t.title}
                      </p>
                      <p className="text-muted">Major · {t.priority} · {t.status}</p>
                    </div>
                  ))}
                  {selectedMinor.map((t) => (
                    <div key={t.id} className="rounded-xl border border-line/60 px-3 py-2 text-xs">
                      <p className={cn('font-semibold', t.completed && 'line-through text-muted')}>
                        {t.title}
                      </p>
                      <p className="text-muted">Minor · {t.completed ? 'Completed' : 'Pending'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
