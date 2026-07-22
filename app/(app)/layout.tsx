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
// tree) -- it just stacks the Navbar on top of the page content.
import Navbar from '@/app/components/Navbar';
import PageTransition from '@/app/components/PageTransition';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    // flex-col, not flex-row like the old Sidebar layout -- Navbar is now
    // a horizontal bar stacked above the content instead of a rail beside
    // it, so there's no left-hand column to make room for anymore.
    <div className="min-h-full flex flex-col">
      <Navbar />
      <main className="flex-1 min-w-0">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
