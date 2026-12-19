-- SiteSync BIM: Cost Entry Manager Approval Workflow Migration
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run multiple times (idempotent) and wrapped in a single transaction.

begin;

-- ============================================================================
-- 1. ADD APPROVAL WORKFLOW COLUMNS TO PUBLIC.COST_ENTRIES
-- ============================================================================

do $$
declare
  v_had_status boolean;
begin
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'cost_entries'
      and column_name = 'status'
  ) into v_had_status;

  alter table public.cost_entries
    add column if not exists status text not null default 'pending'
      check (status in ('pending', 'approved', 'rejected')),
    add column if not exists approved_by uuid references public.profiles (id) on delete set null,
    add column if not exists approved_at timestamptz,
    add column if not exists rejection_reason text;

  -- First-time migration: mark all pre-existing cost entries as approved
  -- so existing project spend totals and budget percentages do not change.
  if not v_had_status then
    update public.cost_entries
       set status = 'approved',
           approved_at = coalesce(approved_at, created_at)
     where status is distinct from 'approved';
  end if;
end;
$$;

create index if not exists idx_cost_entries_status_site_date
  on public.cost_entries (status, site_id, work_date desc, created_at desc);

-- ============================================================================
-- 2. DATABASE TRIGGER GUARDING APPROVAL STATUS & METADATA
-- ============================================================================

create or replace function public.guard_cost_entry_approval()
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

  -- Allow trusted SQL Editor / admin / seed sessions where auth.uid() is null
  if v_uid is null then
    return new;
  end if;

  select role
    into v_caller_role
    from public.profiles
   where id = v_uid;

  if tg_op = 'INSERT' then
    if v_caller_role = 'manager' then
      -- Manager-created entries are approved automatically
      new.status := 'approved';
      new.approved_by := v_uid;
      new.approved_at := now();
      new.rejection_reason := null;
      return new;
    end if;

    -- Engineers cannot self-approve or pre-set approval metadata
    if new.status is distinct from 'pending'
       or new.approved_by is not null
       or new.approved_at is not null
       or new.rejection_reason is not null then
      raise exception 'Engineers cannot set cost approval status or approval metadata.';
    end if;

    new.status := 'pending';
    new.approved_by := null;
    new.approved_at := null;
    new.rejection_reason := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if v_caller_role = 'manager' then
      if new.status = 'approved' then
        if old.status is distinct from 'approved' or new.approved_by is null then
          new.approved_by := v_uid;
          new.approved_at := now();
        end if;
        new.rejection_reason := null;
      elsif new.status = 'rejected' then
        if old.status is distinct from 'rejected' or new.approved_by is null then
          new.approved_by := v_uid;
          new.approved_at := now();
        end if;
        new.rejection_reason := nullif(trim(coalesce(new.rejection_reason, '')), '');
      else
        new.status := 'pending';
        new.approved_by := null;
        new.approved_at := null;
        new.rejection_reason := null;
      end if;
      return new;
    end if;

    -- Engineer path: only own pending or rejected entries may be edited
    if old.created_by is distinct from v_uid then
      raise exception 'Engineers can only edit their own cost entries.';
    end if;

    if old.status not in ('pending', 'rejected') then
      raise exception 'Approved cost entries cannot be edited or deleted by engineers.';
    end if;

    if new.status is distinct from old.status then
      raise exception 'Only the project manager can change cost approval status.';
    end if;

    if new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.rejection_reason is distinct from old.rejection_reason then
      raise exception 'Engineers cannot modify approval metadata.';
    end if;

    -- Editing a rejected entry automatically sends it back to pending
    if old.status = 'rejected' then
      new.status := 'pending';
      new.approved_by := null;
      new.approved_at := null;
      new.rejection_reason := null;
    end if;

    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_cost_entry_approval on public.cost_entries;
create trigger trg_guard_cost_entry_approval
  before insert or update on public.cost_entries
  for each row
  execute function public.guard_cost_entry_approval();

-- ============================================================================
-- 3. RLS POLICIES ENFORCING COST APPROVAL PERMISSIONS
-- ============================================================================

alter table public.cost_entries enable row level security;

drop policy if exists "Managers full access on cost_entries" on public.cost_entries;
create policy "Managers full access on cost_entries"
  on public.cost_entries
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned cost_entries" on public.cost_entries;
create policy "Engineers can read assigned cost_entries"
  on public.cost_entries
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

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
    and status = 'pending'
    and approved_by is null
    and approved_at is null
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
    and status in ('pending', 'rejected')
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
    and public.current_user_has_perm('can_manage_costs')
    and status = 'pending'
    and approved_by is null
    and approved_at is null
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
    and status in ('pending', 'rejected')
  );

-- ============================================================================
-- 4. BUDGET ALERTS (80% & 100%) BASED ONLY ON APPROVED COSTS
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

create or replace function public.trg_cost_entries_budget_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'approved' then
      perform public.evaluate_site_budget_alerts(new.site_id);
    end if;
  elsif tg_op = 'UPDATE' then
    if new.site_id is distinct from old.site_id then
      if old.status = 'approved' then
        perform public.evaluate_site_budget_alerts(old.site_id);
      end if;
      if new.status = 'approved' then
        perform public.evaluate_site_budget_alerts(new.site_id);
      end if;
    elsif new.status is distinct from old.status
       or (new.status = 'approved' and new.amount is distinct from old.amount) then
      perform public.evaluate_site_budget_alerts(new.site_id);
    end if;
  elsif tg_op = 'DELETE' then
    if old.status = 'approved' then
      perform public.evaluate_site_budget_alerts(old.site_id);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_check_cost_entry_budget on public.cost_entries;
create trigger trg_check_cost_entry_budget
  after insert or update or delete on public.cost_entries
  for each row
  execute function public.trg_cost_entries_budget_check();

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

drop trigger if exists trg_check_site_budget_update on public.sites;
create trigger trg_check_site_budget_update
  after update of budget on public.sites
  for each row
  execute function public.trg_sites_budget_updated();

-- ============================================================================
-- 5. GROUPED MANAGER NOTIFICATIONS + ENGINEER APPROVAL/REJECTION ALERTS
-- ============================================================================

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

  -- Case 1: Engineer submitted a pending entry (or edited a rejected entry back to pending)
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

  -- Case 2: Manager approved or rejected an engineer's entry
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

drop trigger if exists trg_notify_cost_entry_approval on public.cost_entries;
create trigger trg_notify_cost_entry_approval
  after insert or update on public.cost_entries
  for each row
  execute function public.notify_cost_entry_approval();

commit;
