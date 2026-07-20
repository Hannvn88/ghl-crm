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
