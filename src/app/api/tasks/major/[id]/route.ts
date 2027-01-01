import { NextResponse } from 'next/server';
import { getUserTimezone, requireApiUser } from '@/lib/api-auth';
import { getDayInTimezone } from '@/lib/date';
import { majorTaskUpdateSchema } from '@/lib/validators';

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = majorTaskUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.status !== undefined) {
    if (parsed.data.status === 'completed') {
      const tz = await getUserTimezone(supabase, user.id);
      updates.completed_at = new Date().toISOString();
      updates.completed_day = getDayInTimezone(new Date(), tz);
    } else {
      updates.completed_at = null;
      updates.completed_day = null;
    }
  }

  const { data, error } = await supabase
    .from('major_tasks')
    .update(updates)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select('*, subject:subjects(id, name, color)')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  return NextResponse.json({ task: data });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { error, count } = await supabase
    .from('major_tasks')
    .delete({ count: 'exact' })
    .eq('id', params.id)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (count === 0) {
    return NextResponse.json({ error: 'Task not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
