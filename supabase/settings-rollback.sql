-- SiteSync BIM: Rollback for Settings, Notification Preferences & App Settings
-- Run this script in the Supabase SQL Editor only if you want to undo
-- supabase/settings-migration.sql.

begin;

-- 1. Drop auth demo guard trigger
drop trigger if exists trg_block_demo_auth_update on auth.users;
drop function if exists public.guard_demo_auth_user_update();

-- 2. Restore profile update trigger & policies (from permissions-migration / profile-self-update-migration)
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
  if v_uid is null then
    return new;
  end if;

  select role into v_caller_role
    from public.profiles
   where id = v_uid;

  if new.role is distinct from old.role then
    raise exception 'User roles cannot be modified through the application API.';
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

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 3. Restore notification & budget triggers without profile preference / app_settings lookups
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
  where p.role = 'manager';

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
  where p.role = 'manager';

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
    and p.assigned_site_id = new.site_id;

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
      select id from public.profiles where role = 'manager'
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

  return null;
end;
$$;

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
begin
  if p_site_id is null then
    return;
  end if;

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

  if v_pct <= 80 and (v_alert_80 or v_alert_100) then
    update public.sites
       set budget_alert_80_sent = false,
           budget_alert_100_sent = false
     where id = p_site_id;
    v_alert_80 := false;
    v_alert_100 := false;
  elsif v_pct <= 100 and v_alert_100 then
    update public.sites
       set budget_alert_100_sent = false
     where id = p_site_id;
    v_alert_100 := false;
  end if;

  if v_pct > 80 and not v_alert_80 then
    update public.sites
       set budget_alert_80_sent = true
     where id = p_site_id;

    insert into public.notifications (user_id, title, message, link)
    select
      p.id,
      'Site Budget Over 80%',
      v_site_name || ' has reached ' || round(v_pct, 1) || '% of its allocated budget.',
      '/sites/' || p_site_id || '?tab=costs'
    from public.profiles p
    where p.role = 'manager';
  end if;

  if v_pct > 100 and not v_alert_100 then
    update public.sites
       set budget_alert_100_sent = true
     where id = p_site_id;

    insert into public.notifications (user_id, title, message, link)
    select
      p.id,
      'Site Budget Exceeded (100%+)',
      v_site_name || ' has exceeded 100% of its allocated budget (' || round(v_pct, 1) || '%).',
      '/sites/' || p_site_id || '?tab=costs'
    from public.profiles p
    where p.role = 'manager';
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
begin
  if new.budget is not distinct from old.budget then
    return null;
  end if;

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

  if v_pct <= 80 and (new.budget_alert_80_sent or new.budget_alert_100_sent) then
    update public.sites
       set budget_alert_80_sent = false,
           budget_alert_100_sent = false
     where id = new.id;
  elsif v_pct <= 100 and new.budget_alert_100_sent then
    update public.sites
       set budget_alert_100_sent = false
     where id = new.id;
  end if;

  perform public.evaluate_site_budget_alerts(new.id);
  return null;
end;
$$;

-- 4. Drop app_settings table and added profile columns
drop table if exists public.app_settings;

alter table public.profiles
  drop column if exists is_demo_account,
  drop column if exists notify_cost_approvals,
  drop column if exists notify_budget_alerts,
  drop column if exists notify_issue_status,
  drop column if exists notify_daily_reports,
  drop column if exists notify_critical_issues;

commit;
