// lib/types.ts
// Centralized type definitions for the CRM data models.
// All ID fields are strings to match Supabase UUID columns.

export type Stage = {
  id: string;
  name: string;
  position: number;
};

export type Contact = {
  first_name: string;
  last_name: string;
};

export type Deal = {
  id: string;
  contact_id: string;
  stage_id: string;
  value: number;
  created_at: string;
  contacts: Contact;
};

// Workflow definition
// A discriminated union on `type` -- add_tag/move_stage share the same
// "value" shape, but send_message needs a channel + message body instead,
// so it gets its own variant rather than forcing everything through one
// generic { value: string } shape. Narrowing on `action.type` in
// lib/workflows.ts and the workflow form gives full type safety on which
// fields are actually available for each action.
export type AddTagAction = { type: 'add_tag'; value: string };
export type MoveStageAction = { type: 'move_stage'; value: string };
export type SendMessageAction = {
  type: 'send_message';
  channel: 'sms' | 'email';
  message: string;
};
export type WorkflowAction = AddTagAction | MoveStageAction | SendMessageAction;

// One step in a multi-step workflow chain (Section 5). A workflow is now a
// sequence of these: each step has an action and a delay_hours that is the
// wait BEFORE that step runs (relative to the previous step completing, or
// to the trigger for the first step). Stored in the workflow_steps table.
// delay_hours 0 = run this step immediately after the previous one.
export type WorkflowStep = {
  id: string;
  workflow_id: string;
  step_order: number;
  action: WorkflowAction;
  delay_hours: number;
};

export type Workflow = {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: unknown; // JSONB
  actions: WorkflowAction[];
  is_active: boolean;
  // Legacy single-action delay. Kept for backward compatibility: a
  // workflow with no rows in workflow_steps still runs actions[0] with
  // this delay (see runWorkflow). Workflows built with the multi-step form
  // leave this null and use workflow_steps instead.
  delay_hours: number | null;
  // Populated only when a query embeds the steps (e.g. the workflows list
  // page). Undefined elsewhere.
  workflow_steps?: WorkflowStep[];
  created_at: string;
};

// Workflow run log. status is a plain string rather than a union because
// it's never been constrained at the DB or type level (see the SQL note
// in lib/workflows.ts about workflow_runs' status check constraint, if
// one exists) -- but in practice it's always one of 'success', 'failed',
// or (since delayed workflows) 'scheduled': logged the moment a workflow
// runs or is queued, then patched to 'success'/'failed' once a delayed
// action actually executes via the cron route.
export type WorkflowRun = {
  id: string;
  workflow_id: string;
  contact_id: string;
  status: string;
  ran_at: string;
};

// A workflow action that's been queued to run later instead of
// immediately (workflow.delay_hours > 0). `action` is the same
// WorkflowAction JSON shape stored on workflows.actions -- it's copied
// here at schedule time so the cron job doesn't need to re-fetch or
// re-resolve the workflow to know what to do. workflow_run_id links back
// to the workflow_runs row logged when this was scheduled, so the cron
// job can update that same row's status once the action actually runs
// instead of creating a second one.
export type ScheduledAction = {
  id: string;
  workflow_id: string;
  contact_id: string;
  workflow_run_id: string | null;
  action: WorkflowAction;
  run_at: string;
  status: 'pending' | 'completed' | 'failed';
  // Which step of the workflow chain this queued action is (Section 5).
  // After the cron runs this action, it continues the chain from
  // step_order + 1. Null for legacy single-action scheduled rows created
  // before multi-step chains existed -- those don't continue.
  step_order: number | null;
  created_at: string;
};

// Appointment booked against a contact. status defaults to 'booked' in
// the database and moves to 'completed' or 'no_show' from the
// appointments page. contacts is the joined contact name (same narrow
// projection pattern as Deal.contacts above).
export type Appointment = {
  id: string;
  contact_id: string;
  start_time: string;
  end_time: string;
  status: 'booked' | 'completed' | 'no_show';
  created_at: string;
  contacts: Contact;
};

// A simulated message sent by a send_message workflow action. There's no
// real SMS/email provider wired up -- running a send_message action just
// inserts a row here instead of calling Twilio/an email API, so the
// contact's message history can still be demoed convincingly.
// workflow_run_id links back to the workflow_runs row that sent it (see
// lib/workflows.ts for why that row is created before the action runs).
export type Message = {
  id: string;
  contact_id: string;
  channel: 'sms' | 'email';
  content: string;
  workflow_run_id: string | null;
  sent_at: string;
};

// The set of activity kinds the timeline understands. Stored as a plain
// text column with a CHECK constraint rather than a real Postgres enum --
// that's the pattern the rest of this schema already uses (appointments.
// status, workflow_runs.status), and it's easier to extend later (adding
// a value is a CHECK change, not an ALTER TYPE). Functionally it's the
// enum the spec asked for.
export type ActivityType = 'note' | 'call' | 'email' | 'status_change' | 'appointment';

// A row in the activities table -- the manual/automatic history entries
// for a contact (notes a user typed, plus auto-logged "tag added" /
// "stage moved" entries written by workflow actions in lib/workflows.ts).
// created_by is free text (e.g. 'Workflow', or later a user's name) and
// nullable for entries with no clear author yet.
export type Activity = {
  id: string;
  contact_id: string;
  activity_type: ActivityType;
  content: string;
  created_by: string | null;
  created_at: string;
};

// A normalized, source-agnostic entry for the contact timeline. The
// timeline merges two different tables (activities and messages) that
// don't share a schema, so both are mapped into this one shape before
// being sorted into a single chronological feed. `kind` records which
// table it came from so the UI can render the right icon/style;
// `channel` is only set for messages, `activity_type` only for
// activities.
export type TimelineItem = {
  id: string;
  kind: 'activity' | 'message';
  activity_type: ActivityType | null;
  channel: 'sms' | 'email' | null;
  content: string;
  created_by: string | null;
  // Unified timestamp: activities.created_at or messages.sent_at.
  timestamp: string;
};
