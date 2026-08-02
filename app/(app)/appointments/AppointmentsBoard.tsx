// app/(app)/appointments/AppointmentsBoard.tsx
// Client component: renders the appointments list, the"New Appointment"
// form, and the per-row status controls. Needs"use client" for the same
// reason as the other *Board components -- it uses useState for the
// modal and form fields, which Server Components can't do.
"use client";

import { useState } from 'react';
import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import { runTriggeredWorkflows } from '@/lib/workflows';
import type { Appointment } from '@/lib/types';
import Modal from '@/app/components/Modal';
import { useAuth } from '@/app/components/AuthProvider';
import { Calendar, Clock, CheckCircle2, XCircle } from 'lucide-react';

// Minimal shape needed for the contact-picker dropdown -- not the full
// Contact record (email/phone/etc aren't needed here), so this stays a
// local type instead of overloading lib/types.ts's Contact, which is
// already used elsewhere as a narrower join-only projection.
export interface ContactOption {
  id: string;
  first_name: string;
  last_name: string;
}

interface AppointmentsBoardProps {
  appointments: Appointment[];
  contacts: ContactOption[];
}

// Status is differentiated by icon shape + fill vs. outline, not color:
// Booked = outline + clock, Completed = solid black fill + check,
// No-Show = dashed outline + x. Same visual language as the Workflows
// Active/Inactive badge.
function StatusBadge({ status }: { status: Appointment['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-black text-white">
        <CheckCircle2 className="w-3 h-3" />
        Completed
      </span>
    );
  }
  if (status === 'no_show') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-white text-black/50 border border-dashed border-black/10">
        <XCircle className="w-3 h-3" />
        No-Show
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-white text-black/60 border border-black/10">
      <Clock className="w-3 h-3" />
      Booked
    </span>
  );
}

export default function AppointmentsBoard({
  appointments: initialAppointments,
  contacts,
}: AppointmentsBoardProps) {
  // Appointments are kept in local state (seeded from the server fetch)
  // so status changes can update the row immediately without a full page
  // reload -- same approach PipelineBoard uses for moving deals between
  // stages.
  const { canEdit } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments);
  const [showForm, setShowForm] = useState(false);

  // Called after a new appointment is created (see NewAppointmentModal
  // below). Re-sorts by start_time so the new row lands in the right spot
  // instead of always appearing at the end.
  const handleCreated = (appointment: Appointment) => {
    setAppointments((prev) =>
      [...prev, appointment].sort(
        (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      )
    );
  };

  // ---------------------------------------------------------------------
  // Mark an appointment as completed or no_show.
  // ---------------------------------------------------------------------
  // This is also where the second automatic trigger in the app lives:
  // the moment an appointment's status becomes"no_show", we check for an
  // active"appointment_no_show" workflow and run it, via the same
  // runTriggeredWorkflows helper the"New Appointment" save (below) and
  // the intake form use."completed" has no trigger -- only no_show does,
  // per how the workflow system is defined right now.
  const handleMarkStatus = async (
    appointment: Appointment,
    newStatus: 'completed' | 'no_show'
  ) => {
    const { error } = await supabase
      .from('appointments')
      .update({ status: newStatus })
      .eq('id', appointment.id);

    if (error) {
      console.error('Failed to update appointment status:', error);
      return;
    }

    // Optimistic local update so the row reflects the new status right away.
    setAppointments((prev) =>
      prev.map((a) => (a.id === appointment.id ? { ...a, status: newStatus } : a))
    );

    if (newStatus === 'no_show') {
      // Wrapped explicitly (unlike the appointment_booked call in
      // NewAppointmentModal below) because this runs from a click handler
      // with nothing awaiting it from the caller's side -- if
      // runTriggeredWorkflows ever threw instead of resolving, it would
      // otherwise surface only as an unhandled promise rejection instead
      // of a clear, attributable log line.
      try {
        await runTriggeredWorkflows(supabase, 'appointment_no_show', appointment.contact_id);
      } catch (err) {
        console.error('appointment_no_show trigger failed:', err);
      }
    }
  };

  return (
    // Outer page padding/width now lives in appointments/page.tsx so the
    // board can sit next to the Google Calendar sidebar in a two-column
    // layout. This root is just the board's own content.
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">
            Appointments
          </h1>
          <p className="text-sm text-black/50 mt-1">Book and track meetings with contacts.</p>
        </div>
        {canEdit && (
          <button
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85 self-start sm:self-auto"
            onClick={() => setShowForm(true)}
          >
            New Appointment
          </button>
        )}
      </div>

      <div className="bg-white rounded-[14px] shadow-soft overflow-x-auto">
        {appointments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <Calendar className="w-8 h-8 text-black/25 mb-3" />
            <p className="text-sm font-medium text-black">No appointments yet</p>
            <p className="text-sm text-black/50 mt-1">Book one to get started.</p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-black/[0.06]">
            <thead className="bg-black/[0.02]">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Contact
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Start
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  End
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-black/50 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-black/[0.06]">
              {appointments.map((a) => (
                <tr key={a.id} className="hover:bg-black/[0.03]">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
                    {a.contacts.first_name} {a.contacts.last_name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-black/60">
                    {new Date(a.start_time).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-black/60">
                    {new Date(a.end_time).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status} />
                      {canEdit && a.status === 'booked' && (
                        <>
                          <button
                            className="px-2 py-1 text-xs font-medium text-black border border-black/10 rounded-full hover:bg-black/[0.03]"
                            onClick={() => handleMarkStatus(a, 'completed')}
                          >
                            Complete
                          </button>
                          <button
                            className="px-2 py-1 text-xs font-medium text-black/50 border border-dashed border-black/10 rounded-lg hover:bg-black/[0.03]"
                            onClick={() => handleMarkStatus(a, 'no_show')}
                          >
                            No-Show
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <NewAppointmentModal
          contacts={contacts}
          onClose={() => setShowForm(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// New Appointment modal
// ---------------------------------------------------------------------------
function NewAppointmentModal({
  contacts,
  onClose,
  onCreated,
}: {
  contacts: ContactOption[];
  onClose: () => void;
  onCreated: (appointment: Appointment) => void;
}) {
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMsg('');

    // datetime-local inputs give back a local-time string with no
    // timezone info; new Date(...) parses it in the browser's local
    // timezone, and toISOString() converts that to the UTC timestamp
    // Supabase expects.
    const { data: newAppointment, error } = await supabase
      .from('appointments')
      .insert({
        contact_id: contactId,
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
      })
      // Re-select with the joined contact name so the new row can be
      // rendered immediately without re-fetching the whole list.
      .select('*, contacts(first_name, last_name)')
      .single();

    if (error || !newAppointment) {
      console.error('Failed to create appointment:', error);
      setErrorMsg('Failed to create appointment.');
      setSubmitting(false);
      return;
    }

    // Automatic trigger: the moment a new appointment is created, check
    // for an active"appointment_booked" workflow and run it against this
    // contact -- same shared runTriggeredWorkflows helper the intake
    // form's form_submitted trigger and the no-show trigger above use.
    await runTriggeredWorkflows(supabase, 'appointment_booked', contactId);

    onCreated(newAppointment as Appointment);
    onClose();
    setSubmitting(false);
  };

  return (
    <Modal title="New Appointment" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-black/70">Contact</label>
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
          >
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} {c.last_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-black/70">Start</label>
          <input
            type="datetime-local"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
            className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-black/70">End</label>
          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            required
            className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm"
          />
        </div>
        {errorMsg && <p className="text-sm text-black/50">{errorMsg}</p>}
        <div className="flex justify-end space-x-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-black border border-black/10 text-sm font-medium rounded-full hover:bg-black/[0.03]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            disabled={submitting || !contactId || !startTime || !endTime}
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
