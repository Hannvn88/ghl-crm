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
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
