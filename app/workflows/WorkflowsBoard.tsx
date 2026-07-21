// app/workflows/WorkflowsBoard.tsx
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
  const [triggerType, setTriggerType] = useState<'tag_added' | 'stage_changed'>(
    'tag_added'
  );
  const [actionType, setActionType] = useState<'add_tag' | 'move_stage'>(
    'add_tag'
  );
  const [actionValue, setActionValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Build the single action as JSON and insert a new workflow row.
  // trigger_config is left as an empty object for now since no real
  // triggers exist yet — workflows only run when manually triggered from
  // the contacts page.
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
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-semibold">Workflows</h1>
        <button
          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
          onClick={() => setShowForm(true)}
        >
          New Workflow
        </button>
      </div>

      <table className="min-w-full divide-y divide-gray-200">
        <thead>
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
            <tr key={w.id}>
              <td className="px-6 py-4 whitespace-nowrap">{w.name}</td>
              <td className="px-6 py-4 whitespace-nowrap">{w.trigger_type}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                {w.actions.map((a, i) => (
                  <div key={i}>
                    {a.type}: {a.value}
                  </div>
                ))}
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                {w.is_active ? 'Active' : 'Inactive'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {showForm && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">Create Workflow</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Trigger Type</label>
                {/* No real triggers fire yet -- this is stored for later use
                    once automatic triggering is built. For now, workflows
                    only run when "Run Workflow" is clicked on a contact. */}
                <select
                  value={triggerType}
                  onChange={(e) =>
                    setTriggerType(e.target.value as 'tag_added' | 'stage_changed')
                  }
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2"
                >
                  <option value="tag_added">Tag Added</option>
                  <option value="stage_changed">Stage Changed</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium">Action Type</label>
                <select
                  value={actionType}
                  onChange={(e) =>
                    setActionType(e.target.value as 'add_tag' | 'move_stage')
                  }
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2"
                >
                  <option value="add_tag">Add Tag</option>
                  <option value="move_stage">Move Stage</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium">
                  {actionType === 'add_tag' ? 'Tag Name' : 'Target Stage Name'}
                </label>
                <input
                  type="text"
                  value={actionValue}
                  onChange={(e) => setActionValue(e.target.value)}
                  required
                  placeholder={
                    actionType === 'add_tag' ? 'e.g. follow-up-sent' : 'e.g. Closed Won'
                  }
                  className="mt-1 block w-full border border-gray-300 rounded-md p-2"
                />
              </div>
              {errorMsg && <p className="text-red-600">{errorMsg}</p>}
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 bg-gray-200 rounded"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={submitting || !name || !actionValue}
                  className="px-4 py-2 bg-green-600 text-white rounded disabled:opacity-50"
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
