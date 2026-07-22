// app/(app)/layout.tsx
// Nested layout for the internal CRM screens only.
//
// The "(app)" folder name is a Route Group: wrapping a folder name in
// parentheses excludes it from the URL, so app/(app)/contacts/page.tsx
// still serves /contacts, not /(app)/contacts. The only thing the group
// does is let this layout.tsx apply to everything inside it (contacts,
// pipeline, workflows, the home page) without also applying to routes
// outside the group -- like app/intake/page.tsx, which is a public form
// and should NOT show the internal nav sidebar.
//
// This is a nested layout, not the root layout: it doesn't render
// <html>/<body> (the root app/layout.tsx already did that further up the
// tree) -- it just wraps `children` with the Sidebar + main content area.
import Sidebar from '@/app/components/Sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full flex">
      <Sidebar />
      {/* pb-16 on mobile reserves space for Sidebar's fixed bottom nav bar
          (which is position:fixed, so it doesn't push content out of the
          way on its own) -- without it, the last bit of every page would
          sit underneath the bar. md:pb-0 drops that reservation once the
          bottom nav itself is hidden and the left rail takes over. */}
      <main className="flex-1 min-w-0 pb-16 md:pb-0">{children}</main>
    </div>
  );
}
