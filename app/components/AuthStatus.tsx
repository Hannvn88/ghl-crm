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

  if (!canEdit) {
    return (
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-gray-300 rounded-md hover:bg-gray-50"
      >
        <LogIn className="w-3.5 h-3.5" />
        Log in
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
      <span className="text-xs text-gray-500 capitalize hidden sm:inline">{role}</span>
      <button
        onClick={handleLogout}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black border border-gray-300 rounded-md hover:bg-gray-50"
      >
        <LogOut className="w-3.5 h-3.5" />
        Log out
      </button>
    </div>
  );
}
