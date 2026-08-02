// app/components/ui/top-nav.tsx
// The app's top navigation bar, matching the reference design: a minimal
// full-width bar on the off-white canvas holding the "CRM" wordmark on the
// left, the primary nav links beside it, and the auth control on the right.
//
// This replaces the previous floating "tubelight" pill nav. It stays a
// Client Component because it derives the active link from usePathname();
// AuthStatus (also a client component) is composed in here rather than
// positioned separately by the layout.
"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Kanban,
  Workflow as WorkflowIcon,
  Calendar,
  BarChart3,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import AuthStatus from '@/app/components/AuthStatus';

interface NavItem {
  name: string;
  url: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { name: 'Dashboard', url: '/', icon: LayoutDashboard },
  { name: 'Contacts', url: '/contacts', icon: Users },
  { name: 'Pipeline', url: '/pipeline', icon: Kanban },
  { name: 'Workflows', url: '/workflows', icon: WorkflowIcon },
  { name: 'Appointments', url: '/appointments', icon: Calendar },
  { name: 'Reports', url: '/reports', icon: BarChart3 },
  { name: 'Settings', url: '/settings', icon: Settings },
];

// "/" only matches exactly (otherwise every route would count as a
// Dashboard sub-route); everything else also matches its own sub-routes,
// e.g. "/contacts/123" should still highlight "Contacts".
function isActive(pathname: string, url: string) {
  if (url === '/') return pathname === '/';
  return pathname === url || pathname.startsWith(`${url}/`);
}

export default function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 bg-[#fafafa]/80 backdrop-blur-md">
      <div className="mx-auto max-w-[1160px] px-6 sm:px-10">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            {/* Wordmark */}
            <Link
              href="/"
              className="text-[15px] font-bold tracking-[-0.01em] text-black shrink-0"
            >
              CRM
            </Link>

            {/* Primary nav. Scrolls horizontally on narrow screens rather
                than wrapping, keeping the bar a single clean row. */}
            <nav className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
              {NAV_ITEMS.map((item) => {
                const active = isActive(pathname, item.url);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.name}
                    href={item.url}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-black/[0.06] font-semibold text-black'
                        : 'font-medium text-black/50 hover:text-black hover:bg-black/[0.03]'
                    }`}
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                      strokeWidth={active ? 2.25 : 2}
                    />
                    <span className="hidden md:inline">{item.name}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Auth control on the right */}
          <div className="shrink-0">
            <AuthStatus />
          </div>
        </div>
      </div>
    </header>
  );
}
