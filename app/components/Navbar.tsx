// app/components/Navbar.tsx
// Shared top navigation, rendered once from app/(app)/layout.tsx so every
// internal CRM page gets it automatically instead of building its own nav.
// Replaces the old left Sidebar.tsx (removed) and its separate mobile
// bottom-nav bar -- this one component now adapts itself for mobile
// instead of there being two different nav components for two
// breakpoints.
//
// This has to be a Client Component ("use client") because it calls
// usePathname() (to highlight the active link) and useState (for the
// mobile menu's open/closed state) -- neither works in a Server Component.
"use client";

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { href: '/', label: 'Dashboard' },
  { href: '/contacts', label: 'Contacts' },
  { href: '/pipeline', label: 'Pipeline' },
  { href: '/workflows', label: 'Workflows' },
  { href: '/appointments', label: 'Appointments' },
];

// "/" only matches exactly (otherwise every route would count as a
// Dashboard sub-route); everything else also matches its own sub-routes,
// e.g. "/contacts/123" should still highlight "Contacts".
function useIsActive(href: string) {
  const pathname = usePathname();
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="bg-white border-b border-gray-200 relative z-50">
      <div className="px-4 sm:px-8 h-14 flex items-center justify-between">
        <Link href="/" className="text-lg font-bold text-black tracking-tight">
          CRM
        </Link>

        {/* Desktop / tablet: horizontal links inline with the title.
            Hidden below md. */}
        <nav className="hidden md:flex items-center gap-6">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.href} {...link} />
          ))}
        </nav>

        {/* Mobile: hamburger toggle. Hidden at md and above. */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          className="md:hidden p-2 -mr-2 text-black"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile dropdown menu: a normal-flow panel (not an absolute
          overlay), so it simply pushes the page content down while open
          rather than floating on top of it. Only rendered below md --
          the "hidden md:flex" nav above takes over at that point instead. */}
      {mobileOpen && (
        <nav className="md:hidden border-t border-gray-200 px-4 py-2 flex flex-col">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.href} {...link} mobile onNavigate={() => setMobileOpen(false)} />
          ))}
        </nav>
      )}
    </header>
  );
}

function NavLink({
  href,
  label,
  mobile = false,
  onNavigate,
}: {
  href: string;
  label: string;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const isActive = useIsActive(href);

  if (mobile) {
    return (
      <Link
        href={href}
        onClick={onNavigate}
        className={`px-2 py-3 text-sm border-b border-gray-100 last:border-b-0 ${
          isActive ? 'font-semibold text-black' : 'font-medium text-gray-600'
        }`}
      >
        {label}
      </Link>
    );
  }

  // Active state is bold weight + a black underline -- no color, per the
  // black/white design system.
  return (
    <Link
      href={href}
      className={`text-sm pb-[3px] border-b-2 transition-colors ${
        isActive
          ? 'font-semibold text-black border-black'
          : 'font-medium text-gray-600 border-transparent hover:text-black'
      }`}
    >
      {label}
    </Link>
  );
}
