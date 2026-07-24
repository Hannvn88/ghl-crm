// app/(app)/workflows/page.tsx
// Server component: fetches all workflows from Supabase and hands them to
// the client component below, which renders the list and the "New
// Workflow" form. This mirrors the pattern used in app/pipeline/page.tsx
// (server component fetches data, client component handles interactivity).
import { createSupabaseServer } from '@/lib/supabase/server';
import WorkflowsBoard from './WorkflowsBoard';
import type { Workflow } from '@/lib/types';

// Without this, Next.js can prerender this server component's Supabase
// fetch at build time and serve that snapshot to every request instead of
// querying Supabase fresh -- this forces the page to render dynamically
// (fetch on every request) so newly created workflows always show up.
export const dynamic = 'force-dynamic';

export default async function WorkflowsPage() {
  const supabase = await createSupabaseServer();

  // Embed each workflow's chain steps (Section 5) so the board can show the
  // full sequence, not just a single action.
  const { data: workflows, error } = await supabase
    .from('workflows')
    .select('*, workflow_steps(id, workflow_id, step_order, action, delay_hours)')
    .order('created_at', { ascending: false });
  if (error) throw error;

  return <WorkflowsBoard workflows={workflows as Workflow[]} />;
}
