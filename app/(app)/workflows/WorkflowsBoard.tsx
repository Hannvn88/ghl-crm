// app/(app)/workflows/WorkflowsBoard.tsx
// Client component: renders the workflow list and the"New Workflow" form.
// This needs"use client" because it uses React state (useState) for the
// form fields and the modal's open/closed state — Server Components can't
// use hooks.
"use client";

import { useState } from 'react';
import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import type { Workflow, WorkflowAction } from '@/lib/types';
import Modal from '@/app/components/Modal';
import { useAuth } from '@/app/components/AuthProvider';
import { WorkflowIcon as WorkflowIconLucide, CheckCircle2, Circle } from 'lucide-react';

interface WorkflowsBoardProps {
  workflows: Workflow[];
}

type ActionType = WorkflowAction['type'];

// Renders a one-line human-readable summary of an action for the list
// table. Each action type has a different shape (see WorkflowAction in
// lib/types.ts), so this can't just read a common".value" field.
function describeAction(a: WorkflowAction): string {
  if (a.type === 'add_tag') return `Add Tag: ${a.value}`;
  if (a.type === 'move_stage') return `Move Stage: ${a.value}`;
  const preview = a.message.length > 40 ? `${a.message.slice(0, 40)}…` : a.message;
  return `Send ${a.channel === 'sms' ? 'SMS' : 'Email'}: ${preview}`;
}

export default function WorkflowsBoard({ workflows }: WorkflowsBoardProps) {
  const { canEdit } = useAuth();
  const [showForm, setShowForm] = useState(false);

  // ---------- New workflow form state ----------
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<
    | 'tag_added'
    | 'stage_changed'
    | 'form_submitted'
    | 'appointment_booked'
    | 'appointment_no_show'
  >('tag_added');
  const [actionType, setActionType] = useState<ActionType>('add_tag');
  // Shared by add_tag/move_stage (the label just changes based on actionType).
  const [actionValue, setActionValue] = useState('');
  // Only used by send_message.
  const [channel, setChannel] = useState<'sms' | 'email'>('sms');
  const [message, setMessage] = useState('');
  // Kept as a string (not a number) so the field can be genuinely empty
  // -- "" means "no delay set" (same as 0), rather than defaulting to a
  // literal 0 the moment the input renders.
  const [delayHours, setDelayHours] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canSave =
    name.trim() !== '' &&
    (actionType === 'send_message' ? message.trim() !== '' : actionValue.trim() !== '');

  // Build the single action as JSON and insert a new workflow row.
  // trigger_config is left as an empty object for now -- none of the
  // trigger types need extra config yet, they're just matched by
  // trigger_type (see lib/workflows.ts's runTriggeredWorkflows).
  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMsg('');

    const action: WorkflowAction =
      actionType === 'send_message'
        ? { type: 'send_message', channel, message }
        : { type: actionType, value: actionValue };

    // Empty/0/negative all mean "no delay" -- null, matching the
    // original (pre-delay) behavior of running the action immediately.
    // See lib/workflows.ts's runWorkflow for how a positive value here
    // changes what happens at trigger time.
    const parsedDelay = Number(delayHours);
    const delay_hours = delayHours.trim() === '' || !Number.isFinite(parsedDelay) || parsedDelay <= 0
      ? null
      : parsedDelay;

    const { error } = await supabase.from('workflows').insert({
      name,
      trigger_type: triggerType,
      trigger_config: {},
      actions: [action],
      is_active: true,
      delay_hours,
    });

    if (error) {
      console.error('Failed to create workflow:', error);
      setErrorMsg('Failed to create workflow.');
    } else {
      setShowForm(false);
      // Simple refresh so the new workflow shows up in the list.
      window.location.reload();
    }
    setSubmitting(false);
  };

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
            Workflows
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Automations that run when a trigger fires, or when you run them manually.
          </p>
        </div>
        {canEdit && (
          <button
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-md hover:bg-gray-800 self-start sm:self-auto"
            onClick={() => setShowForm(true)}
          >
            New Workflow
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {workflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <WorkflowIconLucide className="w-8 h-8 text-gray-300 mb-3" />
            <p className="text-sm font-medium text-black">No workflows yet</p>
            <p className="text-sm text-gray-500 mt-1">
              Create one to automate a tag, a stage move, or a message.
            </p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Trigger
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Action
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Delay
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {workflows.map((w) => (
                <tr key={w.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
                    {w.name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {w.trigger_type}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
                    {w.actions.map((a, i) => (
                      <div key={i}>{describeAction(a)}</div>
                    ))}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {w.delay_hours && w.delay_hours > 0 ? `${w.delay_hours}h later` : 'Immediate'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {/* Active/Inactive differentiated by fill vs. outline +
                        icon shape, not color. */}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full ${
                        w.is_active
                          ? 'bg-black text-white'
                          : 'bg-white text-gray-500 border border-dashed border-gray-300'
                      }`}
                    >
                      {w.is_active ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Circle className="w-3 h-3" />
                      )}
                      {w.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <Modal title="Create Workflow" onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Trigger Type</label>
              {/* tag_added and stage_changed aren't wired to real events yet --
                  those workflows only run when"Run Workflow" is clicked on a
                  contact. The other three are real automatic triggers, each
                  fired by runTriggeredWorkflows (lib/workflows.ts) from the
                  point in the code where the real event happens:
                    - form_submitted: app/intake/page.tsx, on form submit
                    - appointment_booked: appointments/AppointmentsBoard.tsx,
                      right after a new appointment is inserted
                    - appointment_no_show: same file, when a booked
                      appointment's status is changed to"no_show"
                  Each one looks up active workflows matching its trigger_type
                  and runs them the moment that event occurs. */}
              <select
                value={triggerType}
                onChange={(e) =>
                  setTriggerType(
                    e.target.value as
                      | 'tag_added'
                      | 'stage_changed'
                      | 'form_submitted'
                      | 'appointment_booked'
                      | 'appointment_no_show'
                  )
                }
                className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
              >
                <option value="tag_added">Tag Added</option>
                <option value="stage_changed">Stage Changed</option>
                <option value="form_submitted">Form Submitted</option>
                <option value="appointment_booked">Appointment Booked</option>
                <option value="appointment_no_show">Appointment No-Show</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Action Type</label>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as ActionType)}
                className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
              >
                <option value="add_tag">Add Tag</option>
                <option value="move_stage">Move Stage</option>
                <option value="send_message">Send Message</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Delay (hours)
              </label>
              {/* Optional -- empty or 0 means the action runs immediately
                  when the trigger fires (today's behavior, unchanged).
                  Anything greater queues it into scheduled_actions instead;
                  see lib/workflows.ts's runWorkflow and
                  app/api/cron/run-scheduled-actions/route.ts for the rest
                  of that mechanism. */}
              <input
                type="number"
                min={0}
                step="any"
                value={delayHours}
                onChange={(e) => setDelayHours(e.target.value)}
                placeholder="0 = run immediately"
                className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
              />
            </div>

            {actionType === 'send_message' ? (
              // ---------------------------------------------------------
              // send_message fields: a channel selector and a message
              // body. The {{first_name}} placeholder isn't validated here
              // -- it's just plain text the person typing the workflow
              // knows about. The actual substitution happens in
              // lib/workflows.ts's runWorkflow, right before the
              // simulated message is saved, using the contact's real
              // first_name looked up at run time.
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as 'sms' | 'email')}
                    className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
                  >
                    <option value="sms">SMS</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Message</label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                    rows={4}
                    placeholder="Hi {{first_name}}, thanks for reaching out..."
                    className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    Use <code className="bg-gray-100 px-1 rounded">{'{{first_name}}'}</code> and
                    it&apos;ll be swapped for the contact&apos;s real first name when this runs.
                  </p>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  {actionType === 'add_tag' ? 'Tag Name' : 'Stage Name'}
                </label>
                <input
                  type="text"
                  value={actionValue}
                  onChange={(e) => setActionValue(e.target.value)}
                  required
                  placeholder={
                    actionType === 'add_tag' ? 'e.g. follow-up-sent' : 'e.g. Closed Won'
                  }
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
                />
              </div>
            )}

            {errorMsg && <p className="text-sm text-gray-500">{errorMsg}</p>}
            <div className="flex justify-end space-x-2 mt-4">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-white text-black border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreate}
                disabled={submitting || !canSave}
                className="px-4 py-2 bg-black text-white text-sm font-medium rounded-md hover:bg-gray-800 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
