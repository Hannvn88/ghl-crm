// lib/supabase/server.ts
// The server Supabase client, used by Server Components, Server Actions,
// and Route Handlers.
//
// It reads the auth session from the request cookies (via next/headers),
// so server-rendered queries run under whoever is logged in -- exactly
// like the browser client, but on the server. With no session cookie the
// request is the `anon` Postgres role (read-only demo access); with the
// owner's session it's `authenticated` (full access).
//
// This is an async factory (not a shared singleton) because cookies()
// must be awaited per-request -- a module-level instance would leak one
// request's cookies into another.
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServer() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // getAll/setAll is the cookie interface @supabase/ssr expects.
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // In a Server Component render, cookies are read-only and
          // setting them throws -- that's fine, the middleware is what
          // actually refreshes the session cookie (see middleware.ts).
          // We swallow the error so read-only render contexts still work.
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component -- ignore.
          }
        },
      },
    }
  );
}
