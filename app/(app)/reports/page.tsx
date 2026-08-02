// app/(app)/reports/page.tsx
// Reporting dashboard. Server Component: it fetches the raw rows it needs
// and aggregates them into chart-ready datasets here on the server, then
// hands those to the ReportsCharts client component (Recharts must run in
// the browser, so the actual chart rendering is "use client").
//
// Aggregation is done in plain JS rather than SQL GROUP BY / date_trunc --
// same approach the dashboard already uses for summing pipeline value. At
// CRM scale it's plenty fast, and it avoids depending on Postgres
// aggregate/RPC features being set up.
import { createSupabaseServer } from '@/lib/supabase/server';
import ReportsCharts from './ReportsCharts';

export const dynamic = 'force-dynamic';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const WEEKS = 8;

// Build 8 weekly buckets (oldest first). Each bucket owns a 7-day window;
// bucket 7 is the most recent week, bucket 0 is ~8 weeks ago.
function buildWeekBuckets(now: number) {
  return Array.from({ length: WEEKS }, (_, i) => {
    const startMs = now - (WEEKS - i) * WEEK_MS;
    return {
      label: new Date(startMs).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
    };
  });
}

// Which bucket (0..7) does a timestamp fall in? -1 if outside the 8-week window.
function bucketIndex(now: number, iso: string): number {
  const weeksAgo = Math.floor((now - new Date(iso).getTime()) / WEEK_MS);
  if (weeksAgo < 0 || weeksAgo > WEEKS - 1) return -1;
  return WEEKS - 1 - weeksAgo;
}

export default async function ReportsPage() {
  const supabase = await createSupabaseServer();
  // new Date().getTime() rather than Date.now() -- the lint's purity rule
  // flags Date.now() in render, and this matches the dashboard's idiom.
  const now = new Date().getTime();

  // Pull the raw rows the four charts need, in parallel.
  const [{ data: contacts }, { data: deals }, { data: stages }, { data: messages }] =
    await Promise.all([
      supabase.from('contacts').select('id, created_at'),
      supabase.from('deals').select('contact_id, stage_id'),
      supabase.from('pipeline_stages').select('id, name, position').order('position'),
      supabase.from('messages').select('channel, sent_at'),
    ]);

  const contactRows = (contacts ?? []) as { id: string; created_at: string }[];
  const dealRows = (deals ?? []) as { contact_id: string; stage_id: string }[];
  const stageRows = (stages ?? []) as { id: string; name: string; position: number }[];
  const messageRows = (messages ?? []) as { channel: 'sms' | 'email'; sent_at: string }[];

  // ---- 1. Leads added per week (last 8 weeks) ----
  const leadBuckets = buildWeekBuckets(now);
  const leadCounts = new Array(WEEKS).fill(0);
  for (const c of contactRows) {
    const idx = bucketIndex(now, c.created_at);
    if (idx >= 0) leadCounts[idx]++;
  }
  const leadsPerWeek = leadBuckets.map((b, i) => ({ week: b.label, leads: leadCounts[i] }));

  // ---- 2. Deals by pipeline stage ----
  const dealsByStage = stageRows.map((s) => ({
    stage: s.name,
    deals: dealRows.filter((d) => d.stage_id === s.id).length,
  }));

  // ---- 3. Messages sent per week by channel (stacked) ----
  const msgBuckets = buildWeekBuckets(now);
  const smsCounts = new Array(WEEKS).fill(0);
  const emailCounts = new Array(WEEKS).fill(0);
  for (const m of messageRows) {
    const idx = bucketIndex(now, m.sent_at);
    if (idx < 0) continue;
    if (m.channel === 'sms') smsCounts[idx]++;
    else emailCounts[idx]++;
  }
  const messagesPerWeek = msgBuckets.map((b, i) => ({
    week: b.label,
    sms: smsCounts[i],
    email: emailCounts[i],
  }));

  // ---- 4. Conversion rate (% of contacts that reached the final stage) ----
  // Final stage = highest position. A contact "converted" if any of their
  // deals sits in that stage.
  const finalStage = stageRows.length ? stageRows[stageRows.length - 1] : null;
  const convertedContactIds = new Set(
    finalStage
      ? dealRows.filter((d) => d.stage_id === finalStage.id).map((d) => d.contact_id)
      : []
  );
  const totalContacts = contactRows.length;
  const conversionRate =
    totalContacts > 0 ? Math.round((convertedContactIds.size / totalContacts) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1160px] px-6 sm:px-10 py-8">
      <div className="mb-8">
        <h1 className="text-[26px] font-bold text-black tracking-[-0.01em] leading-tight">Reports</h1>
        <p className="text-sm text-black/50 mt-1">
          Lead flow, pipeline distribution, messaging, and conversion at a glance.
        </p>
      </div>

      <ReportsCharts
        leadsPerWeek={leadsPerWeek}
        dealsByStage={dealsByStage}
        messagesPerWeek={messagesPerWeek}
        conversionRate={conversionRate}
        convertedCount={convertedContactIds.size}
        totalContacts={totalContacts}
        finalStageName={finalStage?.name ?? null}
      />
    </div>
  );
}
