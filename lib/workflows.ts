// lib/workflows.ts
// Shared workflow execution logic. This is the one place that knows how
// to actually carry out a workflow's actions -- both the manual "Run
// Workflow" button on the contacts page and every automatic trigger
// (form_submitted, appointment_booked, appointment_no_show) call into
// this same function, so there is only one implementation of "what does
// add_tag/move_stage/send_message actually do" to keep correct.
import { supabase } from '@/lib/supabase';
import type { Workflow } from '@/lib/types';

// Run a workflow's actions against a single contact (by id), then log the
// outcome to workflow_runs. Every run -- success or failure, manual or
// automatic -- gets logged, so there's one audit trail for all of them.
//
// Ordering note: the workflow_runs row is created *before* the action
// runs (optimistically marked 'success'), not after like the other two
// action types originally worked. That's because send_message needs a
// workflow_run_id to stamp onto the simulated message row it inserts, so
// something has to exist in workflow_runs first. If the action then
// fails, we patch that same row's status to 'failed' afterward instead of
// inserting a second log row -- callers still see exactly one
// workflow_runs row per call, same as before.
export async function runWorkflow(
  contactId: string,
  workflow: Workflow
): Promise<'success' | 'failed'> {
  const { data: runRow, error: runInsertError } = await supabase
    .from('workflow_runs')
    .insert({ workflow_id: workflow.id, contact_id: contactId, status: 'success' })
    .select('id')
    .single();

  if (runInsertError || !runRow) {
    console.error('Failed to create workflow_runs row:', runInsertError);
    return 'failed';
  }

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
        .insert({ contact_id: contactId, tag_id: tagId });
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
        .eq('contact_id', contactId)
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
    } else if (action.type === 'send_message') {
      // Simulated send: there's no real Twilio/email provider wired up,
      // so "sending" a message just means inserting a row into the
      // messages table. That's enough to demo the automation actually
      // doing something -- see the Messages history on the contacts page.
      //
      // The action's message text can contain a literal "{{first_name}}"
      // placeholder (typed by whoever built the workflow); we look the
      // contact's first name up here and substitute it in before saving,
      // so the stored message reads as a real, personalized message
      // rather than a template.
      const { data: contact, error: contactError } = await supabase
        .from('contacts')
        .select('first_name')
        .eq('id', contactId)
        .single();
      if (contactError || !contact) {
        throw new Error('Could not load contact to personalize message');
      }

      const personalizedContent = action.message.replaceAll(
        '{{first_name}}',
        contact.first_name
      );

      const { error: messageError } = await supabase.from('messages').insert({
        contact_id: contactId,
        channel: action.channel,
        content: personalizedContent,
        workflow_run_id: runRow.id,
      });
      if (messageError) throw messageError;
    }
  } catch (err) {
    console.error('Workflow run failed:', err);
    status = 'failed';
  }

  // Only touch the row if the action actually failed -- it was already
  // inserted as 'success' above, so there's nothing to do on the happy path.
  if (status === 'failed') {
    const { error: updateError } = await supabase
      .from('workflow_runs')
      .update({ status: 'failed' })
      .eq('id', runRow.id);
    if (updateError) console.error('Failed to update workflow_runs status:', updateError);
  }

  return status;
}

// ---------------------------------------------------------------------------
// Automatic triggers
// ---------------------------------------------------------------------------
// This is the shared entry point for every automatic trigger in the app --
// "automatic" meaning a workflow fires because something happened
// elsewhere in the system, as opposed to someone clicking "Run Workflow"
// on the contacts page.
//
// The pattern is always the same: some real-world event happens (a form
// gets submitted, an appointment gets booked, an appointment gets marked
// a no-show), and right at the point that event happens in the code, we
// call this function with the matching trigger_type string. It looks up
// every *active* workflow configured with that trigger_type and runs each
// one against the contact involved, using the same runWorkflow above --
// so an automatic trigger and the manual "Run Workflow" button always do
// exactly the same thing once a workflow is found.
//
// There's no event bus or queue here -- this is a direct function call
// made synchronously from the action that caused the event (see
// app/intake/page.tsx for form_submitted, and
// app/(app)/appointments/AppointmentsBoard.tsx for appointment_booked and
// appointment_no_show). Adding a new automatic trigger elsewhere in the
// app means calling this with a new trigger_type at the right spot --
// nothing else to wire up.
export async function runTriggeredWorkflows(
  triggerType: string,
  contactId: string
): Promise<void> {
  const { data: workflows, error } = await supabase
    .from('workflows')
    .select('*')
    .eq('trigger_type', triggerType)
    .eq('is_active', true);

  if (error) {
    // A broken trigger lookup shouldn't blow up whatever real action
    // (form submit, appointment booking, etc.) triggered this -- just log
    // it and move on.
    console.error(`Failed to look up "${triggerType}" workflows:`, error);
    return;
  }

  // There's no requirement that only one workflow use a given
  // trigger_type, so if several are active, run all of them.
  for (const workflow of (workflows as Workflow[]) ?? []) {
    await runWorkflow(contactId, workflow);
  }
}
