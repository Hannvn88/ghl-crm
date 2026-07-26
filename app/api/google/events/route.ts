// app/api/google/events/route.ts
// Returns the logged-in user's Google Calendar events for the next 7 days,
// for the sidebar on the Appointments page. Read-only.
//
// Flow: authenticate the user -> read THEIR refresh_token (service-role
// admin client, scoped to their id) -> exchange it for a short-lived
// access token -> fetch events. The refresh token never leaves the server;
// only the resulting event list is returned to the browser.
import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { refreshAccessToken, fetchCalendarEvents } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ connected: false, events: [] }, { status: 401 });

  const admin = createSupabaseAdmin();
  const { data: conn } = await admin
    .from('google_calendar_connections')
    .select('refresh_token, google_email')
    .eq('user_id', user.id)
    .maybeSingle();

  // No connection yet -> the sidebar shows a "connect" prompt.
  if (!conn) return NextResponse.json({ connected: false, events: [] });

  const accessToken = await refreshAccessToken(conn.refresh_token);
  if (!accessToken) {
    // Refresh failed (token revoked/expired) -- report connected-but-broken
    // so the UI can nudge the user to reconnect.
    return NextResponse.json({
      connected: true,
      email: conn.google_email,
      events: [],
      error: 'Could not refresh Google access. Try reconnecting.',
    });
  }

  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const events = await fetchCalendarEvents(accessToken, now, in7Days);

  return NextResponse.json({ connected: true, email: conn.google_email, events });
}
