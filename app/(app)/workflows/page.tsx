// app/(app)/workflows/page.tsx
// Server component: fetches all workflows from Supabase and hands them to
// the client component below, which renders the list and the "New
// Workflow" form. This mirrors the pattern used in app/pipeline/page.tsx
// (server component fetches data, client component handles interactivity).
import { supabase } from '@/lib/supabase';
import WorkflowsBoard from './WorkflowsBoard';
import type { Workflow } from '@/lib/types';

export default async function WorkflowsPage() {
  const { data: workflows, error } = await supabase
    .from('workflows')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;

  return <WorkflowsBoard workflows={workflows as Workflow[]} />;
}
