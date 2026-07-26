// app/(app)/settings/page.tsx
// Settings page. Currently just the Google Calendar connection. Server
// Component: it resolves the logged-in user and looks up their connection
// status server-side (via the service-role admin client, scoped to their
// own id -- the connections table is RLS-locked, so this is the only way
// to read it), then hands the status to the client controls.
import Link from 'next/link';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import GoogleConnection from './GoogleConnection';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  const { google } = await searchParams;

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Settings (and calendar connection) are for logged-in users only.
  if (!user) {
    return (
      <div className="p-4 sm:p-8 max-w-3xl mx-auto">
        <h1 className="text-2xl sm:text-3xl font-bold text-black tracking-tight">Settings</h1>
        <p className="text-sm text-gray-500 mt-2">
          Please{' '}
          <Link href="/login" className="underline hover:text-black">
            log in
          </Link>{' '}
          to manage settings.
        </p>
      </div>
    );
  }

  // Look up the connection (service role, scoped to this user).
  const admin = createSupabaseAdmin();
  const { data: conn } = await admin
    .from('google_calendar_connections')
    .select('google_email')
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-black tracking-tight">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Connect external services to your account.</p>
      </div>

      {/* Flash messages from the OAuth redirect. */}
      {google === 'connected' && (
        <div className="mb-4 text-sm text-black bg-gray-100 rounded-lg px-4 py-3">
          Google Calendar connected.
        </div>
      )}
      {google === 'error' && (
        <div className="mb-4 text-sm text-gray-600 bg-gray-100 rounded-lg px-4 py-3">
          Something went wrong connecting Google Calendar. Please try again.
        </div>
      )}

      <div className="bg-white rounded-lg shadow-soft p-5 sm:p-6">
        <h2 className="text-sm font-medium text-black">Google Calendar</h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">
          Connect your Google Calendar to see your upcoming events alongside CRM appointments.
          Read-only &mdash; nothing is written back to your calendar.
        </p>
        <GoogleConnection connected={!!conn} email={conn?.google_email ?? null} />
      </div>
    </div>
  );
}
