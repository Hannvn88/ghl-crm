-- supabase/rls-section2.sql
-- Section 2: user accounts + Row-Level Security.
-- Run this whole file once in the Supabase SQL editor.
--
-- ACCESS MODEL (three tiers):
--   * anonymous visitor (no login, Postgres role `anon`)  -> READ-ONLY everywhere
--   * owner  (logged in, users.role = 'owner')            -> full read/write
--   * staff  (logged in, users.role = 'staff')            -> read/write ONLY
--                                                            contacts assigned to
--                                                            them (+ those contacts'
--                                                            deals/appointments/activities)
--
-- The anon vs authenticated split is a Postgres ROLE distinction handled by
-- Supabase automatically: requests made with no session use the `anon` role,
-- logged-in requests use `authenticated`. So "read-only for strangers" is just
-- "only give the `anon` role SELECT policies, never write policies."

-- ===========================================================================
-- 1. users table  (mirrors auth.users, adds name + role)
-- ===========================================================================
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'staff' check (role in ('owner', 'staff'))
);

-- ===========================================================================
-- 2. assigned_to on contacts  (which staff member "owns" this contact)
-- ===========================================================================
alter table public.contacts
  add column if not exists assigned_to uuid references public.users(id) on delete set null;

-- ===========================================================================
-- 3. Helper functions
-- ===========================================================================
-- SECURITY DEFINER so they can read public.users even though that table has
-- RLS -- without it, a policy that calls these while evaluating access to
-- users itself would recurse. search_path is pinned for safety.

-- True if the current logged-in user is an owner.
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'owner')
$$;

-- The current user's role text ('owner' | 'staff' | null if anonymous).
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.users where id = auth.uid()
$$;

-- ===========================================================================
-- 4. Enable RLS on every table the app touches
-- ===========================================================================
alter table public.users            enable row level security;
alter table public.contacts         enable row level security;
alter table public.deals            enable row level security;
alter table public.appointments     enable row level security;
alter table public.activities       enable row level security;
alter table public.messages         enable row level security;
alter table public.tags             enable row level security;
alter table public.contact_tags     enable row level security;
alter table public.workflows        enable row level security;
alter table public.workflow_runs    enable row level security;
alter table public.scheduled_actions enable row level security;
alter table public.pipeline_stages  enable row level security;

-- ===========================================================================
-- 5. Policies
-- ===========================================================================
-- Convention below: SELECT policies target `anon, authenticated` (so
-- strangers can look around); write policies target ONLY `authenticated`
-- (so anonymous strangers, having no matching write policy, are denied).

-- ---- users -----------------------------------------------------------------
-- Only logged-in users can read the users list (needed for the owner's
-- "assign to" dropdown and each user resolving their own role). Anonymous
-- visitors get nothing -- there's no `anon` policy here.
create policy users_select_authenticated on public.users
  for select to authenticated using (true);
-- Only owners can create/edit/delete user records.
create policy users_write_owner on public.users
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- ---- contacts --------------------------------------------------------------
-- READ: strangers (anon) can see all contacts -- it's a portfolio demo.
create policy contacts_select_anon on public.contacts
  for select to anon using (true);
-- READ (logged in): owner sees all; staff sees only contacts assigned to them.
create policy contacts_select_auth on public.contacts
  for select to authenticated
  using (public.is_owner() or assigned_to = auth.uid());
-- CREATE: owners only (staff don't create/assign contacts).
create policy contacts_insert_owner on public.contacts
  for insert to authenticated with check (public.is_owner());
-- UPDATE: owner any contact; staff only their assigned ones.
create policy contacts_update on public.contacts
  for update to authenticated
  using (public.is_owner() or assigned_to = auth.uid())
  with check (public.is_owner() or assigned_to = auth.uid());
-- DELETE: owners only.
create policy contacts_delete_owner on public.contacts
  for delete to authenticated using (public.is_owner());

-- ---- deals -----------------------------------------------------------------
-- READ: anon sees all (demo).
create policy deals_select_anon on public.deals
  for select to anon using (true);
-- READ (logged in): owner all; staff only deals whose contact is assigned to them.
create policy deals_select_auth on public.deals
  for select to authenticated using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = deals.contact_id and c.assigned_to = auth.uid()
    )
  );
-- WRITE: owner any; staff only for their assigned contacts' deals.
create policy deals_write on public.deals
  for all to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = deals.contact_id and c.assigned_to = auth.uid()
    )
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = deals.contact_id and c.assigned_to = auth.uid()
    )
  );

-- ---- appointments ----------------------------------------------------------
-- READ: anon sees all (demo).
create policy appts_select_anon on public.appointments
  for select to anon using (true);
-- READ (logged in): owner all; staff only appointments for their assigned contacts.
create policy appts_select_auth on public.appointments
  for select to authenticated using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = appointments.contact_id and c.assigned_to = auth.uid()
    )
  );
-- WRITE: owner any; staff only for their assigned contacts.
create policy appts_write on public.appointments
  for all to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = appointments.contact_id and c.assigned_to = auth.uid()
    )
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = appointments.contact_id and c.assigned_to = auth.uid()
    )
  );

-- ---- activities ------------------------------------------------------------
-- READ: anon sees all (demo).
create policy activities_select_anon on public.activities
  for select to anon using (true);
-- READ (logged in): owner all; staff only their assigned contacts' activities.
create policy activities_select_auth on public.activities
  for select to authenticated using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = activities.contact_id and c.assigned_to = auth.uid()
    )
  );
-- WRITE: owner any; staff only for their assigned contacts.
create policy activities_write on public.activities
  for all to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = activities.contact_id and c.assigned_to = auth.uid()
    )
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.contacts c
      where c.id = activities.contact_id and c.assigned_to = auth.uid()
    )
  );

-- ---- secondary tables ------------------------------------------------------
-- messages, tags, contact_tags, workflows, workflow_runs, scheduled_actions:
-- the spec only requires row-level assignment restriction on the four core
-- tables above. For these, the rule is simply: anyone (incl. anon) can READ
-- for the demo, and any logged-in user can WRITE. Anonymous strangers have
-- no write policy, so they remain read-only. (The cron job and the public
-- intake action write to some of these via the service-role client, which
-- bypasses RLS entirely, so those flows are unaffected either way.)
do $$
declare t text;
begin
  foreach t in array array[
    'messages','tags','contact_tags','workflows','workflow_runs','scheduled_actions'
  ] loop
    execute format('create policy %I_select_all on public.%I for select to anon, authenticated using (true)', t, t);
    execute format('create policy %I_write_auth on public.%I for all to authenticated using (true) with check (true)', t, t);
  end loop;
end $$;

-- ---- pipeline_stages (reference data) --------------------------------------
-- Everyone can read the stages; only owners can change them.
create policy stages_select_all on public.pipeline_stages
  for select to anon, authenticated using (true);
create policy stages_write_owner on public.pipeline_stages
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- ===========================================================================
-- 6. Seed the owner (YOU)  -- run AFTER creating your auth account
-- ===========================================================================
-- Create your login first (Supabase dashboard: Authentication > Users > Add
-- user, with email + password; or enable email signup). Then find its id in
-- auth.users and insert the matching profile row here, e.g.:
--
--   insert into public.users (id, name, role)
--   values ('<your-auth-user-uuid>', 'Your Name', 'owner');
--
-- Until this row exists, even after logging in you'll be treated as having no
-- role (is_owner() = false), so you'd still be effectively read-only.
