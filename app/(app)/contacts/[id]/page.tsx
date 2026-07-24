// app/(app)/contacts/[id]/page.tsx
// Contact detail view. This is a Server Component: it fetches the contact
// plus its full history (activities + messages) on the server, merges
// them into one chronological list, and hands that to the <Timeline>
// client component for rendering and interactivity (the "+ Note" form).
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createSupabaseServer } from '@/lib/supabase/server';
import type { Activity, Message, TimelineItem } from '@/lib/types';
import Timeline from './Timeline';
import AssignContact from './AssignContact';

// Same as every other data page in this app: force a fresh fetch on each
// request instead of letting Next.js serve a build-time snapshot.
export const dynamic = 'force-dynamic';

// Narrow contact shape for the header -- just what this page renders.
interface ContactDetail {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  created_at: string;
  assigned_to: string | null;
}

// Merge the two history sources into one array of normalized TimelineItem
// rows, newest first. activities and messages have different schemas
// (different timestamp columns, different type/channel fields), so each
// is mapped into the shared TimelineItem shape before being concatenated
// and sorted. This is the single source of truth for "what order did
// things happen in" on the timeline.
function buildTimeline(activities: Activity[], messages: Message[]): TimelineItem[] {
  const activityItems: TimelineItem[] = activities.map((a) => ({
    id: `activity-${a.id}`,
    kind: 'activity',
    activity_type: a.activity_type,
    channel: null,
    content: a.content,
    created_by: a.created_by,
    timestamp: a.created_at,
  }));

  const messageItems: TimelineItem[] = messages.map((m) => ({
    id: `message-${m.id}`,
    kind: 'message',
    activity_type: null,
    channel: m.channel,
    content: m.content,
    created_by: null,
    timestamp: m.sent_at,
  }));

  return [...activityItems, ...messageItems].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

// In Next.js 15+/App Router, route `params` is a Promise that must be
// awaited before its values can be read.
export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createSupabaseServer();

  // Fetch the contact, its activities, and its messages in parallel --
  // they're independent reads, so there's no reason to await them in
  // series.
  const [{ data: contact }, { data: activities }, { data: messages }, { data: authData }] =
    await Promise.all([
      supabase
        .from('contacts')
        .select('id, first_name, last_name, email, phone, created_at, assigned_to')
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('activities')
        .select('*')
        .eq('contact_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('messages')
        .select('*')
        .eq('contact_id', id)
        .order('sent_at', { ascending: false }),
      // Who's viewing? Needed to decide whether to show the owner-only
      // assign dropdown.
      supabase.auth.getUser(),
    ]);

  // No such contact -> render the framework 404 instead of a broken page.
  if (!contact) notFound();

  const c = contact as ContactDetail;

  // Owner-only: figure out if the current viewer is an owner, and if so
  // load the list of users to populate the "assign to" dropdown. Staff and
  // anonymous visitors skip this entirely (the dropdown never renders).
  let assignUsers: { id: string; name: string }[] | null = null;
  const viewerId = authData?.user?.id ?? null;
  if (viewerId) {
    const { data: me } = await supabase
      .from('users')
      .select('role')
      .eq('id', viewerId)
      .maybeSingle();
    if (me?.role === 'owner') {
      const { data: users } = await supabase
        .from('users')
        .select('id, name')
        .order('name', { ascending: true });
      assignUsers = (users as { id: string; name: string }[]) ?? [];
    }
  }
  const initialItems = buildTimeline(
    (activities ?? []) as Activity[],
    (messages ?? []) as Message[]
  );

  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <Link
        href="/contacts"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-black mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Contacts
      </Link>

      {/* Contact header card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-black tracking-tight">
              {c.first_name} {c.last_name}
            </h1>
            <div className="mt-3 flex flex-col sm:flex-row sm:gap-6 gap-1 text-sm text-gray-600">
              {c.email && <span>{c.email}</span>}
              {c.phone && <span>{c.phone}</span>}
              <span className="text-gray-400">
                Added {new Date(c.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>
          {/* Owner-only assignment control (assignUsers is null for
              staff/anonymous viewers, so nothing renders for them). */}
          {assignUsers && (
            <AssignContact
              contactId={c.id}
              users={assignUsers}
              currentAssignee={c.assigned_to}
            />
          )}
        </div>
      </div>

      {/* The timeline itself is a Client Component because it owns the
          "+ Note" form state and optimistically prepends new notes. It's
          seeded with the server-fetched, pre-merged history. */}
      <Timeline contactId={c.id} initialItems={initialItems} />
    </div>
  );
}
