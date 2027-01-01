import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { profileUpdateSchema } from '@/lib/validators';

export async function GET() {
  const { supabase, user, response } = await requireApiUser();
  if (response || !user) return response!;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    const fallback = {
      user_id: user.id,
      full_name: String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? ''),
      email: user.email ?? '',
      timezone: String(user.user_metadata?.timezone ?? 'UTC')
    };
    const { data: created, error: createError } = await supabase
      .from('profiles')
      .insert(fallback)
      .select()
      .single();
    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 500 });
    }
    return NextResponse.json({ profile: created });
  }

  return NextResponse.json({ profile: data });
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

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(parsed.data)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ profile: data });
}
