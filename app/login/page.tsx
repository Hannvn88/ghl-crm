// app/login/page.tsx
// Owner login. This lives OUTSIDE the app/(app) route group, so it has no
// nav shell -- just a centered card, like the intake page. Anonymous
// visitors browse the CRM read-only; you come here to sign in and unlock
// editing. Email/password only (no social login), per spec.
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    // signInWithPassword stores the session in the cookie the @supabase/ssr
    // browser client manages -- which is the same cookie the server reads,
    // so after this the whole app (client and server) sees us as logged in.
    const { error } = await supabaseBrowser.auth.signInWithPassword({ email, password });

    if (error) {
      setErrorMsg('Invalid email or password.');
      setSubmitting(false);
      return;
    }

    // Send to the dashboard. refresh() re-renders server components so they
    // re-query as the now-authenticated owner instead of the anon role.
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#fafafa] px-4">
      <div className="text-[15px] font-bold tracking-[-0.01em] text-black mb-5">CRM</div>
      <div className="rounded-[14px] shadow-soft p-8 w-full max-w-sm">
        <h1 className="text-[22px] font-bold text-black tracking-[-0.01em] mb-1">Log in</h1>
        <p className="text-sm text-black/50 mb-6">Sign in to manage the CRM.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-black/70 mb-0.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-black/70 mb-0.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 block w-full bg-white border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/80 focus:border-transparent"
            />
          </div>
          {errorMsg && <p className="text-sm text-black/50 font-medium">{errorMsg}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2.5 bg-black text-white text-[13px] font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>
        <Link href="/" className="block text-center text-xs text-black/40 hover:text-black mt-4">
          Continue browsing as a guest (read-only)
        </Link>
      </div>
    </div>
  );
}
