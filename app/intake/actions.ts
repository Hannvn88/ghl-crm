// app/intake/actions.ts
// Server Action for the public intake form.
//
// Why this is a server action (and uses the admin client): once RLS is on
// the contacts table, an anonymous stranger is the read-only `anon` role
// and CANNOT insert a contact directly from the browser. But the whole
// point of the intake form is to let strangers submit leads. So the write
// is moved server-side and performed with the service-role admin client,
// which bypasses RLS. This is the single, deliberate exception where an
// unauthenticated visitor is allowed to create data -- and it's tightly
// scoped: this action only ever inserts a contact and fires
// form_submitted workflows, nothing else.
"use server";

import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { runTriggeredWorkflows } from '@/lib/workflows';

export interface IntakeInput {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

export async function submitIntake(
  input: IntakeInput
): Promise<{ ok: boolean; error?: string }> {
  // Basic guard: don't create empty rows if the form is somehow posted blank.
  if (!input.first_name.trim() || !input.last_name.trim() || !input.email.trim()) {
    return { ok: false, error: 'Please fill in your name and email.' };
  }

  const db = createSupabaseAdmin();

  // Create the contact and get the new row back -- we need its id to fire
  // any form_submitted workflows against it.
  const { data: newContact, error: insertError } = await db
    .from('contacts')
    .insert({
      first_name: input.first_name,
      last_name: input.last_name,
      email: input.email,
      phone: input.phone,
    })
    .select()
    .single();

  if (insertError || !newContact) {
    console.error('Failed to create contact from intake:', insertError);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }

  // Fire any active "form_submitted" workflows against the new contact,
  // using the same admin client so the workflow's own writes (tags,
  // messages, etc.) also bypass RLS. Wrapped so a workflow failure doesn't
  // make the visitor think their submission failed -- the contact was
  // still created.
  try {
    await runTriggeredWorkflows(db, 'form_submitted', newContact.id);
  } catch (err) {
    console.error('form_submitted workflows failed:', err);
  }

  return { ok: true };
}
