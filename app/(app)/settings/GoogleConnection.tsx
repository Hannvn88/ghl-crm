// app/(app)/settings/GoogleConnection.tsx
// Client controls for the Google Calendar connection card. "Connect" is a
// plain link to the server route that starts OAuth; "Disconnect" POSTs to
// the disconnect route and refreshes so the server-rendered status updates.
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function GoogleConnection({
  connected,
  email,
}: {
  connected: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const [working, setWorking] = useState(false);

  const disconnect = async () => {
    setWorking(true);
    await fetch('/api/google/disconnect', { method: 'POST' });
    // Re-render the server component so it reflects the disconnected state.
    router.refresh();
    setWorking(false);
  };

  if (connected) {
    return (
      <div className="flex items-center justify-between gap-4">
        <div className="text-sm text-black/60">
          Connected{email ? ` as ${email}` : ''}.
        </div>
        <button
          onClick={disconnect}
          disabled={working}
          className="px-4 py-2 bg-white text-black border border-black/10 text-sm font-medium rounded-full hover:bg-black/[0.03] disabled:opacity-50"
        >
          {working ? 'Disconnecting...' : 'Disconnect'}
        </button>
      </div>
    );
  }

  return (
    <a
      href="/api/google/connect"
      className="inline-block px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85"
    >
      Connect Google Calendar
    </a>
  );
}
