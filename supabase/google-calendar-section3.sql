-- supabase/google-calendar-section3.sql
-- Google Calendar read-only sync: stores each user's OAuth refresh token.
-- Run once in the Supabase SQL editor.
--
-- SECURITY MODEL: this table holds long-lived refresh tokens, so it is
-- RLS-locked with NO policies. That means the `anon` and `authenticated`
-- roles cannot read or write it AT ALL from the browser -- a user can
-- never read even their own token client-side. Every access goes through
-- server routes that use the service-role client and are always scoped to
-- the authenticated session user's id (see app/api/google/*). So:
--   * one user can never see another's connection (routes filter by
--     auth.uid()'s user id), and
--   * a refresh token never leaves the server.

create table if not exists public.google_calendar_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  google_email text,
  created_at timestamptz not null default now()
);

-- Enable RLS but define NO policies -> denies all direct anon/authenticated
-- access. Only the service-role client (which bypasses RLS) can touch it.
alter table public.google_calendar_connections enable row level security;
