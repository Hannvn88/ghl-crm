// app/(app)/contacts/[id]/AssignContact.tsx
// Owner-only control for assigning a contact to a staff member. Setting
// contacts.assigned_to is what the staff RLS policies key off -- a staff
// user can only see/edit contacts whose assigned_to equals their own id.
// This component is only ever rendered for owners (the parent server page
// gates it), and the UPDATE is additionally protected by RLS, so a
// non-owner couldn't reassign even if they reached this code.
"use client";

import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

interface UserOption {
  id: string;
  name: string;
}

export default function AssignContact({
  contactId,
  users,
  currentAssignee,
}: {
  contactId: string;
  users: UserOption[];
  currentAssignee: string | null;
}) {
  const [assignee, setAssignee] = useState<string>(currentAssignee ?? '');
  const [saving, setSaving] = useState(false);

  const handleChange = async (value: string) => {
    setAssignee(value);
    setSaving(true);
    // Empty string -> unassign (null).
    const { error } = await supabaseBrowser
      .from('contacts')
      .update({ assigned_to: value === '' ? null : value })
      .eq('id', contactId);
    if (error) console.error('Failed to assign contact:', error);
    setSaving(false);
  };

  return (
    <div className="flex items-center gap-2">
      <label className="text-xs font-medium text-black/50">Assigned to</label>
      <select
        value={assignee}
        onChange={(e) => handleChange(e.target.value)}
        disabled={saving}
        className="border border-black/10 rounded-[10px] p-1.5 text-xs disabled:opacity-50"
      >
        <option value="">Unassigned</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </div>
  );
}
