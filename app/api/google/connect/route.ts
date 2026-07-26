// app/api/google/connect/route.ts
// Starts the Google OAuth flow. Requires a logged-in user (the calendar
// connection is tied to their account). Sets a short-lived, httpOnly
// anti-CSRF `state` cookie and redirects to Google's consent screen.
import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { createSupabaseServer } from '@/lib/supabase/server';
import { buildGoogleAuthUrl } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Only a logged-in user can connect a calendar.
  if (!user) return NextResponse.redirect(new URL('/login', request.url));

  try {
    const state = randomBytes(16).toString('hex');
    const authUrl = buildGoogleAuthUrl(state);
    const res = NextResponse.redirect(authUrl);
    // Verified against the `state` returned on the callback to prevent CSRF.
    res.cookies.set('g_oauth_state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 600, // 10 minutes
    });
    return res;
  } catch (err) {
    // Most likely a missing GOOGLE_* env var.
    console.error('Google connect failed:', err);
    return NextResponse.redirect(new URL('/settings?google=error', request.url));
  }
}
