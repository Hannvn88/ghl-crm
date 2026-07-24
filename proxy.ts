// proxy.ts
// (Next.js 16 renamed the old `middleware` file convention to `proxy` --
// same idea, runs on the server before a request is completed.)
//
// Keeps the logged-in owner's Supabase session fresh. Auth tokens expire;
// without something refreshing them, the owner would silently get logged
// out mid-session. This is the standard @supabase/ssr session refresh: on
// each matched request it creates a server client wired to the
// request/response cookies, calls getUser() (which transparently
// refreshes the token if needed), and lets the updated session cookie ride
// back out on the response.
//
// Note: this does NOT gate access. Anonymous visitors are allowed through
// everywhere -- they simply act as the read-only `anon` Postgres role once
// they hit a query. Access control is enforced by RLS in the database, not
// here.
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Write refreshed cookies onto both the request (so downstream
          // reads in this same pass see them) and the response (so the
          // browser stores them).
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Touching getUser() is what triggers the refresh. We don't need the
  // result here.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  // Run on all app routes except Next.js internals and static assets.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
