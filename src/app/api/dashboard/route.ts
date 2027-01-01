import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { computeStreakSummary } from '@/lib/analytics';
import { addDaysToDayString, formatDayLabel, getCurrentMonthPrefix, getDayInTimezone, safeTimezone } from '@/lib/date';

export async function GET() {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const [profileRes, settingsRes, recordsRes, streaksRes, majorRes, minorRes, recentSessionsRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('study_records').select('*').order('study_day', { ascending: false }).limit(400),
      supabase.from('daily_streaks').select('*').order('study_day', { ascending: false }).limit(400),
      supabase
        .from('major_tasks')
        .select('*, subject:subjects(id, name, color)')
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('minor_tasks')
        .select('*, subject:subjects(id, name, color)')
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('focus_sessions')
        .select('*, subject:subjects(id, name, color)')
        .eq('mode', 'focus')
        .order('ended_at', { ascending: false })
        .limit(6)
    ]);

  const timezone = safeTimezone(profileRes.data?.timezone);
  const today = getDayInTimezone(new Date(), timezone);
  const dailyGoalMinutes = settingsRes.data?.daily_goal_minutes ?? 120;
  const records = recordsRes.data ?? [];
  const streaks = streaksRes.data ?? [];

  const byDay: Record<string, { seconds: number; sessions: number; goalMet: boolean }> = {};
  for (const r of records) {
    byDay[r.study_day] = {
      seconds: r.total_seconds,
      sessions: r.session_count,
      goalMet: r.goal_met
    };
  }

  const todaySeconds = byDay[today]?.seconds ?? 0;
  const todaySessions = byDay[today]?.sessions ?? 0;

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDaysToDayString(today, i - 6);
    return {
      day: d,
      label: formatDayLabel(d, { weekday: 'short' }),
      dateLabel: formatDayLabel(d, { month: 'short', day: 'numeric' }),
      seconds: byDay[d]?.seconds ?? 0,
      hours: Number(((byDay[d]?.seconds ?? 0) / 3600).toFixed(2)),
      goalMet: Boolean(byDay[d]?.goalMet)
    };
  });

  const weekSeconds = week.reduce((acc, w) => acc + w.seconds, 0);
  const monthPrefix = getCurrentMonthPrefix(today);
  const monthSeconds = records
    .filter((r) => r.study_day.startsWith(monthPrefix))
    .reduce((acc, r) => acc + r.total_seconds, 0);

  const heatmap = Array.from({ length: 35 }, (_, i) => {
    const d = addDaysToDayString(today, i - 34);
    const info = byDay[d];
    const streakRow = streaks.find((s) => s.study_day === d);
    return {
      day: d,
      seconds: info?.seconds ?? 0,
      goalMet: Boolean(info?.goalMet),
      isGraceDay: Boolean(streakRow?.is_grace_day)
    };
  });

  const majorTasks = majorRes.data ?? [];
  const minorTasks = minorRes.data ?? [];
  const completedToday =
    majorTasks.filter((t) => t.completed_day === today).length +
    minorTasks.filter((t) => t.completed_day === today).length;
  const remainingTasks =
    majorTasks.filter((t) => t.status !== 'completed').length +
    minorTasks.filter((t) => !t.completed).length;
  const overdueTasks =
    majorTasks.filter((t) => t.status !== 'completed' && t.due_date && t.due_date < today).length +
    minorTasks.filter((t) => !t.completed && t.due_date && t.due_date < today).length;

  const streakSummary = computeStreakSummary(today, records, streaks);

  return NextResponse.json({
    profile: profileRes.data,
    settings: settingsRes.data,
    today,
    timezone,
    dailyGoalMinutes,
    stats: {
      todaySeconds,
      todaySessions,
      weekSeconds,
      monthSeconds,
      completedToday,
      remainingTasks,
      overdueTasks,
      currentStreak: streakSummary.currentStreak,
      longestStreak: streakSummary.longestStreak,
      todayGoalMet: streakSummary.todayGoalMet,
      graceDaysUsedThisWeek: streakSummary.graceDaysUsedThisWeek
    },
    week,
    heatmap,
    upcomingMajor: majorTasks.filter((t) => t.status !== 'completed').slice(0, 4),
    upcomingMinor: minorTasks.filter((t) => !t.completed).slice(0, 5),
    recentSessions: recentSessionsRes.data ?? []
  });
}
