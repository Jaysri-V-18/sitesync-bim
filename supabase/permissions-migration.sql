-- SiteSync BIM: Single-Manager Model & Per-Engineer Permissions Migration
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run multiple times (idempotent) and wrapped in a single transaction.

begin;

-- ============================================================================
-- 1. ADD PER-ENGINEER PERMISSION COLUMNS ON PROFILES (ALL DEFAULT FALSE)
-- ============================================================================

do $$
declare
  v_had_permissions boolean;
begin
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'can_manage_costs'
  ) into v_had_permissions;

  alter table public.profiles
    add column if not exists can_manage_costs boolean not null default false,
    add column if not exists can_submit_reports boolean not null default false,
    add column if not exists can_manage_daily_log boolean not null default false,
    add column if not exists can_upload_files boolean not null default false,
    add column if not exists can_manage_issues boolean not null default false,
    add column if not exists can_update_progress boolean not null default false;

  -- First-time migration: grant all six permissions to pre-existing engineers so
  -- nothing breaks; new signups default to all false.
  if not v_had_permissions then
    update public.profiles
       set can_manage_costs = true,
           can_submit_reports = true,
           can_manage_daily_log = true,
           can_upload_files = true,
           can_manage_issues = true,
           can_update_progress = true
     where role = 'engineer';
  end if;
end;
$$;

-- ============================================================================
-- 2. SIGNUP TRIGGER: IGNORE ANY CLIENT ROLE, ALWAYS CREATE AS RESTRICTED ENGINEER
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1),
    'User'
  );

  insert into public.profiles (
    id,
    full_name,
    email,
    role,
    assigned_site_id,
    can_manage_costs,
    can_submit_reports,
    can_manage_daily_log,
    can_upload_files,
    can_manage_issues,
    can_update_progress
  )
  values (
    new.id,
    v_full_name,
    coalesce(new.email, ''),
    'engineer',
    null,
    false,
    false,
    false,
    false,
    false,
    false
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

-- ============================================================================
-- 3. SELF-MODIFICATION & ROLE CHANGE GUARD TRIGGERS (ENFORCED FOR API CALLS)
-- ============================================================================

create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_caller_role text;
begin
  v_uid := auth.uid();

  -- Allow trusted SQL Editor / service / postgres admin sessions where auth.uid() is null
  if v_uid is null then
    return new;
  end if;

  select role into v_caller_role
    from public.profiles
   where id = v_uid;

  -- Never allow role changes through the API (managers are only promoted in SQL)
  if new.role is distinct from old.role then
    raise exception 'User roles cannot be modified through the application API.';
  end if;

  -- A user can never modify their own assigned_site_id or permissions through the API
  if new.id = v_uid then
    if new.assigned_site_id is distinct from old.assigned_site_id
       or new.can_manage_costs is distinct from old.can_manage_costs
       or new.can_submit_reports is distinct from old.can_submit_reports
       or new.can_manage_daily_log is distinct from old.can_manage_daily_log
       or new.can_upload_files is distinct from old.can_upload_files
       or new.can_manage_issues is distinct from old.can_manage_issues
       or new.can_update_progress is distinct from old.can_update_progress then
      raise exception 'You cannot modify your own site assignment or permissions.';
    end if;
    return new;
  end if;

  -- Only a manager can modify another user's profile fields
  if v_caller_role is distinct from 'manager' then
    raise exception 'Only the project manager can update team member assignments or permissions.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_updates on public.profiles;
create trigger trg_guard_profile_updates
  before update on public.profiles
  for each row
  execute function public.guard_profile_updates();

create or replace function public.guard_sites_engineer_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_caller_role text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    return new;
  end if;

  select role into v_caller_role
    from public.profiles
   where id = v_uid;

  if v_caller_role = 'manager' then
    return new;
  end if;

  -- Engineers may only update progress_percent (never budget, name, ifc_file_url, etc.)
  if new.name is distinct from old.name
     or new.location is distinct from old.location
     or new.client is distinct from old.client
     or new.start_date is distinct from old.start_date
     or new.end_date is distinct from old.end_date
     or new.status is distinct from old.status
     or new.budget is distinct from old.budget
     or new.ifc_file_url is distinct from old.ifc_file_url
     or new.budget_alert_80_sent is distinct from old.budget_alert_80_sent
     or new.budget_alert_100_sent is distinct from old.budget_alert_100_sent then
    raise exception 'Engineers can only update site completion progress.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_sites_engineer_update on public.sites;
create trigger trg_guard_sites_engineer_update
  before update on public.sites
  for each row
  execute function public.guard_sites_engineer_update();

-- ============================================================================
-- 4. PERMISSION LOOKUP HELPER FUNCTION
-- ============================================================================

create or replace function public.current_user_has_perm(p_perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case p_perm
      when 'can_manage_costs' then can_manage_costs
      when 'can_submit_reports' then can_submit_reports
      when 'can_manage_daily_log' then can_manage_daily_log
      when 'can_upload_files' then can_upload_files
      when 'can_manage_issues' then can_manage_issues
      when 'can_update_progress' then can_update_progress
      else false
    end
    from public.profiles
    where id = auth.uid()
  ), false);
$$;

-- ============================================================================
-- 5. RLS POLICIES ACROSS ALL SITE TABLES & STORAGE BUCKETS
-- ============================================================================

-- ---- sites (progress_percent updates require can_update_progress) ----
drop policy if exists "Engineers can update assigned site" on public.sites;
create policy "Engineers can update assigned site"
  on public.sites
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and id = public.current_user_site_id()
    and public.current_user_has_perm('can_update_progress')
  )
  with check (
    public.current_user_role() = 'engineer'
    and id = public.current_user_site_id()
    and public.current_user_has_perm('can_update_progress')
  );

-- ---- site_updates (reports -> can_submit_reports; photo/document -> can_upload_files; own rows only) ----
drop policy if exists "Engineers can insert assigned site_updates" on public.site_updates;
create policy "Engineers can insert assigned site_updates"
  on public.site_updates
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and author_id = auth.uid()
    and (
      (type = 'report' and public.current_user_has_perm('can_submit_reports'))
      or (type in ('photo', 'document') and public.current_user_has_perm('can_upload_files'))
    )
  );

drop policy if exists "Engineers can update assigned site_updates" on public.site_updates;
create policy "Engineers can update assigned site_updates"
  on public.site_updates
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and author_id = auth.uid()
    and (
      (type = 'report' and public.current_user_has_perm('can_submit_reports'))
      or (type in ('photo', 'document') and public.current_user_has_perm('can_upload_files'))
    )
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and author_id = auth.uid()
    and (
      (type = 'report' and public.current_user_has_perm('can_submit_reports'))
      or (type in ('photo', 'document') and public.current_user_has_perm('can_upload_files'))
    )
  );

drop policy if exists "Engineers can delete assigned site_updates" on public.site_updates;
create policy "Engineers can delete assigned site_updates"
  on public.site_updates
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and author_id = auth.uid()
    and (
      (type = 'report' and public.current_user_has_perm('can_submit_reports'))
      or (type in ('photo', 'document') and public.current_user_has_perm('can_upload_files'))
    )
  );

-- ---- issues (require can_manage_issues; engineers edit/delete own entries only) ----
drop policy if exists "Engineers can insert assigned issues" on public.issues;
create policy "Engineers can insert assigned issues"
  on public.issues
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_issues')
  );

drop policy if exists "Engineers can update assigned issues" on public.issues;
create policy "Engineers can update assigned issues"
  on public.issues
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_issues')
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_issues')
  );

drop policy if exists "Engineers can delete assigned issues" on public.issues;
create policy "Engineers can delete assigned issues"
  on public.issues
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_issues')
  );

-- ---- daily_tasks (require can_manage_daily_log; engineers edit/delete own entries only) ----
drop policy if exists "Engineers can insert own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can insert own assigned daily_tasks"
  on public.daily_tasks
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_daily_log')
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
    and public.current_user_has_perm('can_manage_daily_log')
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_daily_log')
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
    and public.current_user_has_perm('can_manage_daily_log')
  );

-- ---- cost_entries (require can_manage_costs; engineers edit/delete own entries only) ----
drop policy if exists "Engineers can insert own assigned cost_entries" on public.cost_entries;
create policy "Engineers can insert own assigned cost_entries"
  on public.cost_entries
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_costs')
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
    and public.current_user_has_perm('can_manage_costs')
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_costs')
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
    and public.current_user_has_perm('can_manage_costs')
  );

-- ---- storage.objects ('site-files' writes require can_upload_files; 'ifc-models' stays read-only for engineers) ----
drop policy if exists "Engineers insert assigned site storage objects" on storage.objects;
create policy "Engineers insert assigned site storage objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and public.current_user_has_perm('can_upload_files')
  );

drop policy if exists "Engineers update assigned site storage objects" on storage.objects;
create policy "Engineers update assigned site storage objects"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and owner = auth.uid()
    and public.current_user_has_perm('can_upload_files')
  )
  with check (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and public.current_user_has_perm('can_upload_files')
  );

drop policy if exists "Engineers delete assigned site storage objects" on storage.objects;
create policy "Engineers delete assigned site storage objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and owner = auth.uid()
    and public.current_user_has_perm('can_upload_files')
  );

commit;
