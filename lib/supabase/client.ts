// lib/supabase/client.ts
// The browser Supabase client, used by Client Components ("use client").
//
// Why this exists (and replaced the old single lib/supabase.ts): once RLS
// + Auth are on, the logged-in owner's session lives in cookies shared
// between the browser and the server. A plain supabase-js client stores
// its session in localStorage and wouldn't see that cookie, so a
// browser-side query wouldn't run as the logged-in user. @supabase/ssr's
// createBrowserClient reads/writes the same cookie the server uses, so
// client-component queries run under the correct identity:
//   - not logged in  -> Postgres role `anon`          -> read-only (demo)
//   - logged in owner -> Postgres role `authenticated` -> full access
// createBrowserClient is safe to call repeatedly (it memoizes a single
// instance under the hood), so exporting one shared instance is fine.
"use client";

import { createBrowserClient } from '@supabase/ssr';

export const supabaseBrowser = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
