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

export type Workflow = {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: unknown; // JSONB
  actions: WorkflowAction[];
  is_active: boolean;
  created_at: string;
};

// Workflow run log
export type WorkflowRun = {
  id: string;
  workflow_id: string;
  contact_id: string;
  status: string;
  ran_at: string;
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
