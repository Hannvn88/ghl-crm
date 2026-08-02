// app/(app)/page.tsx
// Dashboard / home page -- served at"/" since this file sits directly in
// the app/(app) route group (see app/(app)/layout.tsx for what that group
// does). Pure Server Component: every number here comes from a Supabase
// read with no client-side interactivity, so there's no"use client" and
// no modal/form state to manage, unlike the other CRM pages.
import { createSupabaseServer } from '@/lib/supabase/server';
import {
  Users,
  CircleDollarSign,
  Calendar,
  Workflow as WorkflowIcon,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  type LucideIcon,
} from 'lucide-react';

// Same reasoning as the other server-fetch pages: without this, Next.js
// can prerender these Supabase reads at build time and serve that stale
// snapshot to every visitor instead of querying fresh on each request.
export const dynamic = 'force-dynamic';

// Minimal shapes for the two joined queries below -- narrower than the
// shared Appointment/WorkflowRun types in lib/types.ts because those
// don't carry the extra embedded workflow/contact fields this page needs.
interface TodaysAppointment {
  id: string;
  start_time: string;
  contacts: { first_name: string; last_name: string } | null;
}
interface RecentRun {
  id: string;
  status: string;
  ran_at: string;
  workflows: { name: string } | null;
  contacts: { first_name: string; last_name: string } | null;
}

export default async function DashboardPage() {
  // Per-request server client -- runs under the current session (owner or
  // read-only anon), so the dashboard's numbers respect RLS.
  const supabase = await createSupabaseServer();

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
  //"This week" is defined simply as"the last 7 days" rather than
  //"since Monday" -- it avoids timezone/day-of-week edge cases and is
  // good enough for a dashboard glance.
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  // Every stat is an independent read, so they run in parallel instead of
  // one after another.
  const [
    { count: contactsCount },
    { data: deals },
    { count: upcomingAppointmentsCount },
    { count: workflowRunsThisWeekCount },
    { count: messagesThisWeekCount },
    { count: pendingScheduledActionsCount },
    { data: todaysAppointmentsData },
    { data: recentRunsData },
  ] = await Promise.all([
    supabase.from('contacts').select('*', { count: 'exact', head: true }),
    // No SUM() aggregate here -- just fetch every deal's value and add it
    // up in JS. Fine at CRM scale, and avoids relying on PostgREST
    // aggregate syntax being enabled.
    supabase.from('deals').select('value'),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'booked')
      .gte('start_time', now.toISOString()),
    supabase
      .from('workflow_runs')
      .select('*', { count: 'exact', head: true })
      .gte('ran_at', sevenDaysAgo.toISOString()),
    supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .gte('sent_at', sevenDaysAgo.toISOString()),
    // Delayed workflow actions still waiting on the cron job in
    // app/api/cron/run-scheduled-actions/route.ts to pick them up -- see
    // that file and lib/workflows.ts for the full mechanism. This isn't
    // scoped to "this week" like the stat above it; it's just "how many
    // are queued right now", regardless of when they were scheduled.
    supabase
      .from('scheduled_actions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending'),
    supabase
      .from('appointments')
      .select('id, start_time, contacts(first_name, last_name)')
      .gte('start_time', startOfToday.toISOString())
      .lt('start_time', startOfTomorrow.toISOString())
      .order('start_time', { ascending: true }),
    supabase
      .from('workflow_runs')
      .select('id, status, ran_at, workflows(name), contacts(first_name, last_name)')
      .order('ran_at', { ascending: false })
      .limit(10),
  ]);

  const dealsCount = deals?.length ?? 0;
  const pipelineValue = (deals ?? []).reduce((sum, d) => sum + (d.value ?? 0), 0);
  const todaysAppointments = (todaysAppointmentsData ?? []) as unknown as TodaysAppointment[];
  const recentRuns = (recentRunsData ?? []) as unknown as RecentRun[];

  return (
    <div className="mx-auto max-w-[1160px] px-6 sm:px-10 py-8">
      <div className="mb-8">
        <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">
          Dashboard
        </h1>
        <p className="text-sm text-black/50 mt-1.5">
          An overview of contacts, pipeline, and automation activity.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <StatCard icon={Users} label="Total Contacts" value={contactsCount ?? 0} />
        <StatCard
          icon={CircleDollarSign}
          label="Active Deals"
          value={dealsCount}
          sub={`$${pipelineValue.toLocaleString()} total`}
        />
        <StatCard
          icon={Calendar}
          label="Upcoming"
          value={upcomingAppointmentsCount ?? 0}
        />
        <StatCard
          icon={WorkflowIcon}
          label="Workflows"
          value={workflowRunsThisWeekCount ?? 0}
          sub="this week"
        />
        <StatCard
          icon={MessageSquare}
          label="Messages"
          value={messagesThisWeekCount ?? 0}
          sub="this week"
        />
        <StatCard
          icon={Clock}
          label="Pending"
          value={pendingScheduledActionsCount ?? 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[14px] shadow-soft p-[18px]">
          <h2 className="text-sm font-semibold text-black mb-3">Today&apos;s Appointments</h2>
          {todaysAppointments.length === 0 ? (
            <EmptyState message="Nothing on the calendar for today." />
          ) : (
            <ul className="divide-y divide-black/[0.06]">
              {todaysAppointments.map((a) => (
                <li key={a.id} className="py-2.5 flex items-center justify-between">
                  <span className="text-[13px] text-black font-semibold">
                    {a.contacts?.first_name} {a.contacts?.last_name}
                  </span>
                  <span className="text-xs text-black/40">
                    {new Date(a.start_time).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[14px] shadow-soft p-[18px]">
          <h2 className="text-sm font-semibold text-black mb-3">Recent Workflow Runs</h2>
          {recentRuns.length === 0 ? (
            <EmptyState message="No workflows have run yet." />
          ) : (
            <ul className="divide-y divide-black/[0.06]">
              {recentRuns.map((r) => (
                <li key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] text-black font-semibold truncate">
                      {r.workflows?.name ?? 'Unknown workflow'}
                    </div>
                    <div className="text-xs text-black/40 truncate mt-0.5">
                      {r.contacts?.first_name} {r.contacts?.last_name} &middot;{' '}
                      {new Date(r.ran_at).toLocaleString()}
                    </div>
                  </div>
                  <RunStatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  sub?: string;
}) {
  return (
    <div className="rounded-[14px] shadow-soft p-[18px]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-black/45">
          {label}
        </span>
        <Icon className="w-[15px] h-[15px] text-black/25 shrink-0" strokeWidth={2} />
      </div>
      <div className="text-[32px] font-bold text-black tracking-[-0.02em] leading-none">{value}</div>
      {sub && <div className="text-xs text-black/40 mt-1.5">{sub}</div>}
    </div>
  );
}

// Success/Scheduled/Failed differentiated by fill vs. outline + icon
// shape, not color -- same visual language as the badges on
// Workflows/Appointments. 'scheduled' needs its own branch here (instead
// of falling into the old success/failed binary) now that delayed
// workflows log that status while their action is still waiting on the
// cron job in app/api/cron/run-scheduled-actions/route.ts -- without
// this, a merely-scheduled run would incorrectly render as "Failed".
function RunStatusBadge({ status }: { status: string }) {
  if (status === 'success') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 bg-black text-white">
        <CheckCircle2 className="w-3 h-3" />
        Success
      </span>
    );
  }
  if (status === 'scheduled') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 bg-white text-black/50 border border-black/10">
        <Clock className="w-3 h-3" />
        Scheduled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 bg-white text-black/50 border border-black/10">
      <XCircle className="w-3 h-3" />
      Failed
    </span>
  );
}

function EmptyState({ message }: { message: string }) {
  return <p className="py-8 text-[13px] text-black/35 text-center">{message}</p>;
}
