import { NextResponse } from 'next/server';
import { getUserTimezone, requireApiUser } from '@/lib/api-auth';
import { getDayInTimezone } from '@/lib/date';

export async function GET(request: Request) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const tz = await getUserTimezone(supabase, user.id);
  const today = getDayInTimezone(new Date(), tz);
  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get('month');
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);

  const [year, mon] = month.split('-').map(Number);
  const firstDay = `${month}-01`;
  const lastDayNum = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const lastDay = `${month}-${String(lastDayNum).padStart(2, '0')}`;

  const [recordsRes, streaksRes, sessionsRes, majorRes, minorRes] = await Promise.all([
    supabase
      .from('study_records')
      .select('*')
      .gte('study_day', firstDay)
      .lte('study_day', lastDay),
    supabase
      .from('daily_streaks')
      .select('*')
      .gte('study_day', firstDay)
      .lte('study_day', lastDay),
    supabase
      .from('focus_sessions')
      .select('*, subject:subjects(id, name, color)')
      .eq('mode', 'focus')
      .gte('study_day', firstDay)
      .lte('study_day', lastDay)
      .order('ended_at', { ascending: false }),
    supabase
      .from('major_tasks')
      .select('id, title, due_date, status, priority, subject:subjects(id, name, color)')
      .gte('due_date', firstDay)
      .lte('due_date', lastDay),
    supabase
      .from('minor_tasks')
      .select('id, title, due_date, completed, subject:subjects(id, name, color)')
      .gte('due_date', firstDay)
      .lte('due_date', lastDay)
  ]);

  return NextResponse.json({
    month,
    today,
    firstDay,
    lastDay,
    records: recordsRes.data ?? [],
    streaks: streaksRes.data ?? [],
    sessions: sessionsRes.data ?? [],
    majorTasks: majorRes.data ?? [],
    minorTasks: minorRes.data ?? []
  });
}
