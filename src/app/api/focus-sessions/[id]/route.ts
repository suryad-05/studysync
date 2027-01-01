import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { error, count } = await supabase
    .from('focus_sessions')
    .delete({ count: 'exact' })
    .eq('id', params.id)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (count === 0) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
