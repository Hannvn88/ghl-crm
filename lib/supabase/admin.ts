// lib/supabase/admin.ts
// The service-role Supabase client -- SERVER-ONLY. This uses the
// SUPABASE_SERVICE_ROLE_KEY, which bypasses Row-Level Security entirely.
//
// SECURITY: this key must NEVER reach the browser. It is read from a
// non-NEXT_PUBLIC_ env var (so Next.js won't expose it to the client
// bundle), and this module must only ever be imported from server-only
// code -- currently the cron route (app/api/cron/run-scheduled-actions)
// and the intake server action (app/intake/actions.ts). Both are places
// that legitimately need to write on behalf of someone who has no login
// session: the cron runs unattended, and the public intake form is used
// by anonymous strangers who are otherwise read-only under RLS.
//
// It's created lazily inside a function (not at module load) so that
// importing this file from a context missing the key doesn't crash at
// import time, and so the key is only touched on the server.
import { createClient } from '@supabase/supabase-js';

export function createSupabaseAdmin() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  }

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    // No session persistence -- this client is stateless and per-invocation.
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
