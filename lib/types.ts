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
// Define a generic action shape. For now we support two types.
export type WorkflowAction = {
  type: 'add_tag' | 'move_stage';
  value: string;
};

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
