// app/(app)/workflows/WorkflowsBoard.tsx
// Client component: renders the workflow list and the "New Workflow" form.
// This needs "use client" because it uses React state (useState) for the
// form fields and the modal's open/closed state — Server Components can't
// use hooks.
"use client";

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Workflow, WorkflowAction } from '@/lib/types';

interface WorkflowsBoardProps {
  workflows: Workflow[];
}

export default function WorkflowsBoard({ workflows }: WorkflowsBoardProps) {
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
  const [actionType, setActionType] = useState<'add_tag' | 'move_stage'>(
    'add_tag'
  );
  const [actionValue, setActionValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Build the single action as JSON and insert a new workflow row.
  // trigger_config is left as an empty object for now -- none of the
  // trigger types need extra config yet, they're just matched by
  // trigger_type (see app/intake/page.tsx for the form_submitted check).
  const handleCreate = async () => {
    setSubmitting(true);
    setErrorMsg('');

    const action: WorkflowAction = { type: actionType, value: actionValue };

    const { error } = await supabase.from('workflows').insert({
      name,
      trigger_type: triggerType,
      trigger_config: {},
      actions: [action],
      is_active: true,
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
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Workflows</h1>
        <button
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700"
          onClick={() => setShowForm(true)}
        >
          New Workflow
        </button>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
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
                Actions
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Active
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {workflows.map((w) => (
              <tr key={w.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{w.name}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{w.trigger_type}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {w.actions.map((a, i) => (
                    <div key={i}>
                      {a.type}: {a.value}
                    </div>
                  ))}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${
                      w.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {w.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Create Workflow</h2>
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
                    those workflows only run when "Run Workflow" is clicked on a
                    contact. The other three are real automatic triggers, each
                    fired by runTriggeredWorkflows (lib/workflows.ts) from the
                    point in the code where the real event happens:
                      - form_submitted: app/intake/page.tsx, on form submit
                      - appointment_booked: appointments/AppointmentsBoard.tsx,
                        right after a new appointment is inserted
                      - appointment_no_show: same file, when a booked
                        appointment's status is changed to "no_show"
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
                  onChange={(e) =>
                    setActionType(e.target.value as 'add_tag' | 'move_stage')
                  }
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
                >
                  <option value="add_tag">Add Tag</option>
                  <option value="move_stage">Move Stage</option>
                </select>
              </div>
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
              {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={submitting || !name || !actionValue}
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
