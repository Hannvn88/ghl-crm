// app/components/ui/tubelight-navbar.tsx
// Adapted from the "Tubelight Navbar" component by Serenity UI
// (github.com/ayushmxxn/serenity-ui, MIT license) -- installed via the
// 21st.dev registry in spirit, but the CLI (`npx @21st-dev/cli add
// ayushmxxn/tubelight-navbar`) requires a paid API_KEY_21ST that isn't
// configured anywhere in this project, so the source was pulled directly
// from the original repo and adapted by hand instead.
//
// The original is a hardcoded demo, not a reusable component: it only
// ever renders 4 fixed tabs ("Home"/"About"/"Projects"/"Resume"), tracks
// the active tab with local click-state (useState), links with plain
// hash URLs ("#"), and positions the glowing "lamp" indicator using a
// lookup table of hand-tuned calc() percentages keyed by tab name --
// numbers that only happen to work for that exact set of labels at that
// exact width. None of that generalizes to our 5 differently-sized nav
// items, so this version changes three things:
//   1. Takes a generic `items` prop (name/url/icon) instead of a fixed
//      tab list -- see TubelightNavItem below.
//   2. Active tab is derived from the current route via usePathname(),
//      not click-state, so a hard refresh on e.g. /contacts still shows
//      Contacts as active instead of resetting to the first tab.
//   3. The glowing indicator's position/width is *measured* from the
//      active link's actual DOM rect (getBoundingClientRect) relative to
//      the pill container, instead of hardcoded per-label numbers -- this
//      is what makes it line up correctly regardless of label length or
//      how many items there are, and it re-measures on window resize.
// Colors were also flattened to black/white/gray only (no colored glow),
// per this app's black-and-white design system -- see the comment above
// the pill container below for why it's a dark pill rather than a light
// one.
"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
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

export interface TubelightNavItem {
  name: string;
  url: string;
  icon: LucideIcon;
}

interface TubelightNavbarProps {
  items: TubelightNavItem[];
}

// "/" only matches exactly (otherwise every route would count as a
// Dashboard sub-route); everything else also matches its own sub-routes,
// e.g. "/contacts/123" should still highlight "Contacts".
function isItemActive(pathname: string, url: string) {
  if (url === '/') return pathname === '/';
  return pathname === url || pathname.startsWith(`${url}/`);
}

export function TubelightNavbar({ items }: TubelightNavbarProps) {
  const pathname = usePathname();
  const activeItem = items.find((item) => isItemActive(pathname, item.url)) ?? items[0];

  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [lamp, setLamp] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const activeEl = itemRefs.current[activeItem.name];
      if (!container || !activeEl) return;
      const containerRect = container.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      setLamp({ left: itemRect.left - containerRect.left, width: itemRect.width });
    };

    measure();
    // Re-measure on resize since labels hide/show around the "sm"
    // breakpoint below, which changes every tab's width.
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeItem.name]);

  return (
    <div className="fixed top-4 sm:top-6 left-1/2 -translate-x-1/2 z-50">
      {/* The pill itself is a dark (near-black) capsule rather than the
          original's light glass one -- the app's page background is now
          white, and a white glow effect only reads as "glowing" against
          a dark surface. Everything here is still strictly
          black/white/gray: the capsule, the glow, the active-tab text. */}
      {/* Tightened, more refined pill: slightly more inner padding (px-1.5),
          a hairline white border, and a soft black shadow. Inactive items
          get a barely-there hover fill (white/5) in addition to the text
          brightening, so the hover feels intentional rather than just a
          color flip. */}
      <div
        ref={containerRef}
        className="relative flex items-center gap-0.5 bg-black/90 border border-white/10 backdrop-blur-lg p-1.5 rounded-full shadow-lg shadow-black/30"
      >
        {items.map((item) => {
          const isActive = item.name === activeItem.name;
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.url}
              ref={(el) => {
                itemRefs.current[item.name] = el;
              }}
              className={`relative flex items-center gap-2 text-sm px-3.5 py-1.5 rounded-full transition-colors duration-200 ${
                isActive ? 'text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.25 : 2} />
              <span className="hidden sm:inline">{item.name}</span>
            </Link>
          );
        })}

        {/* The lamp: a thin bar at the top of the active tab plus a
            stack of blurred, low-opacity white circles beneath it to
            fake a soft glow -- same "layered blurred circles" technique
            as the original, just repositioned to sit above a bar that
            slides between measured coordinates instead of being
            reparented under whichever tab happens to be active. */}
        {lamp && (
          <motion.div
            className="absolute -top-1 h-1 rounded-full bg-white pointer-events-none"
            animate={{ left: lamp.left, width: lamp.width }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-6 bg-white/20 rounded-full blur-md" />
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-6 bg-white/20 rounded-full blur-md" />
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-4 h-4 bg-white/30 rounded-full blur-sm" />
          </motion.div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// This app's specific nav, wired to the real routes.
// ---------------------------------------------------------------------------
// TubelightNavbar above stays a generic, reusable `items`-driven component,
// but that `items` array contains lucide icon *components* (functions),
// and app/(app)/layout.tsx -- which renders the nav -- is a Server
// Component. Next.js can't serialize functions across the server/client
// boundary ("Functions cannot be passed directly to Client Components"),
// so the array can't be built in layout.tsx and passed down as a prop.
// Defining it here instead, inside this already-"use client" module, and
// exporting a zero-props wrapper means layout.tsx only ever renders
// <CrmNavbar /> with nothing crossing that boundary.
const CRM_NAV_ITEMS: TubelightNavItem[] = [
  { name: 'Dashboard', url: '/', icon: LayoutDashboard },
  { name: 'Contacts', url: '/contacts', icon: Users },
  { name: 'Pipeline', url: '/pipeline', icon: Kanban },
  { name: 'Workflows', url: '/workflows', icon: WorkflowIcon },
  { name: 'Appointments', url: '/appointments', icon: Calendar },
  { name: 'Reports', url: '/reports', icon: BarChart3 },
  { name: 'Settings', url: '/settings', icon: Settings },
];

export default function CrmNavbar() {
  return <TubelightNavbar items={CRM_NAV_ITEMS} />;
}
