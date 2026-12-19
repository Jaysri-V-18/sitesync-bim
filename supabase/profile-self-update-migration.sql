-- SiteSync BIM: Allow Logged-In Users to Update Their Own Display Name
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run multiple times (idempotent) and wrapped in a single transaction.

begin;

-- Ensure self-updates cannot alter email, role, site assignment, or permissions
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

  -- A user can never modify their own email, assigned_site_id, or permissions through the API
  if new.id = v_uid then
    if new.email is distinct from old.email
       or new.assigned_site_id is distinct from old.assigned_site_id
       or new.can_manage_costs is distinct from old.can_manage_costs
       or new.can_submit_reports is distinct from old.can_submit_reports
       or new.can_manage_daily_log is distinct from old.can_manage_daily_log
       or new.can_upload_files is distinct from old.can_upload_files
       or new.can_manage_issues is distinct from old.can_manage_issues
       or new.can_update_progress is distinct from old.can_update_progress then
      raise exception 'You cannot modify your own email, site assignment, or permissions.';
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

-- Allow any authenticated user to update their own profile row (display name only, guarded above)
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

commit;
