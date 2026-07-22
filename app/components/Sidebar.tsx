// app/components/Sidebar.tsx
// Shared navigation sidebar, rendered once from app/layout.tsx so every
// page gets it automatically instead of each page building its own nav.
//
// This has to be a Client Component ("use client") because it calls
// usePathname() to figure out which link is "active" -- that hook reads
// browser navigation state, which isn't available in Server Components.
"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_LINKS = [
  { href: '/contacts', label: 'Contacts' },
  { href: '/pipeline', label: 'Pipeline' },
  { href: '/workflows', label: 'Workflows' },
  { href: '/appointments', label: 'Appointments' },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 shrink-0 border-r border-gray-200 bg-white flex flex-col">
      <div className="px-6 py-5 text-xl font-bold text-gray-900 border-b border-gray-200">
        CRM
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_LINKS.map((link) => {
          // Highlight the link for the section we're currently in, including
          // sub-routes (e.g. "/contacts/123" should still highlight "Contacts").
          const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`block px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700 border-l-2 border-blue-600 pl-[10px]'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 border-l-2 border-transparent pl-[10px]'
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
