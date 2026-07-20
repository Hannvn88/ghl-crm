// app/contacts/page.tsx
// This page lists contacts from Supabase and allows adding a new contact.
// The page is split into a server component (fetches data) and a client
// component (handles form state). All styling uses Tailwind CSS.
"use client";
export const dynamic = 'force-dynamic'; // Revalidate on each request


import { supabase } from '@/lib/supabase';
import { useState, useEffect } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Contact {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Client side data fetching using useEffect
// ---------------------------------------------------------------------------
// useEffect and useState already imported above
// We already imported useState earlier; keep it.
// Fetch contacts on mount
function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  useEffect(() => {
    const fetch = async () => {
      const { data, error } = await supabase
        .from('contacts')
        .select('id, first_name, last_name, email, phone, created_at')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Error fetching contacts:', error);
      } else {
        setContacts(data ?? []);
      }
    };
    fetch();
  }, []);
  return contacts;
}

// ---------------------------------------------------------------------------
// Client components
// ---------------------------------------------------------------------------
// The "use client" directive tells Next.js this component runs in the
// browser and can use React hooks.
// eslint-disable-next-line react/display-name
export const ClientPage = ({ contacts }: { contacts: Contact[] }) => {
  'use client';
  const [showForm, setShowForm] = useState(false);
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-semibold">Contacts</h1>
        <button
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          onClick={() => setShowForm(true)}
        >
          New Contact
        </button>
      </div>
      <table className="min-w-full divide-y divide-gray-200">
        <thead>
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Name
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Email
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Phone
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Date Added
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {contacts.map((c) => (
            <tr key={c.id}>
              <td className="px-6 py-4 whitespace-nowrap">
                {c.first_name} {c.last_name}
              </td>
              <td className="px-6 py-4 whitespace-nowrap">{c.email}</td>
              <td className="px-6 py-4 whitespace-nowrap">{c.phone}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                {new Date(c.created_at).toLocaleDateString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {showForm && <AddContactForm onClose={() => setShowForm(false)} />}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Add contact modal form
// ---------------------------------------------------------------------------
function AddContactForm({ onClose }: { onClose: () => void }) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    const { error } = await supabase
      .from('contacts')
      .insert({ first_name: firstName, last_name: lastName, email, phone });
    if (error) {
      console.error('Insert error:', error);
      setErrorMsg('Failed to add contact.');
    } else {
      onClose();
      // Refresh the page to show the new contact
      window.location.reload();
    }
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <h2 className="text-xl font-semibold mb-4">Add New Contact</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">First Name</label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Last Name</label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full border border-gray-300 rounded-md p-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md p-2"
            />
          </div>
          {errorMsg && <p className="text-red-600">{errorMsg}</p>}
          <div className="flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 rounded"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page entry point
// ---------------------------------------------------------------------------
export default function Page() {
  const contacts = useContacts();
  return <ClientPage contacts={contacts} />;
}
