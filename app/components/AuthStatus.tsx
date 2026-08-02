// app/components/AuthStatus.tsx
// The small login/logout control shown in the corner of the app shell.
// Anonymous visitors see a "Log in" link (so you, the owner, can get in
// to edit); a logged-in user sees their role + a "Log out" button. Uses
// the shared auth context so it reflects the same state as the edit-gating.
"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, LogOut } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useAuth } from './AuthProvider';

export default function AuthStatus() {
  const { canEdit, role, loading } = useAuth();
  const router = useRouter();

  // Avoid flashing the wrong control during the initial auth resolve.
  if (loading) return null;

  // On mobile the control sits just below the nav pill (see the app layout),
  // so it's kept compact: icon-only below `md`, with the text label only
  // appearing on wider screens. bg-white keeps the chip opaque against any
  // content behind it.
  if (!canEdit) {
    return (
      <Link
        href="/login"
        aria-label="Log in"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 text-xs font-medium text-black bg-white border border-black/10 rounded-full hover:bg-black/[0.03] shadow-sm"
      >
        <LogIn className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Log in</span>
      </Link>
    );
  }

  const handleLogout = async () => {
    await supabaseBrowser.auth.signOut();
    // Refresh so server components re-render as the now-anonymous role.
    router.refresh();
  };

  return (
    <div className="flex items-center gap-2">
      {/* Role label only on desktop, where there's room. */}
      <span className="text-xs text-black/50 capitalize hidden md:inline">{role}</span>
      <button
        onClick={handleLogout}
        aria-label="Log out"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 text-xs font-medium text-black bg-white border border-black/10 rounded-full hover:bg-black/[0.03] shadow-sm"
      >
        <LogOut className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Log out</span>
      </button>
    </div>
  );
}
