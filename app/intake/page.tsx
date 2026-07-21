// app/intake/page.tsx
// Public lead-capture form -- no auth, no CRM chrome. This route lives
// outside the app/(app) route group, so it only goes through the root
// layout (fonts + background) and never renders the internal Sidebar.
// See app/(app)/layout.tsx and app/layout.tsx for how that split works.
"use client";

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { runWorkflow } from '@/lib/workflows';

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

    // Create the contact first. We ask Supabase to hand the new row back
    // (.select().single()) because we need its id to run any workflow
    // against it and to log the workflow_runs row.
    const { data: newContact, error: insertError } = await supabase
      .from('contacts')
      .insert({ first_name: firstName, last_name: lastName, email, phone })
      .select()
      .single();

    if (insertError || !newContact) {
      console.error('Failed to create contact:', insertError);
      setErrorMsg('Something went wrong submitting the form. Please try again.');
      setSubmitting(false);
      return;
    }

    // --------------------------------------------------------------------
    // Automatic trigger: this is the first place in the app where a
    // workflow runs on its own instead of someone clicking "Run Workflow".
    // The trigger is simple -- it's just a lookup, not a queue or event
    // bus: find any active workflow whose trigger_type is
    // "form_submitted", and run each one's actions against the contact we
    // just created, exactly the same way the manual button does (same
    // runWorkflow function from lib/workflows.ts, so add_tag/move_stage
    // behave identically either way).
    //
    // There's no requirement that only one such workflow exist, so if
    // several are active we run all of them. If none are active, this is
    // just a no-op and the contact is still created normally.
    const { data: matchingWorkflows, error: workflowLookupError } = await supabase
      .from('workflows')
      .select('*')
      .eq('trigger_type', 'form_submitted')
      .eq('is_active', true);

    if (workflowLookupError) {
      // Log and move on -- a broken trigger lookup shouldn't stop us from
      // showing the visitor a confirmation; the contact was saved either way.
      console.error('Failed to look up form_submitted workflows:', workflowLookupError);
    } else {
      for (const workflow of matchingWorkflows ?? []) {
        // runWorkflow already logs its own success/failure to
        // workflow_runs, so we don't need to do anything with the result
        // here beyond letting it run.
        await runWorkflow(newContact.id, workflow);
      }
    }

    setSubmitting(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md text-center">
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Thanks!</h1>
          <p className="text-gray-600">We&apos;ll be in touch soon.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md">
        <h1 className="text-xl font-semibold text-gray-900 mb-1">Get in touch</h1>
        <p className="text-sm text-gray-500 mb-6">
          Fill out the form below and we&apos;ll reach out shortly.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">First Name</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Last Name</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          {errorMsg && <p className="text-sm text-red-600">{errorMsg}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit'}
          </button>
        </form>
      </div>
    </div>
  );
}
