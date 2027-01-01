import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeTimezone } from '@/lib/date';

export async function requireApiUser() {
  const supabase = createClient();
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      supabase,
      user: null,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    };
  }

  return { supabase, user, response: null };
}

export async function getUserTimezone(
  supabase: ReturnType<typeof createClient>,
  userId: string
): Promise<string> {
  const { data } = await supabase
    .from('profiles')
    .select('timezone')
    .eq('user_id', userId)
    .maybeSingle();
  return safeTimezone(data?.timezone);
}
