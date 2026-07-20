// app/pipeline/page.tsx
// Server component that fetches pipeline stages and deals from Supabase
// and renders the client-side PipelineBoard component.

import { supabase } from '@/lib/supabase';
import PipelineBoard from './PipelineBoard';

// ---------- Types ----------
// Define TypeScript types for the data we fetch.
type Stage = {
  id: number;
  name: string;
  position: number;
};

type Contact = {
  first_name: string;
  last_name: string;
};

type Deal = {
  id: number;
  contact_id: number;
  stage_id: number;
  value: number;
  created_at: string;
  contacts: Contact; // nested contact data
};

// ---------- Server-side data fetching ----------
// In Next.js App Router, a page component can be an async function.
// We fetch pipeline stages and deals here and pass them as props.
export default async function PipelinePage() {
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
