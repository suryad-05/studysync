import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { isValidDayString } from '@/lib/date';
import { focusSessionCreateSchema } from '@/lib/validators';

export async function GET(request: Request) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { searchParams } = new URL(request.url);
  const dayParam = searchParams.get('day');
  const limitParam = Math.min(200, Math.max(1, Number(searchParams.get('limit') ?? 50)));

  let query = supabase
    .from('focus_sessions')
    .select('*, subject:subjects(id, name, color)')
    .order('ended_at', { ascending: false })
    .limit(limitParam);

  if (isValidDayString(dayParam)) {
    query = query.eq('study_day', dayParam);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sessions: data ?? [] });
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

  const parsed = focusSessionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  // Clamp actual_seconds so it can never exceed planned_seconds (prevents bad clock drift)
  const actualSeconds = Math.min(parsed.data.actual_seconds, parsed.data.planned_seconds);

  const { data, error } = await supabase
    .from('focus_sessions')
    .insert({
      ...parsed.data,
      user_id: user.id,
      actual_seconds: actualSeconds,
      subject_id: parsed.data.subject_id ?? null,
      major_task_id: parsed.data.major_task_id ?? null,
      minor_task_id: parsed.data.minor_task_id ?? null
    })
    .select('*, subject:subjects(id, name, color)')
    .single();

  if (error) {
    // 23505 = duplicate UUID primary key -> idempotent success (prevents double-counting)
    if (error.code === '23505') {
      const { data: existing } = await supabase
        .from('focus_sessions')
        .select('*, subject:subjects(id, name, color)')
        .eq('id', parsed.data.id)
        .eq('user_id', user.id)
        .maybeSingle();
      return NextResponse.json({ session: existing, duplicate: true }, { status: 200 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ session: data, duplicate: false }, { status: 201 });
}
