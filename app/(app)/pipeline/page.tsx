// app/(app)/pipeline/page.tsx
// Server component that fetches pipeline stages and deals from Supabase
import { createSupabaseServer } from '@/lib/supabase/server';
import PipelineBoard from './PipelineBoard';
import type { Stage, Deal } from '@/lib/types';

// Same fix as app/(app)/workflows/page.tsx: without this, Next.js can
// prerender this server component's Supabase fetch at build time and
// serve that snapshot to every request instead of querying fresh. This
// forces the page to render dynamically (fetch on every request) so
// stage moves and new deals always show up.
export const dynamic = 'force-dynamic';

// ---------- Server-side data fetching ----------
// In Next.js App Router, a page component can be an async function.
// We fetch pipeline stages and deals here and pass them as props.
export default async function PipelinePage() {
  const supabase = await createSupabaseServer();

  // Fetch pipeline stages ordered by position.
  const { data: stages, error: stagesError } = await supabase
    .from('pipeline_stages')
    .select('*')
    .order('position', { ascending: true });
  if (stagesError) throw stagesError;

  // Fetch deals with nested contact info.
  const { data: deals, error: dealsError } = await supabase
    .from('deals')
    .select('*, contacts(first_name, last_name)');
  if (dealsError) throw dealsError;

  // Render the client component and pass the data.
  return <PipelineBoard stages={stages as Stage[]} deals={deals as Deal[]} />;
}
