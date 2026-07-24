// lib/workflows.ts
// Shared workflow execution logic. This is the one place that knows how
// to actually carry out a workflow's actions -- both the manual "Run
// Workflow" button on the contacts page and every automatic trigger
// (form_submitted, appointment_booked, appointment_no_show) call into
// this same function, so there is only one implementation of "what does
// add_tag/move_stage/send_message actually do" to keep correct.
//
// NOTE on workflow_runs.status: if that column has a CHECK constraint
// from before this file existed, it may only allow ('success', 'failed').
// This file also writes 'scheduled' now (see runWorkflow's delay branch
// below) -- if inserts start failing with a constraint violation, that
// constraint needs widening to include 'scheduled'.
//
// Client injection: every exported function takes a Supabase client (`db`)
// as its first argument instead of importing a single shared one. That's
// because this module runs in three different security contexts now that
// RLS is on, each needing a DIFFERENT client:
//   - from client components (Run Workflow button, appointment triggers)
//     -> the browser client, running as the logged-in owner
//   - from the cron route (delayed actions) -> the service-role admin
//     client, which bypasses RLS since there's no user session
//   - from the public intake server action -> also the admin client, so
//     an anonymous stranger's form submission can still create the
//     contact + fire workflows despite being otherwise read-only
// Passing the client in keeps this one implementation usable from all
// three without ever hardcoding (or worse, bundling) the wrong one.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Workflow, WorkflowAction } from '@/lib/types';

// Best-effort insert of an activities row so a contact's timeline
// (app/(app)/contacts/[id]) automatically reflects what workflows did to
// them. Deliberately swallows its own errors: activity logging is
// secondary bookkeeping, so a failure here must NOT mark the actual
// workflow action as failed. activity_type is 'status_change' for the
// tag/stage automations, created_by 'Workflow' so the timeline can show
// the entry wasn't hand-typed.
//
// Note on send_message: we intentionally do NOT log an activity for sent
// messages. The messages table is already merged into the timeline
// directly (see app/(app)/contacts/[id]/page.tsx buildTimeline), so
// logging an activity too would show every message twice.
async function logActivity(db: SupabaseClient, contactId: string, content: string): Promise<void> {
  try {
    const { error } = await db.from('activities').insert({
      contact_id: contactId,
      activity_type: 'status_change',
      content,
      created_by: 'Workflow',
    });
    if (error) console.error('Failed to log activity:', error);
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}

// ---------------------------------------------------------------------------
// Executing a single action
// ---------------------------------------------------------------------------
// Pulled out of runWorkflow so the exact same add_tag/move_stage/
// send_message logic can run from two different places: immediately
// (runWorkflow below, when a workflow has no delay) and later, from the
// cron route (app/api/cron/run-scheduled-actions/route.ts), when a
// workflow's delay_hours pushed the action into scheduled_actions instead
// of running it right away. Both callers already have a workflow_runs row
// id to pass in (send_message needs it to link the simulated message it
// inserts) -- this function just throws on failure; it's the caller's job
// to decide what "failure" means for whatever row they're tracking
// (workflow_runs directly for the immediate path, or scheduled_actions +
// workflow_runs for the delayed path).
export async function executeWorkflowAction(
  db: SupabaseClient,
  contactId: string,
  action: WorkflowAction,
  workflowRunId: string | null
): Promise<void> {
  if (action.type === 'add_tag') {
    // contact_tags stores a tag_id foreign key, not the tag text, so
    // first resolve the name to an id -- same lookup pattern as
    // move_stage below, matched case-insensitively against tags.name.
    const { data: existingTag, error: tagLookupError } = await db
      .from('tags')
      .select('id')
      .ilike('name', action.value)
      .maybeSingle();
    if (tagLookupError) throw tagLookupError;

    let tagId = existingTag?.id;

    if (!tagId) {
      // No tag with that name yet -- create it and use the new id.
      const { data: newTag, error: createTagError } = await db
        .from('tags')
        .insert({ name: action.value })
        .select('id')
        .single();
      if (createTagError || !newTag) {
        throw createTagError ?? new Error('Failed to create tag');
      }
      tagId = newTag.id;
    }

    // Upsert instead of insert: contact_tags has a (contact_id, tag_id)
    // primary key, so a plain insert throws a unique-violation error the
    // second time a workflow tries to add a tag the contact already has.
    // "This contact already has this tag" isn't really a failure -- the
    // desired end state (contact has the tag) is already true -- so this
    // does nothing on conflict instead of erroring, and the run still
    // counts as a success.
    const { error: contactTagError } = await db
      .from('contact_tags')
      .upsert(
        { contact_id: contactId, tag_id: tagId },
        { onConflict: 'contact_id,tag_id', ignoreDuplicates: true }
      );
    if (contactTagError) throw contactTagError;

    // Record the tag-add on the contact's timeline.
    await logActivity(db, contactId, `Tag added: ${action.value}`);
  } else if (action.type === 'move_stage') {
    // The target value is free text entered on the workflow form, so we
    // match it against pipeline_stages.name to find the stage id.
    const { data: stage, error: stageError } = await db
      .from('pipeline_stages')
      .select('id')
      .eq('name', action.value)
      .single();
    if (stageError || !stage) {
      throw new Error(`No pipeline stage named "${action.value}"`);
    }

    // A contact can have multiple deals; we move the most recently
    // created one since there's no "primary deal" concept yet.
    const { data: deal, error: dealError } = await db
      .from('deals')
      .select('id')
      .eq('contact_id', contactId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (dealError || !deal) {
      throw new Error('This contact has no deal to move');
    }

    const { error: updateError } = await db
      .from('deals')
      .update({ stage_id: stage.id })
      .eq('id', deal.id);
    if (updateError) throw updateError;

    // Record the stage-move on the contact's timeline.
    await logActivity(db, contactId, `Moved to stage: ${action.value}`);
  } else if (action.type === 'send_message') {
    // Simulated send: there's no real Twilio/email provider wired up, so
    // "sending" a message just means inserting a row into the messages
    // table. That's enough to demo the automation actually doing
    // something -- see the Messages history on the contacts page.
    //
    // The action's message text can contain a literal "{{first_name}}"
    // placeholder (typed by whoever built the workflow); we look the
    // contact's first name up here and substitute it in before saving, so
    // the stored message reads as a real, personalized message rather
    // than a template.
    const { data: contact, error: contactError } = await db
      .from('contacts')
      .select('first_name')
      .eq('id', contactId)
      .single();
    if (contactError || !contact) {
      throw new Error('Could not load contact to personalize message');
    }

    const personalizedContent = action.message.replaceAll('{{first_name}}', contact.first_name);

    const { error: messageError } = await db.from('messages').insert({
      contact_id: contactId,
      channel: action.channel,
      content: personalizedContent,
      workflow_run_id: workflowRunId,
    });
    if (messageError) throw messageError;
  }
}

// ---------------------------------------------------------------------------
// Running (or scheduling) a workflow
// ---------------------------------------------------------------------------
// Run a workflow's single action against a contact (by id), then log the
// outcome to workflow_runs. Every call -- success, failure, manual,
// automatic, or now delayed -- gets exactly one workflow_runs row, so
// there's one audit trail no matter how a workflow was triggered.
//
// Ordering note: the workflow_runs row is created *before* the action
// runs (optimistically marked 'success'), not after. That's because
// send_message needs a workflow_run_id to stamp onto the simulated
// message row it inserts, so something has to exist in workflow_runs
// first. If the action then fails, we patch that same row's status to
// 'failed' afterward instead of inserting a second log row.
//
// Delay handling: nothing in this app "waits" in real time -- there's no
// setTimeout, no background worker, no long-running process. A
// workflow.delay_hours > 0 just changes what happens right now, at
// trigger time: instead of calling executeWorkflowAction immediately, we
// insert a row into scheduled_actions with run_at set to now + the delay,
// and log the workflow_runs row as 'scheduled' instead of 'success'
// (visible on the Dashboard's "Pending Scheduled Actions" count). The
// action itself only actually runs later, when the cron route in
// app/api/cron/run-scheduled-actions/route.ts is invoked and finds this
// row's run_at has passed -- see that file for the rest of the mechanism.
export async function runWorkflow(
  db: SupabaseClient,
  contactId: string,
  workflow: Workflow
): Promise<'success' | 'failed' | 'scheduled'> {
  const delayHours = workflow.delay_hours ?? 0;

  if (delayHours > 0) {
    return scheduleWorkflowAction(db, contactId, workflow, delayHours);
  }

  const { data: runRow, error: runInsertError } = await db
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
    await executeWorkflowAction(db, contactId, action, runRow.id);
  } catch (err) {
    console.error('Workflow run failed:', err);
    status = 'failed';
  }

  // Only touch the row if the action actually failed -- it was already
  // inserted as 'success' above, so there's nothing to do on the happy path.
  if (status === 'failed') {
    const { error: updateError } = await db
      .from('workflow_runs')
      .update({ status: 'failed' })
      .eq('id', runRow.id);
    if (updateError) console.error('Failed to update workflow_runs status:', updateError);
  }

  return status;
}

// Queues a workflow's action into scheduled_actions instead of running it
// now. Logs a workflow_runs row with status 'scheduled' first (same
// "create the log row before doing the work" ordering as the immediate
// path above) so the scheduled_actions row has a workflow_run_id to point
// back to, and so the run shows up immediately as pending rather than
// only appearing once the cron job eventually processes it.
async function scheduleWorkflowAction(
  db: SupabaseClient,
  contactId: string,
  workflow: Workflow,
  delayHours: number
): Promise<'scheduled' | 'failed'> {
  const { data: runRow, error: runInsertError } = await db
    .from('workflow_runs')
    .insert({ workflow_id: workflow.id, contact_id: contactId, status: 'scheduled' })
    .select('id')
    .single();

  if (runInsertError || !runRow) {
    console.error('Failed to create workflow_runs row:', runInsertError);
    return 'failed';
  }

  const action = workflow.actions[0];
  if (!action) {
    console.error('Workflow has no actions defined');
    await db.from('workflow_runs').update({ status: 'failed' }).eq('id', runRow.id);
    return 'failed';
  }

  const runAt = new Date(Date.now() + delayHours * 60 * 60 * 1000).toISOString();

  const { error: scheduleError } = await db.from('scheduled_actions').insert({
    workflow_id: workflow.id,
    contact_id: contactId,
    workflow_run_id: runRow.id,
    action,
    run_at: runAt,
    status: 'pending',
  });

  if (scheduleError) {
    console.error('Failed to schedule action:', scheduleError);
    await db.from('workflow_runs').update({ status: 'failed' }).eq('id', runRow.id);
    return 'failed';
  }

  return 'scheduled';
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
// exactly the same thing once a workflow is found (including being
// delayed, if that workflow has a delay_hours set).
//
// There's no event bus or queue here -- this is a direct function call
// made synchronously from the action that caused the event (see
// app/intake/page.tsx for form_submitted, and
// app/(app)/appointments/AppointmentsBoard.tsx for appointment_booked and
// appointment_no_show). Adding a new automatic trigger elsewhere in the
// app means calling this with a new trigger_type at the right spot --
// nothing else to wire up.
export async function runTriggeredWorkflows(
  db: SupabaseClient,
  triggerType: string,
  contactId: string
): Promise<void> {
  const { data: workflows, error } = await db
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
    await runWorkflow(db, contactId, workflow);
  }
}
