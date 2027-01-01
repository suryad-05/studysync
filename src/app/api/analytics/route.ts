import { NextResponse } from 'next/server';
import { getUserTimezone, requireApiUser } from '@/lib/api-auth';
import { computeStreakSummary } from '@/lib/analytics';
import {
  addDaysToDayString,
  formatDayLabel,
  getDayInTimezone,
  getDaysInRange,
  getWeekStart,
  isValidDayString
} from '@/lib/date';

export async function GET(request: Request) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const tz = await getUserTimezone(supabase, user.id);
  const today = getDayInTimezone(new Date(), tz);
  const { searchParams } = new URL(request.url);
  const range = searchParams.get('range') ?? '30d';
  const customFrom = searchParams.get('from');
  const customTo = searchParams.get('to');

  let from: string;
  let to: string = today;

  if (range === 'daily' || range === '7d') {
    from = addDaysToDayString(today, -6);
  } else if (range === 'month') {
    from = `${today.slice(0, 7)}-01`;
  } else if (range === 'custom' && isValidDayString(customFrom) && isValidDayString(customTo)) {
    from = customFrom <= customTo ? customFrom : customTo;
    to = customFrom <= customTo ? customTo : customFrom;
  } else {
    from = addDaysToDayString(today, -29);
  }

  const [settingsRes, sessionsRes, recordsRes, streaksRes, majorRes, minorRes] = await Promise.all([
    supabase.from('user_settings').select('daily_goal_minutes').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('focus_sessions')
      .select('actual_seconds, study_day, subject_id, completed, subject:subjects(id, name, color)')
      .eq('mode', 'focus')
      .gte('study_day', from)
      .lte('study_day', to),
    supabase.from('study_records').select('*').order('study_day', { ascending: false }).limit(400),
    supabase.from('daily_streaks').select('*').order('study_day', { ascending: false }).limit(400),
    supabase.from('major_tasks').select('status, due_date'),
    supabase.from('minor_tasks').select('completed, due_date')
  ]);

  const dailyGoalMinutes = settingsRes.data?.daily_goal_minutes ?? 120;
  const sessions = sessionsRes.data ?? [];
  const allRecords = recordsRes.data ?? [];
  const allStreaks = streaksRes.data ?? [];

  const days = getDaysInRange(from, to);
  const secondsByDay: Record<string, number> = {};
  const sessionsByDay: Record<string, number> = {};
  const subjectTotals: Record<string, { name: string; color: string; seconds: number; sessions: number }> = {};

  let completedSessions = 0;
  let totalSeconds = 0;

  for (const s of sessions) {
    totalSeconds += s.actual_seconds;
    if (s.completed) completedSessions++;
    secondsByDay[s.study_day] = (secondsByDay[s.study_day] ?? 0) + s.actual_seconds;
    sessionsByDay[s.study_day] = (sessionsByDay[s.study_day] ?? 0) + 1;

    const sub = Array.isArray(s.subject) ? s.subject[0] : s.subject;
    const key = sub?.id ?? 'unassigned';
    if (!subjectTotals[key]) {
      subjectTotals[key] = {
        name: sub?.name ?? 'Unassigned',
        color: sub?.color ?? '#64748b',
        seconds: 0,
        sessions: 0
      };
    }
    subjectTotals[key].seconds += s.actual_seconds;
    subjectTotals[key].sessions += 1;
  }

  const dailySeries = days.map((d) => {
    const sec = secondsByDay[d] ?? 0;
    const goalMet = sec >= dailyGoalMinutes * 60;
    return {
      day: d,
      label: formatDayLabel(d, { month: 'short', day: 'numeric' }),
      hours: Number((sec / 3600).toFixed(2)),
      goalHours: Number((dailyGoalMinutes / 60).toFixed(2)),
      seconds: sec,
      sessions: sessionsByDay[d] ?? 0,
      goalMet
    };
  });

  // Weekly comparison (group by ISO Monday week start)
  const weekBuckets: Record<string, number> = {};
  for (const item of dailySeries) {
    const ws = getWeekStart(item.day);
    weekBuckets[ws] = (weekBuckets[ws] ?? 0) + item.seconds;
  }
  const weeklySeries = Object.entries(weekBuckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, sec]) => ({
      weekStart,
      label: formatDayLabel(weekStart, { month: 'short', day: 'numeric' }),
      hours: Number((sec / 3600).toFixed(2)),
      seconds: sec
    }));

  // Monthly trend (last 6 months across all records)
  const monthBuckets: Record<string, number> = {};
  for (let i = 5; i >= 0; i--) {
    const [y, m] = today.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    monthBuckets[dt.toISOString().slice(0, 7)] = 0;
  }
  for (const r of allRecords) {
    const key = r.study_day.slice(0, 7);
    if (key in monthBuckets) {
      monthBuckets[key] += r.total_seconds;
    }
  }
  const monthlySeries = Object.entries(monthBuckets).map(([ym, sec]) => ({
    month: ym,
    label: formatDayLabel(`${ym}-01`, { month: 'short', year: '2-digit' }),
    hours: Number((sec / 3600).toFixed(2)),
    seconds: sec
  }));

  const subjectDistribution = Object.values(subjectTotals)
    .sort((a, b) => b.seconds - a.seconds)
    .map((s) => ({
      ...s,
      hours: Number((s.seconds / 3600).toFixed(2))
    }));

  const numDays = Math.max(1, days.length);
  const avgDailySeconds = Math.round(totalSeconds / numDays);
  const goalHitDays = dailySeries.filter((d) => d.goalMet).length;
  const goalCompletionPct = Math.round((goalHitDays / numDays) * 100);

  let mostProductiveDay: { day: string; label: string; seconds: number } | null = null;
  for (const d of dailySeries) {
    if (d.seconds > 0 && (!mostProductiveDay || d.seconds > mostProductiveDay.seconds)) {
      mostProductiveDay = { day: d.day, label: formatDayLabel(d.day, { weekday: 'short', month: 'short', day: 'numeric' }), seconds: d.seconds };
    }
  }

  const mostStudiedSubject = subjectDistribution[0] ?? null;

  const majorList = majorRes.data ?? [];
  const minorList = minorRes.data ?? [];
  const taskBreakdown = [
    {
      name: 'Major Tasks',
      completed: majorList.filter((t) => t.status === 'completed').length,
      pending: majorList.filter((t) => t.status !== 'completed').length
    },
    {
      name: 'Minor Tasks',
      completed: minorList.filter((t) => t.completed).length,
      pending: minorList.filter((t) => !t.completed).length
    }
  ];

  const streakSummary = computeStreakSummary(today, allRecords, allStreaks);
  const streakHistory = Array.from({ length: 84 }, (_, i) => {
    const d = addDaysToDayString(today, i - 83);
    const rec = allRecords.find((r) => r.study_day === d);
    const st = streakSummary.streakMap[d];
    return {
      day: d,
      seconds: rec?.total_seconds ?? 0,
      goalMet: Boolean(rec?.goal_met),
      isGraceDay: Boolean(st?.is_grace_day)
    };
  });

  return NextResponse.json({
    from,
    to,
    range,
    today,
    dailyGoalMinutes,
    summary: {
      totalSeconds,
      avgDailySeconds,
      totalSessions: sessions.length,
      completedSessions,
      earlyEndedSessions: sessions.length - completedSessions,
      goalHitDays,
      totalDaysInRange: days.length,
      goalCompletionPct,
      mostProductiveDay,
      mostStudiedSubject,
      currentStreak: streakSummary.currentStreak,
      longestStreak: streakSummary.longestStreak
    },
    dailySeries,
    weeklySeries,
    monthlySeries,
    subjectDistribution,
    taskBreakdown,
    streakHistory
  });
}
