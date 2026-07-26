// app/api/google/callback/route.ts
// Google redirects here after consent. We verify the anti-CSRF state,
// exchange the code for tokens, and store the long-lived refresh_token.
//
// Token storage: written with the SERVICE-ROLE admin client into
// google_calendar_connections, keyed to the logged-in user's id. That
// table is RLS-locked (no policies), so the token is never readable from
// any browser -- only server routes (scoped to the session user) can touch
// it. This is what "stored securely, scoped to that user only" means here.
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { exchangeCodeForTokens, emailFromIdToken } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  // Verify the state cookie set in /connect.
  const cookieStore = await cookies();
  const savedState = cookieStore.get('g_oauth_state')?.value;
  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL('/settings?google=error', request.url));
  }

  // Must still be the same logged-in user.
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', request.url));

  try {
    const tokens = await exchangeCodeForTokens(code);
    // Google only returns a refresh_token when access_type=offline +
    // prompt=consent (both set in buildGoogleAuthUrl). If it's missing,
    // something's off -- bail rather than store a useless connection.
    if (!tokens.refresh_token) {
      console.error('No refresh_token from Google:', tokens.error, tokens.error_description);
      return NextResponse.redirect(new URL('/settings?google=error', request.url));
    }

    const email = emailFromIdToken(tokens.id_token);
    const admin = createSupabaseAdmin();
    await admin.from('google_calendar_connections').upsert({
      user_id: user.id,
      refresh_token: tokens.refresh_token,
      google_email: email,
    });

    const res = NextResponse.redirect(new URL('/settings?google=connected', request.url));
    res.cookies.delete('g_oauth_state');
    return res;
  } catch (err) {
    console.error('Google callback failed:', err);
    return NextResponse.redirect(new URL('/settings?google=error', request.url));
  }
}
