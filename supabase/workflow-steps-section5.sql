-- supabase/workflow-steps-section5.sql
-- Section 5: multi-step workflow chains.
-- Run once in the Supabase SQL editor.

-- ---------------------------------------------------------------------------
-- workflow_steps: the ordered steps that make up a workflow chain.
-- delay_hours = how long to wait BEFORE this step runs (relative to the
-- previous step finishing, or to the trigger for step 0).
-- ---------------------------------------------------------------------------
create table if not exists public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.workflows(id) on delete cascade,
  step_order int not null,
  action jsonb not null,
  delay_hours int not null default 0
);
create index if not exists workflow_steps_workflow_idx
  on public.workflow_steps (workflow_id, step_order);

-- ---------------------------------------------------------------------------
-- scheduled_actions gains step_order so the cron knows which step it just
-- ran, and can resume the chain from the next one. Null for legacy
-- single-action scheduled rows created before chains existed.
-- ---------------------------------------------------------------------------
alter table public.scheduled_actions add column if not exists step_order int;

-- ---------------------------------------------------------------------------
-- RLS for workflow_steps (only needed if you ran the Section 2 RLS file).
-- Same rule as the other "secondary" tables there: anyone (incl. anonymous
-- demo visitors) can READ; only logged-in users can WRITE. If you have NOT
-- enabled RLS project-wide yet, you can skip this block.
-- ---------------------------------------------------------------------------
alter table public.workflow_steps enable row level security;

create policy workflow_steps_select_all on public.workflow_steps
  for select to anon, authenticated using (true);

create policy workflow_steps_write_auth on public.workflow_steps
  for all to authenticated using (true) with check (true);
