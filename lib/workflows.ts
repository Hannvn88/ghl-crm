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
import type { Workflow, WorkflowAction, WorkflowStep } from '@/lib/types';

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
// Running a workflow as a chain of steps
// ---------------------------------------------------------------------------
// A workflow is now a *sequence* of steps (workflow_steps table), each with
// its own action and a delay_hours = how long to wait BEFORE that step runs.
// Example: trigger "tag_added" -> [ {delay 1h, send SMS}, {delay 24h, send
// SMS} ]. Nothing waits in real time (no setTimeout/worker); a delay just
// means "queue this step into scheduled_actions with run_at = now + delay
// and stop -- the cron route will pick it up when it's due, run it, and
// then resume the chain from the next step."
//
// Backward compatibility: a workflow with NO rows in workflow_steps is
// treated as a single implicit step built from its legacy actions[0] +
// delay_hours, so pre-Section-5 workflows keep working unchanged.

// Loads a workflow's steps, falling back to a synthesized single step for
// legacy (pre-chain) workflows.
async function loadSteps(db: SupabaseClient, workflow: Workflow): Promise<WorkflowStep[]> {
  const { data } = await db
    .from('workflow_steps')
    .select('*')
    .eq('workflow_id', workflow.id)
    .order('step_order', { ascending: true });

  const steps = (data ?? []) as WorkflowStep[];
  if (steps.length > 0) return steps;

  // Legacy fallback: one step from actions[0] + delay_hours.
  const action = workflow.actions[0];
  if (!action) return [];
  return [
    {
      id: '',
      workflow_id: workflow.id,
      step_order: 0,
      action,
      delay_hours: workflow.delay_hours ?? 0,
    },
  ];
}

// The core chain runner. Walks steps starting at `startIndex`:
//   - a step with delay_hours > 0 is QUEUED (scheduled_actions) and we stop
//     here, returning 'scheduled' -- the cron resumes the chain later.
//   - a step with no delay RUNS now; on success we continue to the next
//     step, on failure we stop the whole chain and return 'failed'.
// Each step that runs (or is queued) gets its own workflow_runs row, so the
// dashboard's run history shows the chain progressing step by step.
async function processChain(
  db: SupabaseClient,
  contactId: string,
  workflowId: string,
  steps: WorkflowStep[],
  startIndex: number
): Promise<'success' | 'failed' | 'scheduled'> {
  for (let i = startIndex; i < steps.length; i++) {
    const step = steps[i];

    // Log the run row up front (send_message needs its id to stamp the
    // message it inserts). Status is optimistic and patched on failure.
    const initialStatus = step.delay_hours > 0 ? 'scheduled' : 'success';
    const { data: runRow, error: runErr } = await db
      .from('workflow_runs')
      .insert({ workflow_id: workflowId, contact_id: contactId, status: initialStatus })
      .select('id')
      .single();
    if (runErr || !runRow) {
      console.error('Failed to create workflow_runs row:', runErr);
      return 'failed';
    }

    if (step.delay_hours > 0) {
      // Queue this step and stop; the cron will run it and resume the chain.
      const runAt = new Date(Date.now() + step.delay_hours * 60 * 60 * 1000).toISOString();
      const { error: scheduleError } = await db.from('scheduled_actions').insert({
        workflow_id: workflowId,
        contact_id: contactId,
        workflow_run_id: runRow.id,
        action: step.action,
        run_at: runAt,
        status: 'pending',
        step_order: step.step_order,
      });
      if (scheduleError) {
        console.error('Failed to schedule step:', scheduleError);
        await db.from('workflow_runs').update({ status: 'failed' }).eq('id', runRow.id);
        return 'failed';
      }
      return 'scheduled';
    }

    // Immediate step: run it now.
    try {
      await executeWorkflowAction(db, contactId, step.action, runRow.id);
    } catch (err) {
      console.error('Workflow step failed:', err);
      await db.from('workflow_runs').update({ status: 'failed' }).eq('id', runRow.id);
      // Stop the whole chain on a failed step.
      return 'failed';
    }
    // Success -> loop continues to the next step.
  }

  // Reached the end with everything run immediately.
  return 'success';
}

// Entry point: run a workflow (as a chain) against a contact. Returns
// 'scheduled' if the chain paused on a delayed step, 'success' if it ran to
// completion now, 'failed' if a step errored.
export async function runWorkflow(
  db: SupabaseClient,
  contactId: string,
  workflow: Workflow
): Promise<'success' | 'failed' | 'scheduled'> {
  const steps = await loadSteps(db, workflow);
  if (steps.length === 0) {
    // Nothing to do -- log a failed run so it's visible rather than silent.
    await db
      .from('workflow_runs')
      .insert({ workflow_id: workflow.id, contact_id: contactId, status: 'failed' });
    return 'failed';
  }
  return processChain(db, contactId, workflow.id, steps, 0);
}

// Resumes a chain from a given step index -- called by the cron route after
// it finishes a queued step, to run/schedule whatever comes next. Loads the
// workflow's steps fresh (the cron only has the workflow_id). A no-op if
// there are no more steps.
export async function continueWorkflowChain(
  db: SupabaseClient,
  contactId: string,
  workflowId: string,
  fromStepOrder: number
): Promise<void> {
  const { data } = await db
    .from('workflow_steps')
    .select('*')
    .eq('workflow_id', workflowId)
    .order('step_order', { ascending: true });
  const steps = (data ?? []) as WorkflowStep[];
  if (fromStepOrder >= steps.length) return; // chain finished
  await processChain(db, contactId, workflowId, steps, fromStepOrder);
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
