// app/(app)/appointments/GoogleCalendarSidebar.tsx
// The "From your Google Calendar" panel shown beside the CRM appointments.
// Deliberately visually separate from the CRM-native appointment table so
// it's obvious these events come from an external, read-only source.
// Fetches lazily from /api/google/events (which does the token dance
// server-side). Renders nothing intrusive for users who haven't connected.
"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar } from 'lucide-react';
import { useAuth } from '@/app/components/AuthProvider';

interface GEvent {
  id: string;
  summary: string;
  start: string;
  isAllDay: boolean;
  htmlLink: string | null;
}

export default function GoogleCalendarSidebar() {
  const { userId, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<GEvent[]>([]);

  useEffect(() => {
    // Only logged-in users have a calendar to sync. No setState here -- the
    // component returns null in this case anyway, so loading state is moot.
    if (authLoading || !userId) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/google/events');
        const data = await res.json();
        if (!active) return;
        setConnected(!!data.connected);
        setEvents(data.events ?? []);
      } catch {
        // Leave as not-connected on error.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, authLoading]);

  // Hidden entirely for anonymous visitors -- there's nothing to show.
  if (authLoading || !userId) return null;

  return (
    <aside className="bg-white rounded-[14px] shadow-soft p-5">
      <div className="flex items-center gap-2 mb-4">
        <Calendar className="w-4 h-4 text-black/50" />
        <h2 className="text-sm font-medium text-black">From your Google Calendar</h2>
      </div>

      {loading ? (
        <p className="text-sm text-black/40">Loading...</p>
      ) : !connected ? (
        // Not connected -> gentle nudge to the settings page.
        <p className="text-sm text-black/50">
          Not connected.{' '}
          <Link href="/settings" className="underline hover:text-black">
            Connect in Settings
          </Link>{' '}
          to see your next 7 days here.
        </p>
      ) : events.length === 0 ? (
        <p className="text-sm text-black/40">No events in the next 7 days.</p>
      ) : (
        <ul className="space-y-3">
          {events.map((e) => (
            <li key={e.id} className="text-sm">
              <div className="text-black font-medium truncate">{e.summary}</div>
              <div className="text-black/50 text-xs">
                {e.isAllDay
                  ? new Date(e.start).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    }) + ' · All day'
                  : new Date(e.start).toLocaleString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
