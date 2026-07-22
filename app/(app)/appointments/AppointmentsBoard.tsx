// app/(app)/appointments/AppointmentsBoard.tsx
// Client component: renders the appointments list, the "New Appointment"
// form, and the per-row status controls. Needs "use client" for the same
// reason as the other *Board components -- it uses useState for the
// modal and form fields, which Server Components can't do.
"use client";

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { runTriggeredWorkflows } from '@/lib/workflows';
import type { Appointment } from '@/lib/types';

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

// Small style helper so the status column reads as a colored badge
// (matching the Active/Inactive badge on the Workflows page) instead of
// plain text.
function statusBadgeClasses(status: Appointment['status']) {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-700';
    case 'no_show':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-blue-100 text-blue-700';
  }
}

function statusLabel(status: Appointment['status']) {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'no_show':
      return 'No Show';
    default:
      return 'Booked';
  }
}

export default function AppointmentsBoard({
  appointments: initialAppointments,
  contacts,
}: AppointmentsBoardProps) {
  // Appointments are kept in local state (seeded from the server fetch)
  // so status changes can update the row immediately without a full page
  // reload -- same approach PipelineBoard uses for moving deals between
  // stages.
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
  // the moment an appointment's status becomes "no_show", we check for an
  // active "appointment_no_show" workflow and run it, via the same
  // runTriggeredWorkflows helper the "New Appointment" save (below) and
  // the intake form use. "completed" has no trigger -- only no_show does,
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
      await runTriggeredWorkflows('appointment_no_show', appointment.contact_id);
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Appointments</h1>
        <button
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700"
          onClick={() => setShowForm(true)}
        >
          New Appointment
        </button>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Contact
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Start
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                End
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {appointments.map((a) => (
              <tr key={a.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {a.contacts.first_name} {a.contacts.last_name}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {new Date(a.start_time).toLocaleString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {new Date(a.end_time).toLocaleString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${statusBadgeClasses(
                        a.status
                      )}`}
                    >
                      {statusLabel(a.status)}
                    </span>
                    {a.status === 'booked' && (
                      <>
                        <button
                          className="px-2 py-1 text-xs font-medium text-green-700 bg-green-50 rounded-md hover:bg-green-100"
                          onClick={() => handleMarkStatus(a, 'completed')}
                        >
                          Complete
                        </button>
                        <button
                          className="px-2 py-1 text-xs font-medium text-red-700 bg-red-50 rounded-md hover:bg-red-100"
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
    // for an active "appointment_booked" workflow and run it against this
    // contact -- same shared runTriggeredWorkflows helper the intake
    // form's form_submitted trigger and the no-show trigger above use.
    await runTriggeredWorkflows('appointment_booked', contactId);

    onCreated(newAppointment as Appointment);
    onClose();
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">New Appointment</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Contact</label>
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Start</label>
            <input
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">End</label>
            <input
              type="datetime-local"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
          <div className="flex justify-end space-x-2 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreate}
              disabled={submitting || !contactId || !startTime || !endTime}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
