import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { subjectUpdateSchema } from '@/lib/validators';

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = subjectUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from('subjects')
    .update(parsed.data)
    .eq('id', params.id)
    .eq('user_id', user.id)
    .select()
    .maybeSingle();

  if (error) {
    const status = error.code === '23505' ? 409 : 500;
    const message =
      error.code === '23505' ? 'A subject with that name already exists.' : error.message;
    return NextResponse.json({ error: message }, { status });
  }
  if (!data) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }

  return NextResponse.json({ subject: data });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { error, count } = await supabase
    .from('subjects')
    .delete({ count: 'exact' })
    .eq('id', params.id)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (count === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
