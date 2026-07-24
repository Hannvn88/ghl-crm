// app/api/cron/run-scheduled-actions/route.ts
// This is the other half of the delayed-workflow mechanism started in
// lib/workflows.ts's runWorkflow: when a workflow has delay_hours set,
// triggering it doesn't run the action -- it just inserts a row into
// scheduled_actions with run_at set in the future and moves on. Nothing
// in that flow "waits". There's no setTimeout, no background worker, no
// process sitting around watching the clock -- the Node process that
// handled the trigger request finishes and exits normally, exactly like
// every other request in this app.
//
// So something else has to actually notice when run_at arrives and do
// the work. That's this route: a plain HTTP endpoint that, when hit,
// looks for scheduled_actions rows whose run_at has already passed and
// runs them right now, synchronously, one request at a time. It doesn't
// know or care *when* it's called -- it could be invoked once a minute
// or once a week; every invocation just processes whatever's due at that
// moment. vercel.json is what actually makes this run on a timer, once
// daily at 8am UTC -- that's a Vercel Hobby-plan ceiling (Hobby allows at
// most one cron invocation per day per project; Pro allows much finer
// schedules, e.g. every few minutes). JSON has no comment syntax, which
// is why this note lives here instead of in vercel.json itself. In
// practice this means a workflow's delay_hours is really "sometime
// within the next ~24 hours after it's due", not a precise wall-clock
// guarantee -- see the "due" comment further down for the exact rule.
//
// Why CRON_SECRET: this route is a public URL like any other API route
// in the app -- anyone who knows the path could hit it. Vercel Cron
// Jobs automatically send `Authorization: Bearer <value of your
// CRON_SECRET env var>` when it invokes a scheduled route, so comparing
// the incoming header against process.env.CRON_SECRET (an env var only
// you and Vercel know) is how this route tells "the real Vercel Cron
// scheduler" apart from "literally anyone on the internet sending a
// GET request", without needing real user auth for a route no human
// ever visits in a browser.
import { NextResponse } from 'next/server';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { executeWorkflowAction, continueWorkflowChain } from '@/lib/workflows';
import type { ScheduledAction } from '@/lib/types';

// Same reasoning as every other data-fetching route in this app: without
// this, Next.js could cache a GET handler's response instead of actually
// re-running the query on every invocation -- which here would mean the
// cron job silently doing nothing after the first run.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Service-role client: the cron runs unattended with no user session, so
  // under RLS it would otherwise be the read-only `anon` role and couldn't
  // execute any action. The admin client bypasses RLS, which is safe here
  // because this route is already gated by the CRON_SECRET check above.
  const supabase = createSupabaseAdmin();

  // "Due" means still pending and its run_at has already passed -- not
  // "run_at is today" or anything calendar-based. A once-daily cron means
  // an action scheduled for delay_hours: 2 might sit for close to a day
  // before this route ever notices it's due; there's no way around that
  // without a more frequent trigger (see vercel.json).
  const { data: dueActions, error } = await supabase
    .from('scheduled_actions')
    .select('*')
    .eq('status', 'pending')
    .lte('run_at', new Date().toISOString());

  if (error) {
    console.error('Failed to fetch due scheduled_actions:', error);
    return NextResponse.json({ error: 'Failed to query scheduled_actions' }, { status: 500 });
  }

  let completed = 0;
  let failed = 0;

  for (const row of (dueActions ?? []) as ScheduledAction[]) {
    try {
      // Same executeWorkflowAction used by the immediate path in
      // lib/workflows.ts's runWorkflow -- add_tag/move_stage/send_message
      // behave identically whether they ran the instant the trigger fired
      // or hours later from here.
      await executeWorkflowAction(supabase, row.contact_id, row.action, row.workflow_run_id);

      await supabase.from('scheduled_actions').update({ status: 'completed' }).eq('id', row.id);
      if (row.workflow_run_id) {
        await supabase
          .from('workflow_runs')
          .update({ status: 'success' })
          .eq('id', row.workflow_run_id);
      }
      completed++;

      // Multi-step chains (Section 5): now that this queued step is done,
      // resume the workflow from the next step. continueWorkflowChain runs
      // any immediately-following steps and re-queues the next delayed one.
      // step_order is null for legacy single-action scheduled rows, which
      // have nothing to continue.
      // Loose != null so a legacy row (or one created before the
      // step_order column existed) is also skipped rather than continued.
      if (row.step_order != null) {
        await continueWorkflowChain(
          supabase,
          row.contact_id,
          row.workflow_id,
          row.step_order + 1
        );
      }
    } catch (err) {
      console.error(`Scheduled action ${row.id} failed:`, err);
      await supabase.from('scheduled_actions').update({ status: 'failed' }).eq('id', row.id);
      if (row.workflow_run_id) {
        await supabase
          .from('workflow_runs')
          .update({ status: 'failed' })
          .eq('id', row.workflow_run_id);
      }
      failed++;
    }
  }

  return NextResponse.json({
    processed: dueActions?.length ?? 0,
    completed,
    failed,
  });
}
