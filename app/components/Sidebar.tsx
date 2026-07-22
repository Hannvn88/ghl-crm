// app/components/Sidebar.tsx
// Shared navigation, rendered once from app/(app)/layout.tsx so every
// internal CRM page gets it automatically instead of building its own nav.
//
// This renders two different pieces of markup for the same nav list, and
// CSS decides which one is visible -- there's no JS media query or resize
// listener:
//   - <aside> is a normal left-hand rail, shown at the "md" breakpoint
//     (768px) and up via "hidden md:flex".
//   - <nav> is a fixed bottom bar, shown *below* that breakpoint via
//     "flex md:hidden".
// Both read from the same NAV_LINKS array, so adding a page to the nav
// only means editing one list.
//
// This has to be a Client Component ("use client") because it calls
// usePathname() to figure out which link is "active" -- that hook reads
// browser navigation state, which isn't available in Server Components.
"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Kanban,
  Workflow as WorkflowIcon,
  Calendar,
  type LucideIcon,
} from 'lucide-react';

const NAV_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/contacts', label: 'Contacts', icon: Users },
  { href: '/pipeline', label: 'Pipeline', icon: Kanban },
  { href: '/workflows', label: 'Workflows', icon: WorkflowIcon },
  { href: '/appointments', label: 'Appointments', icon: Calendar },
];

// Shared "is this link active" check. "/" only matches exactly (otherwise
// every route would count as a Dashboard sub-route); everything else also
// matches its own sub-routes, e.g. "/contacts/123" should still highlight
// "Contacts".
function useIsActive(href: string) {
  const pathname = usePathname();
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar() {
  return (
    <>
      {/* Desktop / tablet: left-hand rail. Hidden below md. */}
      <aside className="hidden md:flex w-56 shrink-0 border-r border-gray-200 bg-white flex-col">
        <div className="px-6 py-5 text-xl font-bold text-black border-b border-gray-200 tracking-tight">
          CRM
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_LINKS.map((link) => (
            <SidebarLink key={link.href} {...link} />
          ))}
        </nav>
      </aside>

      {/* Mobile: fixed bottom nav bar. Hidden at md and above. Icon +
          small label, no color -- active state is bold text + a top
          border instead of a color fill, so it still reads correctly in
          the black/white design system. */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 flex">
        {NAV_LINKS.map((link) => (
          <BottomNavLink key={link.href} {...link} />
        ))}
      </nav>
    </>
  );
}

function SidebarLink({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  const isActive = useIsActive(href);
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors border-l-2 ${
        isActive
          ? 'border-black font-semibold text-black bg-gray-100'
          : 'border-transparent font-medium text-gray-600 hover:bg-gray-50 hover:text-black'
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.5 : 2} />
      {label}
    </Link>
  );
}

function BottomNavLink({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  const isActive = useIsActive(href);
  return (
    <Link
      href={href}
      className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 border-t-2 ${
        isActive ? 'border-black text-black' : 'border-transparent text-gray-500'
      }`}
    >
      <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
      <span className={`text-[10px] ${isActive ? 'font-semibold' : 'font-medium'}`}>{label}</span>
    </Link>
  );
}
