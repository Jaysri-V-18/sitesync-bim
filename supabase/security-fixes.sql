-- SiteSync BIM: Security Hardening Fixes (RLS, Storage & Triggers)
-- Safe to run more than once in the Supabase SQL Editor. Wrapped in a transaction.
-- Run AFTER cost-approval-migration.sql, settings-migration.sql, and manager-demo-migration.sql.

begin;

-- 1. Enforce Storage bucket file size limits and allowed MIME types
-- site-files: 20 MB max; images, PDFs, Office docs, CSV, plain text
-- ifc-models: 100 MB max; IFC / STEP / binary / plain text
update storage.buckets
set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
where id = 'site-files';

update storage.buckets
set
  public = false,
  file_size_limit = 104857600,
  allowed_mime_types = array[
    'application/octet-stream',
    'model/ifc',
    'application/x-step',
    'application/step',
    'text/plain'
  ]
where id = 'ifc-models';

-- 2. Harden storage.objects write policies for engineers
-- Require an explicit site-folder prefix matching assigned_site_id and disallow demo_manager writes.
drop policy if exists "Engineers insert assigned site storage objects" on storage.objects;
create policy "Engineers insert assigned site storage objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and array_length(storage.foldername(name), 1) >= 1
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
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and owner = auth.uid()
    and public.current_user_has_perm('can_upload_files')
  )
  with check (
    bucket_id = 'site-files'
    and public.current_user_role() = 'engineer'
    and array_length(storage.foldername(name), 1) >= 1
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
    and array_length(storage.foldername(name), 1) >= 1
    and (storage.foldername(name))[1] = public.current_user_site_id()::text
    and owner = auth.uid()
    and public.current_user_has_perm('can_upload_files')
  );

-- 3. Ensure RLS is enabled on all tables and anon has no direct table privileges
alter table public.sites enable row level security;
alter table public.site_updates enable row level security;
alter table public.issues enable row level security;
alter table public.daily_tasks enable row level security;
alter table public.cost_entries enable row level security;
alter table public.progress_history enable row level security;
alter table public.profiles enable row level security;
alter table public.notifications enable row level security;
alter table public.app_settings enable row level security;

revoke all on public.sites from anon;
revoke all on public.site_updates from anon;
revoke all on public.issues from anon;
revoke all on public.daily_tasks from anon;
revoke all on public.cost_entries from anon;
revoke all on public.progress_history from anon;
revoke all on public.profiles from anon;
revoke all on public.notifications from anon;
revoke all on public.app_settings from anon;

-- 4. Tighten guard_profile_updates() so non-managers cannot edit their email either,
-- no logged-in user can ever change roles or demo flags, and SQL Editor remains allowed.
create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_actor_role text;
begin
  v_uid := auth.uid();

  if v_uid is null then
    if new.role = 'manager' then
      new.notify_critical_issues := true;
    end if;
    return new;
  end if;

  select role into v_actor_role
  from public.profiles
  where id = v_uid;

  if v_actor_role = 'demo_manager'
    or coalesce(old.is_demo_account, false) = true
    or old.role = 'demo_manager' then
    raise exception 'The demo account can''t be changed.';
  end if;

  if new.role is distinct from old.role then
    raise exception 'User roles cannot be modified through the application API.';
  end if;

  if new.is_demo_account is distinct from old.is_demo_account then
    raise exception 'Demo account status cannot be modified through the application API.';
  end if;

  if v_actor_role <> 'manager' then
    if new.id is distinct from v_uid then
      raise exception 'Only the project manager can update team member profiles.';
    end if;
    if new.email is distinct from old.email
      or new.assigned_site_id is distinct from old.assigned_site_id
      or new.can_manage_costs is distinct from old.can_manage_costs
      or new.can_submit_reports is distinct from old.can_submit_reports
      or new.can_manage_daily_log is distinct from old.can_manage_daily_log
      or new.can_upload_files is distinct from old.can_upload_files
      or new.can_manage_issues is distinct from old.can_manage_issues
      or new.can_update_progress is distinct from old.can_update_progress then
      raise exception 'You cannot modify your email, site assignment, or permissions.';
    end if;
  end if;

  if new.role = 'manager' and new.notify_critical_issues is distinct from true then
    new.notify_critical_issues := true;
  end if;

  return new;
end;
$$;

commit;
