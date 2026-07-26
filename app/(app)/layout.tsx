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
import { AuthProvider } from '@/app/components/AuthProvider';
import AuthStatus from '@/app/components/AuthStatus';
import Assistant from '@/app/components/Assistant';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    // AuthProvider wraps everything so any client component inside the app
    // can call useAuth() to decide whether to show edit controls. It's a
    // client component wrapping server children, which is allowed (the
    // children are passed through as a prop, still rendered on the server).
    <AuthProvider>
      <div className="min-h-full">
        <CrmNavbar />
        {/* Login/logout control.
            Mobile (< md): the centered nav pill is ~330px wide at phone
            widths (375-428px), leaving no room for a button beside it on
            the same row. So we STACK -- the auth control drops to `top-16`,
            just below the pill (which ends ~56px), on the right. Its own
            bottom sits ~94px, which the `pt-28` on <main> clears.
            Desktop (>= md): back to the classic top-4 top-right corner,
            where the wide viewport leaves plenty of room beside the pill. */}
        <div className="fixed top-16 right-4 z-50 md:top-4">
          <AuthStatus />
        </div>
        {/* Top padding clears the fixed nav (and, on mobile, the stacked
            auth control below it): pt-28 (~112px) on phones where auth sits
            at ~64-94px; pt-24 (~96px) on md+ where auth returns to the top
            corner and only the pill needs clearing. */}
        <main className="pt-28 md:pt-24">
          <PageTransition>{children}</PageTransition>
        </main>
        {/* Floating AI assistant -- renders only for logged-in users
            (it checks useAuth internally). */}
        <Assistant />
      </div>
    </AuthProvider>
  );
}
