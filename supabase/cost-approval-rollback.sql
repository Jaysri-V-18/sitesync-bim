-- SiteSync BIM: Rollback for Cost Entry Manager Approval Workflow
-- Run this script in the Supabase SQL Editor only if you want to undo
-- supabase/cost-approval-migration.sql and restore the previous cost_entries behavior.

begin;

-- ============================================================================
-- 1. DROP COST APPROVAL TRIGGERS & FUNCTIONS
-- ============================================================================

drop trigger if exists trg_guard_cost_entry_approval on public.cost_entries;
drop function if exists public.guard_cost_entry_approval();

drop trigger if exists trg_notify_cost_entry_approval on public.cost_entries;
drop function if exists public.notify_cost_entry_approval();

-- ============================================================================
-- 2. RESTORE PREVIOUS RLS POLICIES ON COST_ENTRIES
-- ============================================================================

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

-- ============================================================================
-- 3. RESTORE BUDGET ALERT FUNCTIONS (ALL COST_ENTRIES)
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
   where site_id = p_site_id;

  v_pct := (v_spent / v_budget) * 100;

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
    perform public.evaluate_site_budget_alerts(new.site_id);
  elsif tg_op = 'UPDATE' then
    if new.site_id is distinct from old.site_id then
      perform public.evaluate_site_budget_alerts(old.site_id);
      perform public.evaluate_site_budget_alerts(new.site_id);
    elsif new.amount is distinct from old.amount then
      perform public.evaluate_site_budget_alerts(new.site_id);
    end if;
  elsif tg_op = 'DELETE' then
    perform public.evaluate_site_budget_alerts(old.site_id);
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
   where site_id = new.id;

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
-- 4. DROP INDEX & APPROVAL COLUMNS
-- ============================================================================

drop index if exists public.idx_cost_entries_status_site_date;

alter table public.cost_entries
  drop column if exists rejection_reason,
  drop column if exists approved_at,
  drop column if exists approved_by,
  drop column if exists status;

commit;
