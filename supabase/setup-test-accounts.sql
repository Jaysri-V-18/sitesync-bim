-- SiteSync BIM: Configure Security Test Engineer Accounts
-- Safe to run more than once in the Supabase SQL Editor. Wrapped in a transaction.
-- Run AFTER seed.sql, permissions-migration.sql, security-fixes.sql,
-- and `npm run setup:test-accounts`.

begin;

-- Ensure guard_profile_updates allows trusted SQL Editor sessions (auth.uid() IS NULL)
-- to configure roles, site assignments, and permissions, while strictly blocking
-- every logged-in app user from modifying roles or self-escalating permissions.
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

  -- Trusted SQL Editor / postgres admin session (no logged-in app user)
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

  -- Every logged-in app user is blocked from changing any user's role or demo status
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

do $$
declare
  v_chennai_id uuid;
  v_bengaluru_id uuid;
  v_profile_id uuid;
begin
  select id into v_chennai_id
  from public.sites
  where lower(name) = lower('Chennai Metro Tower')
  order by created_at asc
  limit 1;

  select id into v_bengaluru_id
  from public.sites
  where lower(name) = lower('Bengaluru Tech Park')
  order by created_at asc
  limit 1;

  if v_chennai_id is null then
    raise notice 'Site "Chennai Metro Tower" not found. Run supabase/seed.sql first, then re-run this script.';
    return;
  end if;

  if v_bengaluru_id is null then
    raise notice 'Site "Bengaluru Tech Park" not found. Run supabase/seed.sql first, then re-run this script.';
    return;
  end if;

  -- 1. cost@test.sitesync.io -> Chennai Metro Tower, ONLY can_manage_costs = true
  select id into v_profile_id
  from public.profiles
  where lower(email) = 'cost@test.sitesync.io'
  limit 1;

  if v_profile_id is null then
    raise notice 'No profile found yet for cost@test.sitesync.io. Run `npm run setup:test-accounts` first.';
  else
    update public.profiles
    set
      role = 'engineer',
      assigned_site_id = v_chennai_id,
      can_manage_costs = true,
      can_submit_reports = false,
      can_manage_daily_log = false,
      can_upload_files = false,
      can_manage_issues = false,
      can_update_progress = false
    where id = v_profile_id;
    raise notice 'Configured cost@test.sitesync.io on Chennai Metro Tower (can_manage_costs = true only).';
  end if;

  -- 2. reports@test.sitesync.io -> Chennai Metro Tower, reports + daily_log + upload_files = true
  select id into v_profile_id
  from public.profiles
  where lower(email) = 'reports@test.sitesync.io'
  limit 1;

  if v_profile_id is null then
    raise notice 'No profile found yet for reports@test.sitesync.io. Run `npm run setup:test-accounts` first.';
  else
    update public.profiles
    set
      role = 'engineer',
      assigned_site_id = v_chennai_id,
      can_manage_costs = false,
      can_submit_reports = true,
      can_manage_daily_log = true,
      can_upload_files = true,
      can_manage_issues = false,
      can_update_progress = false
    where id = v_profile_id;
    raise notice 'Configured reports@test.sitesync.io on Chennai Metro Tower (reports, daily_log, upload_files = true).';
  end if;

  -- 3. other@test.sitesync.io -> Bengaluru Tech Park, all 6 permissions = true
  select id into v_profile_id
  from public.profiles
  where lower(email) = 'other@test.sitesync.io'
  limit 1;

  if v_profile_id is null then
    raise notice 'No profile found yet for other@test.sitesync.io. Run `npm run setup:test-accounts` first.';
  else
    update public.profiles
    set
      role = 'engineer',
      assigned_site_id = v_bengaluru_id,
      can_manage_costs = true,
      can_submit_reports = true,
      can_manage_daily_log = true,
      can_upload_files = true,
      can_manage_issues = true,
      can_update_progress = true
    where id = v_profile_id;
    raise notice 'Configured other@test.sitesync.io on Bengaluru Tech Park (all 6 permissions = true).';
  end if;
end;
$$;

commit;
