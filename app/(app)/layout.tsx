// app/(app)/layout.tsx
// Nested layout for the internal CRM screens only.
//
// The "(app)" folder name is a Route Group: wrapping a folder name in
// parentheses excludes it from the URL, so app/(app)/contacts/page.tsx
// still serves /contacts, not /(app)/contacts. The only thing the group
// does is let this layout.tsx apply to everything inside it (contacts,
// pipeline, workflows, appointments, the home page) without also
// applying to routes outside the group -- like app/intake/page.tsx,
// which is a public form and should NOT show the internal nav.
//
// This is a nested layout, not the root layout: it doesn't render
// <html>/<body> (the root app/layout.tsx already did that further up the
// tree) -- it just renders the floating nav (see
// app/components/ui/tubelight-navbar.tsx) above the page content.
//
// This file stays a Server Component (no "use client") on purpose --
// CrmNavbar takes no props, so there's nothing here that needs to cross
// the server/client boundary. See the bottom of tubelight-navbar.tsx for
// why that boundary matters (lucide icon components can't be passed as
// props from a Server Component into a Client Component).
import CrmNavbar from '@/app/components/ui/tubelight-navbar';
import PageTransition from '@/app/components/PageTransition';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full">
      <CrmNavbar />
      {/* pt-24 clears the floating navbar, which is position:fixed and
          therefore doesn't push page content down on its own -- without
          this, every page's heading would render underneath the pill. */}
      <main className="pt-24">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
