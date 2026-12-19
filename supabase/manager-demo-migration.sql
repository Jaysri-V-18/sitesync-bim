-- SiteSync BIM: Read-only Manager Demo Account Migration
-- Safe to run more than once. Wrapped in a single transaction.
-- IMPORTANT: Run this AFTER schema.sql, team-migration.sql, issues-migration.sql,
-- reports-notifications-migration.sql, daily-work-costs-migration.sql,
-- permissions-migration.sql, cost-approval-migration.sql, and settings-migration.sql.
-- Does NOT insert any users into auth.users.

begin;

-- 1. Allow 'demo_manager' in public.profiles.role check constraint.
-- Dynamically drop any existing role check constraint on public.profiles first.
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', v_constraint.conname);
  end loop;
end;
$$;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('manager', 'engineer', 'demo_manager'));

-- Ensure public signup always creates 'engineer' with no permissions.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    email,
    full_name,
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
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    'engineer',
    null,
    false,
    false,
    false,
    false,
    false,
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 2. Helper function returning true for 'manager' and 'demo_manager'.
-- Keep current_user_role() and write policies strictly requiring role = 'manager'.
create or replace function public.current_user_can_view_all()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('manager', 'demo_manager')
  );
$$;

-- 3. Update / add read-only SELECT RLS policies so demo_manager can read
-- everything a manager can read, without granting any INSERT/UPDATE/DELETE rights.

-- sites
drop policy if exists "View-all roles can read sites" on public.sites;
create policy "View-all roles can read sites"
  on public.sites
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- site_updates
drop policy if exists "View-all roles can read site updates" on public.site_updates;
create policy "View-all roles can read site updates"
  on public.site_updates
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- issues
drop policy if exists "View-all roles can read issues" on public.issues;
create policy "View-all roles can read issues"
  on public.issues
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- daily_tasks
drop policy if exists "View-all roles can read daily tasks" on public.daily_tasks;
create policy "View-all roles can read daily tasks"
  on public.daily_tasks
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- cost_entries
drop policy if exists "View-all roles can read cost entries" on public.cost_entries;
create policy "View-all roles can read cost entries"
  on public.cost_entries
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- progress_history
drop policy if exists "View-all roles can read progress history" on public.progress_history;
create policy "View-all roles can read progress history"
  on public.progress_history
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- profiles
drop policy if exists "View-all roles can read profiles" on public.profiles;
create policy "View-all roles can read profiles"
  on public.profiles
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- Ensure demo_manager cannot update its own profile via RLS either
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (
    id = auth.uid()
    and coalesce(is_demo_account, false) = false
    and role <> 'demo_manager'
  )
  with check (
    id = auth.uid()
    and coalesce(is_demo_account, false) = false
    and role <> 'demo_manager'
  );

-- app_settings
drop policy if exists "View-all roles can read app settings" on public.app_settings;
create policy "View-all roles can read app settings"
  on public.app_settings
  for select
  to authenticated
  using (public.current_user_can_view_all());

-- Storage buckets: site-files and ifc-models (SELECT only for demo_manager)
drop policy if exists "View-all roles can read site and ifc files" on storage.objects;
create policy "View-all roles can read site and ifc files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('site-files', 'ifc-models')
    and public.current_user_can_view_all()
  );

-- 4. Second-layer write guard triggers blocking any INSERT/UPDATE/DELETE by demo_manager.
-- When auth.uid() IS NULL (direct SQL Editor / admin session), provisioning remains allowed.
create or replace function public.block_demo_manager_writes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.current_user_role() = 'demo_manager' then
    raise exception 'The demo manager account is read-only and cannot modify data.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_block_demo_manager_sites on public.sites;
create trigger trg_block_demo_manager_sites
  before insert or update or delete on public.sites
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_site_updates on public.site_updates;
create trigger trg_block_demo_manager_site_updates
  before insert or update or delete on public.site_updates
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_issues on public.issues;
create trigger trg_block_demo_manager_issues
  before insert or update or delete on public.issues
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_daily_tasks on public.daily_tasks;
create trigger trg_block_demo_manager_daily_tasks
  before insert or update or delete on public.daily_tasks
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_cost_entries on public.cost_entries;
create trigger trg_block_demo_manager_cost_entries
  before insert or update or delete on public.cost_entries
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_progress_history on public.progress_history;
create trigger trg_block_demo_manager_progress_history
  before insert or update or delete on public.progress_history
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_profiles on public.profiles;
create trigger trg_block_demo_manager_profiles
  before insert or update or delete on public.profiles
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_app_settings on public.app_settings;
create trigger trg_block_demo_manager_app_settings
  before insert or update or delete on public.app_settings
  for each row execute function public.block_demo_manager_writes();

drop trigger if exists trg_block_demo_manager_notifications on public.notifications;
create trigger trg_block_demo_manager_notifications
  before insert or update or delete on public.notifications
  for each row execute function public.block_demo_manager_writes();

-- Update profile update guard so SQL Editor (auth.uid() is null) can promote
-- demo_manager, while NO logged-in app user can ever change any user's role,
-- and demo_manager / is_demo_account profiles cannot be edited through the API.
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

  -- Allow trusted Supabase SQL Editor / admin sessions where auth.uid() is null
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

  -- Never allow role or demo flag changes by any logged-in user
  if new.role is distinct from old.role then
    raise exception 'User roles cannot be modified through the application API.';
  end if;

  if new.is_demo_account is distinct from old.is_demo_account then
    raise exception 'Demo account status cannot be modified through the application API.';
  end if;

  if v_actor_role <> 'manager' then
    if new.assigned_site_id is distinct from old.assigned_site_id then
      raise exception 'Only a manager can assign sites.';
    end if;
    if new.can_manage_costs is distinct from old.can_manage_costs
      or new.can_submit_reports is distinct from old.can_submit_reports
      or new.can_manage_daily_log is distinct from old.can_manage_daily_log
      or new.can_upload_files is distinct from old.can_upload_files
      or new.can_manage_issues is distinct from old.can_manage_issues
      or new.can_update_progress is distinct from old.can_update_progress then
      raise exception 'Only a manager can change engineer permissions.';
    end if;
  end if;

  -- Managers cannot turn off critical issue alerts
  if new.role = 'manager' and new.notify_critical_issues is distinct from true then
    raise exception 'Managers cannot turn off critical issue notifications.';
  end if;

  return new;
end;
$$;

-- Block password/email/user_metadata updates in auth.users for demo_manager as well as is_demo_account
create or replace function public.guard_demo_auth_user_update()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_demo boolean := false;
begin
  if current_user in ('authenticated', 'anon', 'authenticator') then
    select coalesce(is_demo_account, false) or role = 'demo_manager'
      into v_is_demo
    from public.profiles
    where id = old.id;

    if coalesce(v_is_demo, false) then
      if new.encrypted_password is distinct from old.encrypted_password
        or new.email is distinct from old.email
        or new.raw_user_meta_data is distinct from old.raw_user_meta_data then
        raise exception 'The demo account credentials and profile cannot be modified.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- Note on notification triggers:
-- notify_managers_on_critical_issue, notify_managers_on_daily_report,
-- notify_cost_entry_approval, and evaluate_site_budget_alerts filter strictly
-- by `role = 'manager'`, so demo_manager accounts never receive manager alerts.

commit;
