-- SiteSync BIM: Read-only Manager Demo Account Rollback
-- Safe to run more than once. Wrapped in a single transaction.

begin;

-- 1. Drop write-blocking triggers and function
drop trigger if exists trg_block_demo_manager_sites on public.sites;
drop trigger if exists trg_block_demo_manager_site_updates on public.site_updates;
drop trigger if exists trg_block_demo_manager_issues on public.issues;
drop trigger if exists trg_block_demo_manager_daily_tasks on public.daily_tasks;
drop trigger if exists trg_block_demo_manager_cost_entries on public.cost_entries;
drop trigger if exists trg_block_demo_manager_progress_history on public.progress_history;
drop trigger if exists trg_block_demo_manager_profiles on public.profiles;
drop trigger if exists trg_block_demo_manager_app_settings on public.app_settings;
drop trigger if exists trg_block_demo_manager_notifications on public.notifications;
drop function if exists public.block_demo_manager_writes();

-- 2. Drop view-all SELECT policies and helper function
drop policy if exists "View-all roles can read sites" on public.sites;
drop policy if exists "View-all roles can read site updates" on public.site_updates;
drop policy if exists "View-all roles can read issues" on public.issues;
drop policy if exists "View-all roles can read daily tasks" on public.daily_tasks;
drop policy if exists "View-all roles can read cost entries" on public.cost_entries;
drop policy if exists "View-all roles can read progress history" on public.progress_history;
drop policy if exists "View-all roles can read profiles" on public.profiles;
drop policy if exists "View-all roles can read app settings" on public.app_settings;
drop policy if exists "View-all roles can read site and ifc files" on storage.objects;

drop function if exists public.current_user_can_view_all();

-- 3. Restore profiles update policy from settings-migration.sql
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid() and coalesce(is_demo_account, false) = false)
  with check (id = auth.uid() and coalesce(is_demo_account, false) = false);

-- 4. Restore profiles.role check constraint to ('manager', 'engineer')
-- Convert any existing 'demo_manager' rows to 'engineer' (with zero permissions) first so the constraint succeeds.
update public.profiles
set
  role = 'engineer',
  assigned_site_id = null,
  can_manage_costs = false,
  can_submit_reports = false,
  can_manage_daily_log = false,
  can_upload_files = false,
  can_manage_issues = false,
  can_update_progress = false
where role = 'demo_manager';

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
  check (role in ('manager', 'engineer'));

commit;
