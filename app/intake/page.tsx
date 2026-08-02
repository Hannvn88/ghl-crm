// app/intake/page.tsx
// Public lead-capture form -- no auth, no CRM chrome. This route lives
// outside the app/(app) route group, so it only goes through the root
// layout (fonts + background) and never renders the internal Navbar.
// See app/(app)/layout.tsx and app/layout.tsx for how that split works.
"use client";

import { useState } from 'react';
import { submitIntake } from './actions';

export default function IntakePage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    // The contact creation + form_submitted workflow firing now happens in
    // a Server Action (./actions.ts) using the service-role client,
    // because under RLS an anonymous browser visitor can't insert contacts
    // directly. The action returns a simple ok/error result.
    const result = await submitIntake({
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
    });

    if (!result.ok) {
      setErrorMsg(result.error ?? 'Something went wrong. Please try again.');
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black/[0.02] px-4">
        <div className="bg-white rounded-[14px] shadow-lg p-8 w-full max-w-md text-center">
          <h1 className="text-xl font-semibold text-black mb-2">Thanks!</h1>
          <p className="text-black/60">We&apos;ll be in touch soon.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-black/[0.02] px-4">
      <div className="bg-white rounded-[14px] shadow-lg p-8 w-full max-w-md">
        <h1 className="text-xl font-semibold text-black mb-1">Get in touch</h1>
        <p className="text-sm text-black/50 mb-6">
          Fill out the form below and we&apos;ll reach out shortly.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-black/70">First Name</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-black/70">Last Name</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-black/70">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-black/70">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block w-full border border-black/10 rounded-[10px] p-2 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
            />
          </div>
          {errorMsg && <p className="text-sm text-black/50 font-medium">{errorMsg}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-black text-white text-sm font-medium rounded-full hover:bg-black/85 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit'}
          </button>
        </form>
      </div>
    </div>
  );
}
