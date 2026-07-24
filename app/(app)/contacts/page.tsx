// app/(app)/contacts/page.tsx
// This page lists contacts from Supabase and allows adding a new contact.
// The page is split into a server component (fetches data) and a client
// component (handles form state). All styling uses Tailwind CSS.
"use client";
export const dynamic = 'force-dynamic'; // Revalidate on each request

import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import type { Workflow, Message } from '@/lib/types';
import { runWorkflow } from '@/lib/workflows';
import Modal from '@/app/components/Modal';
import { useAuth } from '@/app/components/AuthProvider';
import { Users, Workflow as WorkflowIcon, MessageSquare, Smartphone, Mail } from 'lucide-react';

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

// Fetch the list of workflows so the"Run Workflow" modal has something to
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
// Client components
// ---------------------------------------------------------------------------
// runWorkflow (executing a workflow's actions against a contact, then
// logging to workflow_runs) now lives in lib/workflows.ts, shared with the
// automatic form_submitted trigger on the public intake page -- see
// app/intake/page.tsx.
export const ClientPage = ({ contacts }: { contacts: Contact[] }) => {
  'use client';
  // canEdit gates every mutating control on this page for read-only demo
  // visitors (see AuthProvider). Messages is a read action, so it stays.
  const { canEdit } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const workflows = useWorkflows();
  // Tracks which contact each modal is currently open for. null means closed.
  const [runWorkflowContact, setRunWorkflowContact] = useState<Contact | null>(null);
  const [messagesContact, setMessagesContact] = useState<Contact | null>(null);

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
            Contacts
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Everyone in your CRM, and where each one stands.
          </p>
        </div>
        {canEdit && (
          <button
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-md hover:bg-gray-800 self-start sm:self-auto"
            onClick={() => setShowForm(true)}
          >
            New Contact
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {contacts.length === 0 ? (
          <EmptyState />
        ) : (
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
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {contacts.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-black">
                    {/* Name links to the contact's detail view / timeline. */}
                    <Link href={`/contacts/${c.id}`} className="hover:underline">
                      {c.first_name} {c.last_name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{c.email}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{c.phone}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {new Date(c.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <button
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                          disabled={workflows.length === 0}
                          title={workflows.length === 0 ? 'No active workflows to run' : undefined}
                          onClick={() => setRunWorkflowContact(c)}
                        >
                          <WorkflowIcon className="w-3.5 h-3.5" />
                          Run Workflow
                        </button>
                      )}
                      <button
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-gray-300 rounded-md hover:bg-gray-50"
                        onClick={() => setMessagesContact(c)}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Messages
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && <AddContactForm onClose={() => setShowForm(false)} />}
      {runWorkflowContact && (
        <RunWorkflowModal
          contact={runWorkflowContact}
          workflows={workflows}
          onClose={() => setRunWorkflowContact(null)}
        />
      )}
      {messagesContact && (
        <MessagesModal contact={messagesContact} onClose={() => setMessagesContact(null)} />
      )}
    </div>
  );
};

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <Users className="w-8 h-8 text-gray-300 mb-3" />
      <p className="text-sm font-medium text-black">No contacts yet</p>
      <p className="text-sm text-gray-500 mt-1">
        Add your first contact, or wait for one to come in through the intake form.
      </p>
    </div>
  );
}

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
  // 'scheduled' means the workflow has a delay_hours > 0 set, so
  // runWorkflow queued the action into scheduled_actions instead of
  // running it now -- see lib/workflows.ts.
  const [result, setResult] = useState<'success' | 'failed' | 'scheduled' | null>(null);

  const handleRun = async () => {
    const workflow = workflows.find((w) => w.id === selectedId);
    if (!workflow) return;
    setRunning(true);
    const status = await runWorkflow(supabase, contact.id, workflow);
    setResult(status);
    setRunning(false);
  };

  return (
    <Modal title={`Run Workflow on ${contact.first_name} ${contact.last_name}`} onClose={onClose}>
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
          <p className="text-sm text-black font-medium">Workflow ran successfully.</p>
        )}
        {result === 'scheduled' && (
          <p className="text-sm text-black font-medium">
            Workflow scheduled -- its action will run later instead of immediately.
          </p>
        )}
        {result === 'failed' && (
          <p className="text-sm text-gray-500">Workflow failed. Check the console for details.</p>
        )}
        <div className="flex justify-end space-x-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-black border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={running || !selectedId}
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-md hover:bg-gray-800 disabled:opacity-50"
          >
            {running ? 'Running...' : 'Run'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Messages modal: the simulated SMS/Email history for one contact. Every
// row here came from a send_message workflow action (see
// lib/workflows.ts) inserting into the"messages" table instead of
// actually calling a real provider -- this is just that table's contents,
// styled to read like a real conversation thread.
// ---------------------------------------------------------------------------
function MessagesModal({ contact, onClose }: { contact: Contact; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('contact_id', contact.id)
        .order('sent_at', { ascending: true });
      if (error) {
        console.error('Failed to fetch messages:', error);
      } else {
        setMessages(data ?? []);
      }
      setLoading(false);
    };
    fetchMessages();
  }, [contact.id]);

  return (
    <Modal title={`Messages with ${contact.first_name} ${contact.last_name}`} onClose={onClose}>
      {loading ? (
        <p className="text-sm text-gray-400 text-center py-8">Loading...</p>
      ) : messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <MessageSquare className="w-8 h-8 text-gray-300 mb-3" />
          <p className="text-sm font-medium text-black">No messages yet</p>
          <p className="text-sm text-gray-500 mt-1">
            Messages sent by a workflow&apos;s &quot;Send Message&quot; action will show up here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={m.channel === 'sms' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={
                  m.channel === 'sms'
                    ? 'max-w-[80%] bg-black text-white rounded-2xl rounded-br-sm px-4 py-2.5'
                    : 'max-w-[85%] bg-white border border-gray-200 rounded-lg px-4 py-3'
                }
              >
                <div
                  className={`flex items-center gap-1.5 text-[11px] mb-1 ${
                    m.channel === 'sms' ? 'text-gray-300' : 'text-gray-400'
                  }`}
                >
                  {m.channel === 'sms' ? (
                    <Smartphone className="w-3 h-3" />
                  ) : (
                    <Mail className="w-3 h-3" />
                  )}
                  {m.channel === 'sms' ? 'SMS' : 'Email'} &middot;{' '}
                  {new Date(m.sent_at).toLocaleString()}
                </div>
                <p className={`text-sm whitespace-pre-wrap ${m.channel === 'sms' ? '' : 'text-black'}`}>
                  {m.content}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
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
    <Modal title="Add New Contact" onClose={onClose}>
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
        {errorMsg && <p className="text-sm text-gray-500">{errorMsg}</p>}
        <div className="flex justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-black border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-black text-white text-sm font-medium rounded-md hover:bg-gray-800 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Page entry point
// ---------------------------------------------------------------------------
export default function Page() {
  const contacts = useContacts();
  return <ClientPage contacts={contacts} />;
}
