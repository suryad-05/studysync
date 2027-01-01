import { NextResponse } from 'next/server';
import { getUserTimezone, requireApiUser } from '@/lib/api-auth';
import { getDayInTimezone } from '@/lib/date';
import { minorTaskCreateSchema } from '@/lib/validators';

export async function GET() {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { data, error } = await supabase
    .from('minor_tasks')
    .select('*, subject:subjects(id, name, color)')
    .order('completed', { ascending: true })
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ tasks: data ?? [] });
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

  const parsed = minorTaskCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const tz = await getUserTimezone(supabase, user.id);
  const today = getDayInTimezone(new Date(), tz);
  const done = Boolean(parsed.data.completed);

  const { data, error } = await supabase
    .from('minor_tasks')
    .insert({
      ...parsed.data,
      user_id: user.id,
      due_date: parsed.data.due_date ?? null,
      reminder_at: parsed.data.reminder_at ?? null,
      subject_id: parsed.data.subject_id ?? null,
      completed: done,
      completed_at: done ? new Date().toISOString() : null,
      completed_day: done ? today : null
    })
    .select('*, subject:subjects(id, name, color)')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ task: data }, { status: 201 });
}
