-- SiteSync BIM: Supabase Database Schema, RLS Policies, Triggers, and Storage Buckets
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null,
  client text not null,
  start_date date,
  end_date date,
  status text not null default 'planning'
    check (status in ('planning', 'active', 'on_hold', 'completed')),
  progress_percent integer not null default 0
    check (progress_percent >= 0 and progress_percent <= 100),
  ifc_file_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role text not null default 'engineer'
    check (role in ('manager', 'engineer')),
  assigned_site_id uuid references public.sites (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.site_updates (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  type text not null
    check (type in ('photo', 'report', 'document')),
  title text not null,
  description text,
  file_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  severity text not null default 'medium'
    check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved')),
  ifc_element_id text,
  photo_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_assigned_site on public.profiles (assigned_site_id);
create index if not exists idx_site_updates_site_id on public.site_updates (site_id);
create index if not exists idx_issues_site_id on public.issues (site_id);

-- ============================================================================
-- 2. RLS HELPER FUNCTIONS (SECURITY DEFINER to avoid RLS recursion on profiles)
-- ============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_site_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select assigned_site_id from public.profiles where id = auth.uid();
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY POLICIES
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.site_updates enable row level security;
alter table public.issues enable row level security;

-- ---- profiles ----
drop policy if exists "Managers full access on profiles" on public.profiles;
create policy "Managers full access on profiles"
  on public.profiles
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- Engineers can only read their own profile; only managers can read all profiles
-- and update profiles.assigned_site_id / profiles.role.
drop policy if exists "Engineers can read assigned site profiles" on public.profiles;

-- ---- sites ----
drop policy if exists "Managers full access on sites" on public.sites;
create policy "Managers full access on sites"
  on public.sites
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned site" on public.sites;
create policy "Engineers can read assigned site"
  on public.sites
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and id = public.current_user_site_id()
  );

drop policy if exists "Engineers can update assigned site" on public.sites;
create policy "Engineers can update assigned site"
  on public.sites
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and id = public.current_user_site_id()
  )
  with check (
    public.current_user_role() = 'engineer'
    and id = public.current_user_site_id()
  );

-- ---- site_updates ----
drop policy if exists "Managers full access on site_updates" on public.site_updates;
create policy "Managers full access on site_updates"
  on public.site_updates
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned site_updates" on public.site_updates;
create policy "Engineers can read assigned site_updates"
  on public.site_updates
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can insert assigned site_updates" on public.site_updates;
create policy "Engineers can insert assigned site_updates"
  on public.site_updates
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and author_id = auth.uid()
  );

drop policy if exists "Engineers can update assigned site_updates" on public.site_updates;
create policy "Engineers can update assigned site_updates"
  on public.site_updates
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can delete assigned site_updates" on public.site_updates;
create policy "Engineers can delete assigned site_updates"
  on public.site_updates
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

-- ---- issues ----
drop policy if exists "Managers full access on issues" on public.issues;
create policy "Managers full access on issues"
  on public.issues
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned issues" on public.issues;
create policy "Engineers can read assigned issues"
  on public.issues
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can insert assigned issues" on public.issues;
create policy "Engineers can insert assigned issues"
  on public.issues
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can update assigned issues" on public.issues;
create policy "Engineers can update assigned issues"
  on public.issues
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can delete assigned issues" on public.issues;
create policy "Engineers can delete assigned issues"
  on public.issues
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

-- ============================================================================
-- 4. AUTO-CREATE PROFILE TRIGGER ON SIGNUP
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := coalesce(new.raw_user_meta_data ->> 'role', 'engineer');
  if v_role not in ('manager', 'engineer') then
    v_role := 'engineer';
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1),
    'User'
  );

  insert into public.profiles (id, full_name, email, role)
  values (new.id, v_full_name, coalesce(new.email, ''), v_role)
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ============================================================================
-- 5. STORAGE BUCKETS & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public)
values
  ('site-files', 'site-files', false),
  ('ifc-models', 'ifc-models', false)
on conflict (id) do nothing;

-- Managers can manage all files in both buckets
drop policy if exists "Managers full access on storage objects" on storage.objects;
create policy "Managers full access on storage objects"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'manager'
  )
  with check (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'manager'
  );

-- Engineers can read/write files under <assigned_site_id>/... in site-files and ifc-models
drop policy if exists "Engineers read assigned site storage objects" on storage.objects;
create policy "Engineers read assigned site storage objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
  );

drop policy if exists "Engineers insert assigned site storage objects" on storage.objects;
create policy "Engineers insert assigned site storage objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
  );

drop policy if exists "Engineers update assigned site storage objects" on storage.objects;
create policy "Engineers update assigned site storage objects"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
  )
  with check (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
  );

drop policy if exists "Engineers delete assigned site storage objects" on storage.objects;
create policy "Engineers delete assigned site storage objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
  );
