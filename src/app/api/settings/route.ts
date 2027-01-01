import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { settingsUpdateSchema } from '@/lib/validators';

export async function GET() {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    const { data: created, error: createError } = await supabase
      .from('user_settings')
      .insert({ user_id: user.id })
      .select()
      .single();
    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 });
    }
    return NextResponse.json({ settings: created });
  }

  return NextResponse.json({ settings: data });
}

export async function PATCH(request: Request) {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const payload = { ...parsed.data };
  if (payload.grace_days_enabled === false) {
    payload.grace_days_per_week = 0;
  } else if (payload.grace_days_enabled === true && payload.grace_days_per_week === 0) {
    payload.grace_days_per_week = 1;
  }

  const { data, error } = await supabase
    .from('user_settings')
    .update(payload)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}
