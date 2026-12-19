-- SiteSync BIM: Promote Read-Only Demo Manager Account
-- Safe to run more than once in the Supabase SQL Editor.
-- Run AFTER supabase/manager-demo-migration.sql and `npm run setup:demo-manager`.
--
-- Note: Guard triggers (guard_profile_updates and block_demo_manager_writes) check
-- `auth.uid() IS NULL` so SQL Editor admin sessions can promote this profile, while
-- every logged-in app user remains blocked from modifying roles via the API.

begin;

do $$
declare
  v_profile_id uuid;
  v_has_demo_flag boolean;
begin
  select id
    into v_profile_id
  from public.profiles
  where lower(email) = 'demo-manager@sitesync.io'
  limit 1;

  if v_profile_id is null then
    raise notice 'No profile found for demo-manager@sitesync.io yet. Run `npm run setup:demo-manager` first (ensure "Confirm email" is off in Supabase Auth), then run this SQL again.';
    return;
  end if;

  update public.profiles
  set
    role = 'demo_manager',
    assigned_site_id = null,
    can_manage_costs = false,
    can_submit_reports = false,
    can_manage_daily_log = false,
    can_upload_files = false,
    can_manage_issues = false,
    can_update_progress = false
  where id = v_profile_id;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'is_demo_account'
  ) into v_has_demo_flag;

  if v_has_demo_flag then
    update public.profiles
    set is_demo_account = true
    where id = v_profile_id;
  end if;

  raise notice 'Profile % (demo-manager@sitesync.io) is now configured as read-only demo_manager with all six permissions disabled.', v_profile_id;
end;
$$;

commit;
