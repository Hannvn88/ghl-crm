// lib/supabase.ts
// This file creates and exports a Supabase client instance that can be used
// throughout the application. It pulls the Supabase URL and anon key from
// environment variables. In a Next.js App Router project, these env vars
// should be prefixed with NEXT_PUBLIC_ so they are exposed to the browser.

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Read the Supabase URL and anon key from environment variables. These
// variables are expected to be defined in .env.local or the deployment
// environment.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Supabase URL and anon key must be defined in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY',
  );
}

// Create a single Supabase client instance. In a Next.js App Router
// application, this client can be imported anywhere (server or client
// components). The client is configured to use the same URL and anon key
// for all requests.
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey);
