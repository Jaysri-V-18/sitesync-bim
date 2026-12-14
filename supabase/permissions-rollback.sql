-- SiteSync BIM: Rollback for Single-Manager Model & Per-Engineer Permissions
-- Run this script in the Supabase SQL Editor only if you want to undo
-- supabase/permissions-migration.sql and restore the previous RLS & trigger behavior.

begin;

-- ============================================================================
-- 1. DROP PERMISSION GUARD TRIGGERS
-- ============================================================================

drop trigger if exists trg_guard_profile_updates on public.profiles;
drop function if exists public.guard_profile_updates();

drop trigger if exists trg_guard_sites_engineer_update on public.sites;
drop function if exists public.guard_sites_engineer_update();

-- ============================================================================
-- 2. RESTORE PREVIOUS RLS POLICIES
-- ============================================================================

-- ---- sites ----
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

-- ---- daily_tasks ----
drop policy if exists "Engineers can insert own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can insert own assigned daily_tasks"
  on public.daily_tasks
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can update own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can update own assigned daily_tasks"
  on public.daily_tasks
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can delete own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can delete own assigned daily_tasks"
  on public.daily_tasks
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

-- ---- cost_entries ----
drop policy if exists "Engineers can insert own assigned cost_entries" on public.cost_entries;
create policy "Engineers can insert own assigned cost_entries"
  on public.cost_entries
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can update own assigned cost_entries" on public.cost_entries;
create policy "Engineers can update own assigned cost_entries"
  on public.cost_entries
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can delete own assigned cost_entries" on public.cost_entries;
create policy "Engineers can delete own assigned cost_entries"
  on public.cost_entries
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

-- ---- storage.objects ----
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

-- ============================================================================
-- 3. DROP HELPER & PERMISSION COLUMNS, RESTORE PREVIOUS HANDLE_NEW_USER TRIGGER
-- ============================================================================

drop function if exists public.current_user_has_perm(text);

alter table public.profiles
  drop column if exists can_manage_costs,
  drop column if exists can_submit_reports,
  drop column if exists can_manage_daily_log,
  drop column if exists can_upload_files,
  drop column if exists can_manage_issues,
  drop column if exists can_update_progress;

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

commit;
