// app/(app)/appointments/page.tsx
// Server component: fetches all appointments (with the linked contact's
// name) plus the full contact list, and hands both to the client board
// below. Same server-fetch/client-render split as pipeline and workflows.
import { createSupabaseServer } from '@/lib/supabase/server';
import AppointmentsBoard, { type ContactOption } from './AppointmentsBoard';
import GoogleCalendarSidebar from './GoogleCalendarSidebar';
import type { Appointment } from '@/lib/types';

// Same fix as the pipeline/workflows pages: without this, Next.js can
// prerender this server component's Supabase fetch at build time and
// serve that snapshot to every request instead of querying fresh.
export const dynamic = 'force-dynamic';

export default async function AppointmentsPage() {
  const supabase = await createSupabaseServer();

  // Fetch appointments with the linked contact's name, soonest first.
  const { data: appointments, error: appointmentsError } = await supabase
    .from('appointments')
    .select('*, contacts(first_name, last_name)')
    .order('start_time', { ascending: true });
  if (appointmentsError) throw appointmentsError;

  // Also fetch the contact list so the "New Appointment" form has
  // something to pick from without a second client-side round trip.
  const { data: contacts, error: contactsError } = await supabase
    .from('contacts')
    .select('id, first_name, last_name')
    .order('first_name', { ascending: true });
  if (contactsError) throw contactsError;

  return (
    <div className="mx-auto max-w-[1160px] px-6 sm:px-10 py-8">
      {/* Two columns on large screens: the CRM appointment board and, to
          its right, the read-only Google Calendar sidebar (clearly labeled
          as a separate, external source). Stacks on mobile. */}
      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <AppointmentsBoard
            appointments={appointments as Appointment[]}
            contacts={(contacts as ContactOption[]) ?? []}
          />
        </div>
        <div className="lg:w-72 shrink-0">
          <GoogleCalendarSidebar />
        </div>
      </div>
    </div>
  );
}
