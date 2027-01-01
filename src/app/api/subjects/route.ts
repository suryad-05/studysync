import { NextResponse } from 'next/server';
import { getUserTimezone, requireApiUser } from '@/lib/api-auth';
import { getDayInTimezone, getWeekStart } from '@/lib/date';
import { subjectCreateSchema } from '@/lib/validators';

export async function GET() {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const tz = await getUserTimezone(supabase, user.id);
  const today = getDayInTimezone(new Date(), tz);
  const weekStart = getWeekStart(today);

  const [subjectsRes, sessionsRes, majorRes, minorRes] = await Promise.all([
    supabase.from('subjects').select('*').order('name', { ascending: true }),
    supabase
      .from('focus_sessions')
      .select('subject_id, actual_seconds, study_day')
      .eq('mode', 'focus'),
    supabase.from('major_tasks').select('subject_id').neq('status', 'completed'),
    supabase.from('minor_tasks').select('subject_id').eq('completed', false)
  ]);

  if (subjectsRes.error) {
    return NextResponse.json({ error: subjectsRes.error.message }, { status: 500 });
  }

  const totalBySub: Record<string, number> = {};
  const weekBySub: Record<string, number> = {};
  const countBySub: Record<string, number> = {};
  const tasksBySub: Record<string, number> = {};

  for (const s of sessionsRes.data ?? []) {
    if (!s.subject_id) continue;
    totalBySub[s.subject_id] = (totalBySub[s.subject_id] ?? 0) + s.actual_seconds;
    countBySub[s.subject_id] = (countBySub[s.subject_id] ?? 0) + 1;
    if (s.study_day >= weekStart && s.study_day <= today) {
      weekBySub[s.subject_id] = (weekBySub[s.subject_id] ?? 0) + s.actual_seconds;
    }
  }
  for (const t of [...(majorRes.data ?? []), ...(minorRes.data ?? [])]) {
    if (!t.subject_id) continue;
    tasksBySub[t.subject_id] = (tasksBySub[t.subject_id] ?? 0) + 1;
  }

  const subjects = (subjectsRes.data ?? []).map((sub) => ({
    ...sub,
    goal_hours_per_week: Number(sub.goal_hours_per_week ?? 0),
    total_seconds: totalBySub[sub.id] ?? 0,
    week_seconds: weekBySub[sub.id] ?? 0,
    session_count: countBySub[sub.id] ?? 0,
    task_count: tasksBySub[sub.id] ?? 0
  }));

  return NextResponse.json({ subjects });
}

export async function POST(request: Request) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = subjectCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from('subjects')
    .insert({ ...parsed.data, user_id: user.id })
    .select()
    .single();

  if (error) {
    const status = error.code === '23505' ? 409 : 500;
    const message =
      error.code === '23505' ? 'A subject with that name already exists.' : error.message;
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({ subject: data }, { status: 201 });
}
