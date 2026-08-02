// app/(app)/contacts/[id]/Timeline.tsx
// Client component: renders the merged contact history (activities +
// messages) as a vertical timeline, newest first, and owns the "+ Note"
// inline form. It's a Client Component because it holds form state and
// optimistically prepends newly-added notes without a full page reload.
"use client";

import { useState } from 'react';
import { supabaseBrowser as supabase } from '@/lib/supabase/client';
import { useAuth } from '@/app/components/AuthProvider';
import type { ActivityType, TimelineItem } from '@/lib/types';
import {
  StickyNote,
  Phone,
  Mail,
  RefreshCw,
  Calendar,
  Smartphone,
  Plus,
  type LucideIcon,
} from 'lucide-react';

interface TimelineProps {
  contactId: string;
  initialItems: TimelineItem[];
}

// Picks the icon for a given timeline row. Messages are keyed off their
// channel (sms vs email); activities are keyed off activity_type. Icon
// choice is the only thing distinguishing entry kinds -- per the app's
// black/white rule there's no color coding.
function iconFor(item: TimelineItem): LucideIcon {
  if (item.kind === 'message') {
    return item.channel === 'sms' ? Smartphone : Mail;
  }
  switch (item.activity_type) {
    case 'note':
      return StickyNote;
    case 'call':
      return Phone;
    case 'email':
      return Mail;
    case 'appointment':
      return Calendar;
    case 'status_change':
    default:
      return RefreshCw;
  }
}

// Short human label shown above each entry's content.
function labelFor(item: TimelineItem): string {
  if (item.kind === 'message') {
    return item.channel === 'sms' ? 'SMS sent' : 'Email sent';
  }
  const labels: Record<ActivityType, string> = {
    note: 'Note',
    call: 'Call',
    email: 'Email',
    status_change: 'Status change',
    appointment: 'Appointment',
  };
  return item.activity_type ? labels[item.activity_type] : 'Activity';
}

export default function Timeline({ contactId, initialItems }: TimelineProps) {
  const { canEdit } = useAuth();
  // Seeded from the server-merged history; new notes are prepended here
  // so they appear instantly without re-fetching.
  const [items, setItems] = useState<TimelineItem[]>(initialItems);
  const [showForm, setShowForm] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAddNote = async () => {
    const trimmed = note.trim();
    if (trimmed === '') return;

    setSaving(true);
    setErrorMsg('');

    // Insert the note as an activity row of type 'note'. created_by is
    // left null for now -- there's no auth yet (Section 2 wires user
    // identity in here). We ask for the inserted row back so the
    // optimistic item uses the real DB id + timestamp.
    const { data, error } = await supabase
      .from('activities')
      .insert({ contact_id: contactId, activity_type: 'note', content: trimmed })
      .select()
      .single();

    if (error || !data) {
      console.error('Failed to add note:', error);
      setErrorMsg('Failed to add note.');
      setSaving(false);
      return;
    }

    // Prepend to the feed (newest first) and reset the form.
    const newItem: TimelineItem = {
      id: `activity-${data.id}`,
      kind: 'activity',
      activity_type: 'note',
      channel: null,
      content: data.content,
      created_by: data.created_by ?? null,
      timestamp: data.created_at,
    };
    setItems((prev) => [newItem, ...prev]);
    setNote('');
    setShowForm(false);
    setSaving(false);
  };

  return (
    <div className="bg-white rounded-[14px] shadow-soft">
      {/* Header row with the "+ Note" toggle */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-black/[0.06]">
        <h2 className="text-sm font-medium text-black">Activity Timeline</h2>
        {canEdit && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-black/10 rounded-full hover:bg-black/[0.03]"
          >
            <Plus className="w-3.5 h-3.5" />
            Note
          </button>
        )}
      </div>

      {/* Inline add-note form (shown only when toggled) */}
      {showForm && (
        <div className="px-5 py-4 border-b border-black/[0.06] bg-black/[0.02]">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            autoFocus
            placeholder="Add a note about this contact..."
            className="block w-full border border-black/10 rounded-[10px] p-2 text-sm"
          />
          {errorMsg && <p className="text-sm text-black/50 mt-1">{errorMsg}</p>}
          <div className="flex justify-end gap-2 mt-2">
            <button
              onClick={() => {
                setShowForm(false);
                setNote('');
                setErrorMsg('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-black border border-black/10 rounded-full hover:bg-white"
            >
              Cancel
            </button>
            <button
              onClick={handleAddNote}
              disabled={saving || note.trim() === ''}
              className="px-3 py-1.5 text-xs font-medium bg-black text-white rounded-full hover:bg-black/85 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </div>
      )}

      {/* The feed itself */}
      {items.length === 0 ? (
        <p className="px-5 py-10 text-sm text-black/40 text-center">
          No activity yet. Add a note, or run a workflow against this contact.
        </p>
      ) : (
        <ul className="divide-y divide-black/[0.06]">
          {items.map((item) => {
            const Icon = iconFor(item);
            return (
              <li key={item.id} className="flex gap-3 px-5 py-4">
                {/* Icon bubble -- greyscale, no color */}
                <div className="shrink-0 w-8 h-8 rounded-full border border-black/[0.06] flex items-center justify-center bg-white">
                  <Icon className="w-4 h-4 text-black/60" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-black">{labelFor(item)}</span>
                    <span className="text-xs text-black/40 shrink-0">
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-black/60 mt-0.5 whitespace-pre-wrap break-words">
                    {item.content}
                  </p>
                  {item.created_by && (
                    <p className="text-xs text-black/40 mt-1">by {item.created_by}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
