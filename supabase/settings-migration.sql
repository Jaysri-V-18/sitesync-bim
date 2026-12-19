-- SiteSync BIM: Workspace Settings, Notification Preferences & Demo Account Guard
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run multiple times (idempotent) and wrapped in a single transaction.
-- Do NOT insert users into auth.users.

begin;

-- ============================================================================
-- 1. ADD NOTIFICATION PREFERENCES & DEMO LOCK FLAG TO PUBLIC.PROFILES
-- ============================================================================

alter table public.profiles
  add column if not exists notify_critical_issues boolean not null default true,
  add column if not exists notify_daily_reports boolean not null default true,
  add column if not exists notify_issue_status boolean not null default true,
  add column if not exists notify_budget_alerts boolean not null default true,
  add column if not exists notify_cost_approvals boolean not null default true,
  add column if not exists is_demo_account boolean not null default false;

-- Managers cannot disable critical issue notifications
update public.profiles
   set notify_critical_issues = true
 where role = 'manager'
   and notify_critical_issues is distinct from true;

-- Flag default demo email if present (if you use a custom demo email, run:
--   update public.profiles set is_demo_account = true where email = 'your-demo@example.com';)
update public.profiles
   set is_demo_account = true
 where lower(email) = 'demo@sitesync.dev';

-- ============================================================================
-- 2. CREATE SINGLE-ROW PUBLIC.APP_SETTINGS TABLE & RLS
-- ============================================================================

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  company_name text not null default 'SiteSync BIM',
  budget_warn_percent integer not null default 80
    check (budget_warn_percent >= 1 and budget_warn_percent <= 100),
  budget_limit_percent integer not null default 100
    check (budget_limit_percent >= 1 and budget_limit_percent <= 200),
  updated_at timestamptz not null default now(),
  constraint chk_app_settings_thresholds check (budget_limit_percent >= budget_warn_percent)
);

insert into public.app_settings (id, company_name, budget_warn_percent, budget_limit_percent)
values (1, 'SiteSync BIM', 80, 100)
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists "Authenticated users can read app_settings" on public.app_settings;
create policy "Authenticated users can read app_settings"
  on public.app_settings
  for select
  to authenticated
  using (true);

drop policy if exists "Managers can manage app_settings" on public.app_settings;
create policy "Managers can manage app_settings"
  on public.app_settings
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

-- ============================================================================
-- 3. PROFILE & AUTH DEMO ACCOUNT GUARDS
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

  -- Allow trusted SQL Editor / admin / postgres sessions where auth.uid() is null
  if v_uid is null then
    if new.role = 'manager' then
      new.notify_critical_issues := true;
    end if;
    return new;
  end if;

  -- Block any API update to a demo account profile
  if old.is_demo_account then
    raise exception 'The demo account can''t be changed.';
  end if;

  select role into v_caller_role
    from public.profiles
   where id = v_uid;

  -- Never allow role or is_demo_account changes through the API
  if new.role is distinct from old.role then
    raise exception 'User roles cannot be modified through the application API.';
  end if;

  if new.is_demo_account is distinct from old.is_demo_account then
    raise exception 'Demo account status cannot be modified through the application API.';
  end if;

  -- Managers cannot turn off critical issue alerts
  if new.role = 'manager' and new.notify_critical_issues is distinct from true then
    raise exception 'Managers cannot turn off critical issue notifications.';
  end if;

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

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid() and not is_demo_account)
  with check (id = auth.uid() and not is_demo_account);

-- Block demo account from changing password, email, or user metadata in auth.users
create or replace function public.guard_demo_auth_user_update()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_demo boolean := false;
begin
  select coalesce(p.is_demo_account, false)
    into v_is_demo
    from public.profiles p
   where p.id = old.id;

  if v_is_demo then
    if new.encrypted_password is distinct from old.encrypted_password
       or new.email is distinct from old.email
       or new.raw_user_meta_data is distinct from old.raw_user_meta_data then
      raise exception 'The demo account can''t be changed.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_block_demo_auth_update on auth.users;
create trigger trg_block_demo_auth_update
  before update on auth.users
  for each row
  execute function public.guard_demo_auth_user_update();

-- ============================================================================
-- 4. UPDATE NOTIFICATION TRIGGERS TO RESPECT USER PREFERENCES
-- ============================================================================

create or replace function public.notify_managers_on_critical_issue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_name text;
begin
  if new.severity <> 'critical' then
    return new;
  end if;

  select name into v_site_name from public.sites where id = new.site_id;
  v_site_name := coalesce(v_site_name, 'Site');

  insert into public.notifications (user_id, title, message, link)
  select
    p.id,
    'Critical Issue Reported',
    v_site_name || ': ' || new.title,
    '/sites/' || new.site_id || '?tab=issues'
  from public.profiles p
  where p.role = 'manager'
    and coalesce(p.notify_critical_issues, true);

  return new;
end;
$$;

create or replace function public.notify_managers_on_daily_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_name text;
  v_author_name text;
begin
  if new.type <> 'report' then
    return new;
  end if;

  select name into v_site_name from public.sites where id = new.site_id;
  select full_name into v_author_name from public.profiles where id = new.author_id;

  v_site_name := coalesce(v_site_name, 'Site');

  insert into public.notifications (user_id, title, message, link)
  select
    p.id,
    'Daily Report Submitted',
    v_site_name || ': ' || new.title ||
      case when coalesce(trim(v_author_name), '') <> '' then ' (' || trim(v_author_name) || ')' else '' end,
    '/sites/' || new.site_id || '?tab=updates'
  from public.profiles p
  where p.role = 'manager'
    and coalesce(p.notify_daily_reports, true);

  return new;
end;
$$;

create or replace function public.notify_engineers_on_issue_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_name text;
  v_status_label text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  select name into v_site_name from public.sites where id = new.site_id;
  v_site_name := coalesce(v_site_name, 'Site');

  v_status_label := case new.status
    when 'in_progress' then 'In Progress'
    when 'resolved' then 'Resolved'
    else 'Open'
  end;

  insert into public.notifications (user_id, title, message, link)
  select
    p.id,
    'Issue Status Updated',
    v_site_name || ': "' || new.title || '" is now ' || v_status_label,
    '/sites/' || new.site_id || '?tab=issues'
  from public.profiles p
  where p.role = 'engineer'
    and p.assigned_site_id = new.site_id
    and coalesce(p.notify_issue_status, true);

  return new;
end;
$$;

create or replace function public.notify_cost_entry_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_name text;
  v_pending_count integer;
  v_pending_total numeric(14, 2);
  v_group_link text;
  v_group_message text;
  v_manager record;
  v_existing_notif_id uuid;
  v_amount_label text;
  v_notify_engineer boolean;
begin
  select name into v_site_name from public.sites where id = new.site_id;
  v_site_name := coalesce(v_site_name, 'Site');

  if (tg_op = 'INSERT' and new.status = 'pending')
     or (tg_op = 'UPDATE' and old.status is distinct from 'pending' and new.status = 'pending') then

    select count(*), coalesce(sum(amount), 0)
      into v_pending_count, v_pending_total
      from public.cost_entries
     where site_id = new.site_id
       and status = 'pending';

    v_group_link := '/approvals?site=' || new.site_id;
    v_group_message := v_site_name || ': ' || v_pending_count || ' cost '
      || case when v_pending_count = 1 then 'entry' else 'entries' end
      || ' pending approval (INR '
      || trim(to_char(v_pending_total, 'FM999,999,999,990'))
      || ').';

    for v_manager in
      select id
        from public.profiles
       where role = 'manager'
         and coalesce(notify_cost_approvals, true)
    loop
      select id
        into v_existing_notif_id
        from public.notifications
       where user_id = v_manager.id
         and is_read = false
         and title = 'Cost Entries Pending Approval'
         and link = v_group_link
       order by created_at desc
       limit 1;

      if v_existing_notif_id is not null then
        update public.notifications
           set message = v_group_message,
               created_at = now()
         where id = v_existing_notif_id;
      else
        insert into public.notifications (user_id, title, message, link)
        values (
          v_manager.id,
          'Cost Entries Pending Approval',
          v_group_message,
          v_group_link
        );
      end if;
    end loop;

    return null;
  end if;

  if tg_op = 'UPDATE'
     and old.status is distinct from new.status
     and new.status in ('approved', 'rejected')
     and new.created_by is distinct from coalesce(new.approved_by, auth.uid()) then

    select coalesce(notify_cost_approvals, true)
      into v_notify_engineer
      from public.profiles
     where id = new.created_by;

    if coalesce(v_notify_engineer, true) then
      v_amount_label := trim(to_char(new.amount, 'FM999,999,999,990'));

      if new.status = 'approved' then
        insert into public.notifications (user_id, title, message, link)
        values (
          new.created_by,
          'Cost Entry Approved',
          v_site_name || ': "' || new.description || '" (INR ' || v_amount_label || ') was approved.',
          '/sites/' || new.site_id || '?tab=costs'
        );
      else
        insert into public.notifications (user_id, title, message, link)
        values (
          new.created_by,
          'Cost Entry Rejected',
          v_site_name || ': "' || new.description || '" (INR ' || v_amount_label || ') was rejected.'
            || case
                 when coalesce(trim(new.rejection_reason), '') <> ''
                 then ' Reason: ' || trim(new.rejection_reason)
                 else ''
               end,
          '/sites/' || new.site_id || '?tab=costs'
        );
      end if;
    end if;
  end if;

  return null;
end;
$$;

-- ============================================================================
-- 5. READ WORKSPACE BUDGET THRESHOLDS & PREFERENCES IN BUDGET ALERT TRIGGERS
-- ============================================================================

create or replace function public.evaluate_site_budget_alerts(p_site_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_site_name text;
  v_budget numeric(14, 2);
  v_alert_80 boolean;
  v_alert_100 boolean;
  v_spent numeric(14, 2);
  v_pct numeric;
  v_warn_pct integer := 80;
  v_limit_pct integer := 100;
begin
  if p_site_id is null then
    return;
  end if;

  select coalesce(budget_warn_percent, 80), coalesce(budget_limit_percent, 100)
    into v_warn_pct, v_limit_pct
    from public.app_settings
   where id = 1;

  select name, budget, budget_alert_80_sent, budget_alert_100_sent
    into v_site_name, v_budget, v_alert_80, v_alert_100
    from public.sites
   where id = p_site_id
     for update;

  if not found then
    return;
  end if;

  if coalesce(v_budget, 0) <= 0 then
    if v_alert_80 or v_alert_100 then
      update public.sites
         set budget_alert_80_sent = false,
             budget_alert_100_sent = false
       where id = p_site_id;
    end if;
    return;
  end if;

  select coalesce(sum(amount), 0)
    into v_spent
    from public.cost_entries
   where site_id = p_site_id
     and status = 'approved';

  v_pct := (v_spent / v_budget) * 100;

  if v_pct <= v_warn_pct and (v_alert_80 or v_alert_100) then
    update public.sites
       set budget_alert_80_sent = false,
           budget_alert_100_sent = false
     where id = p_site_id;
    v_alert_80 := false;
    v_alert_100 := false;
  elsif v_pct <= v_limit_pct and v_alert_100 then
    update public.sites
       set budget_alert_100_sent = false
     where id = p_site_id;
    v_alert_100 := false;
  end if;

  if v_pct > v_warn_pct and not v_alert_80 then
    update public.sites
       set budget_alert_80_sent = true
     where id = p_site_id;

    insert into public.notifications (user_id, title, message, link)
    select
      p.id,
      'Site Budget Over ' || v_warn_pct || '%',
      v_site_name || ' has reached ' || round(v_pct, 1) || '% of its allocated budget (warning threshold: ' || v_warn_pct || '%).',
      '/sites/' || p_site_id || '?tab=costs'
    from public.profiles p
    where p.role = 'manager'
      and coalesce(p.notify_budget_alerts, true);
  end if;

  if v_pct > v_limit_pct and not v_alert_100 then
    update public.sites
       set budget_alert_100_sent = true
     where id = p_site_id;

    insert into public.notifications (user_id, title, message, link)
    select
      p.id,
      'Site Budget Exceeded (' || v_limit_pct || '%+)',
      v_site_name || ' has exceeded ' || v_limit_pct || '% of its allocated budget (' || round(v_pct, 1) || '%).',
      '/sites/' || p_site_id || '?tab=costs'
    from public.profiles p
    where p.role = 'manager'
      and coalesce(p.notify_budget_alerts, true);
  end if;
end;
$$;

create or replace function public.trg_sites_budget_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_spent numeric(14, 2);
  v_pct numeric;
  v_warn_pct integer := 80;
  v_limit_pct integer := 100;
begin
  if new.budget is not distinct from old.budget then
    return null;
  end if;

  select coalesce(budget_warn_percent, 80), coalesce(budget_limit_percent, 100)
    into v_warn_pct, v_limit_pct
    from public.app_settings
   where id = 1;

  select coalesce(sum(amount), 0)
    into v_spent
    from public.cost_entries
   where site_id = new.id
     and status = 'approved';

  if coalesce(new.budget, 0) <= 0 then
    update public.sites
       set budget_alert_80_sent = false,
           budget_alert_100_sent = false
     where id = new.id;
    return null;
  end if;

  v_pct := (v_spent / new.budget) * 100;

  if v_pct <= v_warn_pct and (new.budget_alert_80_sent or new.budget_alert_100_sent) then
    update public.sites
       set budget_alert_80_sent = false,
           budget_alert_100_sent = false
     where id = new.id;
  elsif v_pct <= v_limit_pct and new.budget_alert_100_sent then
    update public.sites
       set budget_alert_100_sent = false
     where id = new.id;
  end if;

  perform public.evaluate_site_budget_alerts(new.id);
  return null;
end;
$$;

commit;
