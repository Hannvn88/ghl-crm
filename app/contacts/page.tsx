// app/contacts/page.tsx
// This page lists contacts from Supabase and allows adding a new contact.
// The page is split into a server component (fetches data) and a client
// component (handles form state). All styling uses Tailwind CSS.
"use client";
export const dynamic = 'force-dynamic'; // Revalidate on each request


import { supabase } from '@/lib/supabase';
import { useState, useEffect } from 'react';
import type { Workflow } from '@/lib/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Client side data fetching using useEffect
// ---------------------------------------------------------------------------
// useEffect and useState already imported above
// We already imported useState earlier; keep it.
// Fetch contacts on mount
function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase
        .from('contacts')
        .select('id, first_name, last_name, email, phone, created_at')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Error fetching contacts:', error);
      } else {
        setContacts(data ?? []);
      }
    };
    fetch();
  }, []);
  return contacts;
}

// Fetch the list of workflows so the "Run Workflow" modal has something to
// pick from. Only active workflows make sense to run manually.
function useWorkflows() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase
        .from('workflows')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Error fetching workflows:', error);
      } else {
        setWorkflows(data ?? []);
      }
    };
    fetch();
  }, []);
  return workflows;
}

// ---------------------------------------------------------------------------
// Run a workflow's actions against a single contact, then log the outcome.
// ---------------------------------------------------------------------------
// This only supports the two action types that workflows can currently be
// built with (see app/workflows/WorkflowsBoard.tsx):
//   - add_tag: insert a row into contact_tags
//   - move_stage: look up a pipeline stage by name and move the contact's
//     most recent deal into it
// Every run — success or failure — gets logged to workflow_runs so there's
// an audit trail of what happened.
async function runWorkflow(contact: Contact, workflow: Workflow): Promise<'success' | 'failed'> {
  let status: 'success' | 'failed' = 'success';
  try {
    const action = workflow.actions[0];
    if (!action) throw new Error('Workflow has no actions defined');

    if (action.type === 'add_tag') {
      // contact_tags stores a tag_id foreign key, not the tag text, so
      // first resolve the name to an id -- same lookup pattern as
      // move_stage below, matched case-insensitively against tags.name.
      const { data: existingTag, error: tagLookupError } = await supabase
        .from('tags')
        .select('id')
        .ilike('name', action.value)
        .maybeSingle();
      if (tagLookupError) throw tagLookupError;

      let tagId = existingTag?.id;

      if (!tagId) {
        // No tag with that name yet -- create it and use the new id.
        const { data: newTag, error: createTagError } = await supabase
          .from('tags')
          .insert({ name: action.value })
          .select('id')
          .single();
        if (createTagError || !newTag) {
          throw createTagError ?? new Error('Failed to create tag');
        }
        tagId = newTag.id;
      }

      const { error: contactTagError } = await supabase
        .from('contact_tags')
        .insert({ contact_id: contact.id, tag_id: tagId });
      if (contactTagError) throw contactTagError;
    } else if (action.type === 'move_stage') {
      // The target value is free text entered on the workflow form, so we
      // match it against pipeline_stages.name to find the stage id.
      const { data: stage, error: stageError } = await supabase
        .from('pipeline_stages')
        .select('id')
        .eq('name', action.value)
        .single();
      if (stageError || !stage) {
        throw new Error(`No pipeline stage named "${action.value}"`);
      }

      // A contact can have multiple deals; we move the most recently
      // created one since there's no "primary deal" concept yet.
      const { data: deal, error: dealError } = await supabase
        .from('deals')
        .select('id')
        .eq('contact_id', contact.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      if (dealError || !deal) {
        throw new Error('This contact has no deal to move');
      }

      const { error: updateError } = await supabase
        .from('deals')
        .update({ stage_id: stage.id })
        .eq('id', deal.id);
      if (updateError) throw updateError;
    }
  } catch (err) {
    console.error('Workflow run failed:', err);
    status = 'failed';
  }

  // Log the run regardless of outcome.
  const { error: logError } = await supabase.from('workflow_runs').insert({
    workflow_id: workflow.id,
    contact_id: contact.id,
    status,
  });
  if (logError) console.error('Failed to log workflow run:', logError);

  return status;
}

// ---------------------------------------------------------------------------
// Client components
// ---------------------------------------------------------------------------
// The "use client" directive tells Next.js this component runs in the
// browser and can use React hooks.
// eslint-disable-next-line react/display-name
export const ClientPage = ({ contacts }: { contacts: Contact[] }) => {
  'use client';
  const [showForm, setShowForm] = useState(false);
  const workflows = useWorkflows();
  // Tracks which contact the "Run Workflow" modal is currently open for.
  // null means the modal is closed.
  const [runWorkflowContact, setRunWorkflowContact] = useState<Contact | null>(
    null
  );
  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Contacts</h1>
        <button
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700"
          onClick={() => setShowForm(true)}
        >
          New Contact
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
                Email
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Phone
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Date Added
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Workflows
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {contacts.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                  {c.first_name} {c.last_name}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{c.email}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{c.phone}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                  {new Date(c.created_at).toLocaleDateString()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <button
                    className="px-3 py-1.5 text-sm font-medium bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50"
                    disabled={workflows.length === 0}
                    title={workflows.length === 0 ? 'No active workflows to run' : undefined}
                    onClick={() => setRunWorkflowContact(c)}
                  >
                    Run Workflow
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && <AddContactForm onClose={() => setShowForm(false)} />}
      {runWorkflowContact && (
        <RunWorkflowModal
          contact={runWorkflowContact}
          workflows={workflows}
          onClose={() => setRunWorkflowContact(null)}
        />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Run Workflow modal: pick an existing workflow and execute it against a
// single contact right away (no real triggers yet -- this is the only way
// a workflow's actions currently run).
// ---------------------------------------------------------------------------
function RunWorkflowModal({
  contact,
  workflows,
  onClose,
}: {
  contact: Contact;
  workflows: Workflow[];
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState(workflows[0]?.id ?? '');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<'success' | 'failed' | null>(null);

  const handleRun = async () => {
    const workflow = workflows.find((w) => w.id === selectedId);
    if (!workflow) return;
    setRunning(true);
    const status = await runWorkflow(contact, workflow);
    setResult(status);
    setRunning(false);
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Run Workflow on {contact.first_name} {contact.last_name}
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Workflow</label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            >
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          {result === 'success' && (
            <p className="text-sm text-green-600">Workflow ran successfully.</p>
          )}
          {result === 'failed' && (
            <p className="text-sm text-red-600">
              Workflow failed. Check the console for details.
            </p>
          )}
          <div className="flex justify-end space-x-2 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleRun}
              disabled={running || !selectedId}
              className="px-4 py-2 bg-purple-600 text-white text-sm font-medium rounded-md hover:bg-purple-700 disabled:opacity-50"
            >
              {running ? 'Running...' : 'Run'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Add contact modal form
// ---------------------------------------------------------------------------
function AddContactForm({ onClose }: { onClose: () => void }) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    const { error } = await supabase
      .from('contacts')
      .insert({ first_name: firstName, last_name: lastName, email, phone });
    if (error) {
      console.error('Insert error:', error);
      setErrorMsg('Failed to add contact.');
    } else {
      onClose();
      // Refresh the page to show the new contact
      window.location.reload();
    }
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Add New Contact</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">First Name</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Last Name</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm"
            />
          </div>
          {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
          <div className="flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page entry point
// ---------------------------------------------------------------------------
export default function Page() {
  const contacts = useContacts();
  return <ClientPage contacts={contacts} />;
}
