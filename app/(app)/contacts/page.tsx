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
import {
  Users,
  Workflow as WorkflowIcon,
  MessageSquare,
  Smartphone,
  Mail,
  Search,
  Tag as TagIcon,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
// Contact now carries the ids of its tags and pipeline stages so the search
// page can filter by them entirely client-side (no extra round trips per
// keystroke). tagIds/stageIds are derived in useContacts from embedded
// join rows -- see below.
interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  created_at: string;
  tagIds: string[];
  stageIds: string[];
}

interface TagOption {
  id: string;
  name: string;
}

interface StageOption {
  id: string;
  name: string;
  position: number;
}

// Shape of the embedded join rows Supabase returns when we ask for
// contact_tags(tag_id) and deals(stage_id) nested inside the contacts
// query. Typed loosely here and normalized into tagIds/stageIds below.
interface ContactRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  created_at: string;
  contact_tags: { tag_id: string }[] | null;
  deals: { stage_id: string }[] | null;
}

// ---------------------------------------------------------------------------
// Client side data fetching using useEffect
// ---------------------------------------------------------------------------
// Returns both the contacts and a setter, because bulk tagging needs to
// reflect newly-applied tags in the list without a full refetch.
function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  useEffect(() => {
    const fetch = async () => {
      // One query pulls each contact plus its tag links and its deals'
      // stages (embedded via foreign keys). This is what lets the tag and
      // stage filter dropdowns work without N extra queries.
      const { data, error } = await supabase
        .from('contacts')
        .select(
          'id, first_name, last_name, email, phone, created_at, contact_tags(tag_id), deals(stage_id)'
        )
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Error fetching contacts:', error);
        return;
      }
      // Flatten the embedded arrays into simple id arrays for filtering.
      const mapped: Contact[] = ((data ?? []) as unknown as ContactRow[]).map((row) => ({
        id: row.id,
        first_name: row.first_name,
        last_name: row.last_name,
        email: row.email,
        phone: row.phone,
        created_at: row.created_at,
        tagIds: (row.contact_tags ?? []).map((t) => t.tag_id),
        stageIds: (row.deals ?? []).map((d) => d.stage_id),
      }));
      setContacts(mapped);
    };
    fetch();
  }, []);
  return { contacts, setContacts };
}

// The full tag list, for the tag filter dropdown and the bulk-tag picker.
function useTags() {
  const [tags, setTags] = useState<TagOption[]>([]);
  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase.from('tags').select('id, name').order('name');
      if (error) console.error('Error fetching tags:', error);
      else setTags((data as TagOption[]) ?? []);
    };
    fetch();
  }, []);
  return tags;
}

// The pipeline stage list, for the stage filter dropdown.
function useStages() {
  const [stages, setStages] = useState<StageOption[]>([]);
  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase
        .from('pipeline_stages')
        .select('id, name, position')
        .order('position');
      if (error) console.error('Error fetching stages:', error);
      else setStages((data as StageOption[]) ?? []);
    };
    fetch();
  }, []);
  return stages;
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
export const ClientPage = () => {
  'use client';
  // canEdit gates every mutating control on this page for read-only demo
  // visitors (see AuthProvider). Search + filters are reads, so they're
  // available to everyone; the checkboxes + bulk-tag bar are owner-only.
  const { canEdit } = useAuth();
  const { contacts, setContacts } = useContacts();
  const workflows = useWorkflows();
  const tags = useTags();
  const stages = useStages();

  const [showForm, setShowForm] = useState(false);
  const [runWorkflowContact, setRunWorkflowContact] = useState<Contact | null>(null);
  const [messagesContact, setMessagesContact] = useState<Contact | null>(null);

  // ---- Search + filter state (all client-side, real time) ----
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState(''); // '' = all tags
  const [stageFilter, setStageFilter] = useState(''); // '' = all stages

  // ---- Bulk selection + bulk-tag state ----
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTagId, setBulkTagId] = useState('');
  const [applying, setApplying] = useState(false);

  // Quick id -> name lookup for rendering tag badges.
  const tagNameById = new Map(tags.map((t) => [t.id, t.name]));

  // The filtered list, recomputed on every render (cheap at CRM scale).
  // A contact must match the search text AND the selected tag AND the
  // selected stage (empty filters match everything).
  const q = search.trim().toLowerCase();
  const filtered = contacts.filter((c) => {
    const matchesSearch =
      q === '' ||
      `${c.first_name} ${c.last_name}`.toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q) ||
      (c.phone ?? '').toLowerCase().includes(q);
    const matchesTag = tagFilter === '' || c.tagIds.includes(tagFilter);
    const matchesStage = stageFilter === '' || c.stageIds.includes(stageFilter);
    return matchesSearch && matchesTag && matchesStage;
  });

  // Select-all operates on the *filtered* set, so ticking it while a
  // filter is active only selects the visible rows.
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((c) => selectedIds.has(c.id));

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((c) => next.delete(c.id));
      else filtered.forEach((c) => next.add(c.id));
      return next;
    });
  };

  // Apply the chosen tag to every selected contact in ONE batch upsert.
  // upsert + ignoreDuplicates so contacts that already have the tag don't
  // trip the (contact_id, tag_id) primary key (same guard workflows use).
  const applyBulkTag = async () => {
    if (bulkTagId === '' || selectedIds.size === 0) return;
    setApplying(true);
    const rows = Array.from(selectedIds).map((contactId) => ({
      contact_id: contactId,
      tag_id: bulkTagId,
    }));
    const { error } = await supabase
      .from('contact_tags')
      .upsert(rows, { onConflict: 'contact_id,tag_id', ignoreDuplicates: true });
    if (error) {
      console.error('Bulk tag failed:', error);
      setApplying(false);
      return;
    }
    // Reflect the new tag locally so badges/filters update immediately.
    setContacts((prev) =>
      prev.map((c) =>
        selectedIds.has(c.id) && !c.tagIds.includes(bulkTagId)
          ? { ...c, tagIds: [...c.tagIds, bulkTagId] }
          : c
      )
    );
    setSelectedIds(new Set());
    setBulkTagId('');
    setApplying(false);
  };

  // Columns = optional checkbox + Name + Email + Phone + Tags + Date + Actions.
  const columnCount = canEdit ? 7 : 6;

  return (
    <div className="mx-auto max-w-[1160px] px-6 sm:px-10 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">
            Contacts
          </h1>
          <p className="text-sm text-black/50 mt-1.5">
            Everyone in your CRM, and where each one stands.
          </p>
        </div>
        {canEdit && (
          <button
            className="px-4 py-2 bg-black text-white text-[13px] font-medium rounded-full hover:bg-black/85 self-start sm:self-auto"
            onClick={() => setShowForm(true)}
          >
            New Contact
          </button>
        )}
      </div>

      {/* Filter bar: real-time text search + tag + stage dropdowns. */}
      <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-black/30" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-full bg-white border border-black/10 rounded-[10px] pl-9 pr-3 py-2 text-sm placeholder:text-black/35 focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
          />
        </div>
        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="bg-white border border-black/10 rounded-[10px] px-3 py-2 text-sm text-black/70"
        >
          <option value="">All tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="bg-white border border-black/10 rounded-[10px] px-3 py-2 text-sm text-black/70"
        >
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk action bar: only for editors, only when something's selected. */}
      {canEdit && selectedIds.size > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4 p-3 rounded-[12px] shadow-soft">
          <span className="text-sm font-medium text-black">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-2 sm:ml-auto">
            <select
              value={bulkTagId}
              onChange={(e) => setBulkTagId(e.target.value)}
              className="bg-white border border-black/10 rounded-[10px] px-3 py-1.5 text-sm text-black/70"
            >
              <option value="">Choose a tag...</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              onClick={applyBulkTag}
              disabled={applying || bulkTagId === ''}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium bg-black text-white rounded-full hover:bg-black/85 disabled:opacity-50"
            >
              <TagIcon className="w-3.5 h-3.5" />
              {applying ? 'Applying...' : 'Apply tag'}
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 text-[13px] font-medium text-black/70 border border-black/10 rounded-full hover:bg-black/[0.03]"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="rounded-[14px] shadow-soft overflow-x-auto">
        {contacts.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="min-w-full divide-y divide-black/[0.06]">
            <thead className="bg-black/[0.02]">
              <tr>
                {canEdit && (
                  <th className="px-4 py-3 w-10">
                    {/* Select-all checkbox (operates on filtered rows). */}
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleAll}
                      aria-label="Select all"
                      className="accent-black"
                    />
                  </th>
                )}
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Phone
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Tags
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Date Added
                </th>
                <th className="px-6 py-3 text-left text-[11px] font-semibold text-black/45 uppercase tracking-[0.06em]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={columnCount}
                    className="px-6 py-10 text-center text-[13px] text-black/35"
                  >
                    No contacts match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-black/[0.02]">
                    {canEdit && (
                      <td className="px-4 py-4 w-10">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(c.id)}
                          onChange={() => toggleOne(c.id)}
                          aria-label={`Select ${c.first_name} ${c.last_name}`}
                          className="accent-black"
                        />
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap text-[13px] font-semibold text-black">
                      {/* Name links to the contact's detail view / timeline. */}
                      <Link href={`/contacts/${c.id}`} className="hover:underline">
                        {c.first_name} {c.last_name}
                      </Link>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-[13px] text-black/60">{c.email}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-[13px] text-black/60">{c.phone}</td>
                    <td className="px-6 py-4 text-[13px] text-black/60">
                      <div className="flex flex-wrap gap-1">
                        {c.tagIds.map((id) => (
                          <span
                            key={id}
                            className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border border-black/10 text-black/60"
                          >
                            {tagNameById.get(id) ?? '…'}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-[13px] text-black/60">
                      {new Date(c.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {canEdit && (
                          <button
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-black/70 border border-black/10 rounded-full hover:bg-black/[0.03] disabled:opacity-40 disabled:cursor-not-allowed"
                            disabled={workflows.length === 0}
                            title={workflows.length === 0 ? 'No active workflows to run' : undefined}
                            onClick={() => setRunWorkflowContact(c)}
                          >
                            <WorkflowIcon className="w-3.5 h-3.5" />
                            Run Workflow
                          </button>
                        )}
                        <button
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-black/70 border border-black/10 rounded-full hover:bg-black/[0.03]"
                          onClick={() => setMessagesContact(c)}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Messages
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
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
      <Users className="w-8 h-8 text-black/20 mb-3" />
      <p className="text-sm font-medium text-black">No contacts yet</p>
      <p className="text-sm text-black/50 mt-1">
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
          <label className="block text-[13px] font-medium text-black/70 mb-0.5">Workflow</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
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
          <p className="text-sm text-black/50">Workflow failed. Check the console for details.</p>
        )}
        <div className="flex justify-end space-x-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-black border border-black/10 text-[13px] font-medium rounded-full hover:bg-black/[0.03]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={running || !selectedId}
            className="px-4 py-2 bg-black text-white text-[13px] font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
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
        <p className="text-sm text-black/40 text-center py-8">Loading...</p>
      ) : messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <MessageSquare className="w-8 h-8 text-black/20 mb-3" />
          <p className="text-sm font-medium text-black">No messages yet</p>
          <p className="text-sm text-black/50 mt-1">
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
                    : 'max-w-[85%] bg-white border border-black/10 rounded-[10px] px-4 py-3'
                }
              >
                <div
                  className={`flex items-center gap-1.5 text-[11px] mb-1 ${
                    m.channel === 'sms' ? 'text-black/20' : 'text-black/40'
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
          <label className="block text-[13px] font-medium text-black/70 mb-0.5">First Name</label>
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-black/70 mb-0.5">Last Name</label>
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-black/70 mb-0.5">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-[13px] font-medium text-black/70 mb-0.5">Phone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
          />
        </div>
        {errorMsg && <p className="text-sm text-black/50">{errorMsg}</p>}
        <div className="flex justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white text-black border border-black/10 text-[13px] font-medium rounded-full hover:bg-black/[0.03]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-black text-white text-[13px] font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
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
  // ClientPage now owns all its own data fetching (contacts, tags, stages,
  // workflows), so this entry point is just a thin wrapper.
  return <ClientPage />;
}
