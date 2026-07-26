// app/api/google/disconnect/route.ts
// Removes the logged-in user's stored Google Calendar connection.
// Scoped to the session user's id, so a user can only ever disconnect
// their own calendar.
import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function POST() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const admin = createSupabaseAdmin();
  await admin.from('google_calendar_connections').delete().eq('user_id', user.id);
  return NextResponse.json({ ok: true });
}
