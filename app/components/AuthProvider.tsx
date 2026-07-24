// app/components/AuthProvider.tsx
// Client-side auth context. Every client component that renders an edit
// control (New Contact, Run Workflow, move deal, + Note, ...) needs to
// know whether the current visitor is allowed to write, so it can hide
// those controls from read-only demo visitors. Rather than each component
// figuring that out on its own, this provider works it out once and hands
// down a simple `canEdit` boolean via useAuth().
//
// IMPORTANT: canEdit is a UI convenience only -- it decides what buttons
// to SHOW. The real enforcement is RLS in the database: even if a
// read-only visitor somehow triggered a write, the row-level policies
// reject it. This just keeps the demo tidy so strangers don't click dead
// buttons.
"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

interface AuthState {
  userId: string | null;
  role: 'owner' | 'staff' | null;
  // True when someone is logged in with a real role (owner/staff). False
  // for anonymous demo visitors (no session).
  canEdit: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthState>({
  userId: null,
  role: null,
  canEdit: false,
  loading: true,
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    userId: null,
    role: null,
    canEdit: false,
    loading: true,
  });

  useEffect(() => {
    let active = true;

    // Resolve the current user and (if logged in) their role from the
    // users table. Anonymous visitors have no user -> canEdit stays false.
    async function load() {
      const {
        data: { user },
      } = await supabaseBrowser.auth.getUser();

      if (!user) {
        if (active) setState({ userId: null, role: null, canEdit: false, loading: false });
        return;
      }

      const { data: profile } = await supabaseBrowser
        .from('users')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const role = (profile?.role as 'owner' | 'staff' | undefined) ?? null;
      if (active) {
        setState({
          userId: user.id,
          role,
          canEdit: role === 'owner' || role === 'staff',
          loading: false,
        });
      }
    }

    load();

    // Re-resolve whenever auth state changes (login / logout), so the UI
    // flips between read-only and editable without a manual refresh.
    const { data: sub } = supabaseBrowser.auth.onAuthStateChange(() => load());
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
