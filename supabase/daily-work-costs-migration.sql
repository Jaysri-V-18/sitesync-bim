-- SiteSync BIM: Daily Work Logging & Cost Tracking Migration
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run multiple times (idempotent).

-- ============================================================================
-- 1. ADD BUDGET & ALERT FLAGS TO SITES
-- ============================================================================

alter table public.sites
  add column if not exists budget numeric(14, 2) not null default 0
    check (budget >= 0);

alter table public.sites
  add column if not exists budget_alert_80_sent boolean not null default false;

alter table public.sites
  add column if not exists budget_alert_100_sent boolean not null default false;

-- ============================================================================
-- 2. CREATE DAILY_TASKS & COST_ENTRIES TABLES
-- ============================================================================

create table if not exists public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  work_date date not null default current_date,
  task_title text not null,
  description text,
  quantity numeric(12, 2),
  unit text,
  status text not null default 'completed'
    check (status in ('completed', 'in_progress')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_daily_tasks_site_date
  on public.daily_tasks (site_id, work_date desc, created_at desc);

create table if not exists public.cost_entries (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  work_date date not null default current_date,
  category text not null
    check (category in ('labour', 'material', 'equipment', 'subcontractor', 'other')),
  description text not null,
  amount numeric(14, 2) not null check (amount >= 0),
  quantity numeric(12, 2),
  unit text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_cost_entries_site_date
  on public.cost_entries (site_id, work_date desc, created_at desc);

-- ============================================================================
-- 3. ROW LEVEL SECURITY POLICIES
-- ============================================================================

alter table public.daily_tasks enable row level security;
alter table public.cost_entries enable row level security;

-- ---- daily_tasks ----
drop policy if exists "Managers full access on daily_tasks" on public.daily_tasks;
create policy "Managers full access on daily_tasks"
  on public.daily_tasks
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can read assigned daily_tasks"
  on public.daily_tasks
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can insert own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can insert own assigned daily_tasks"
  on public.daily_tasks
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can update own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can update own assigned daily_tasks"
  on public.daily_tasks
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can delete own assigned daily_tasks" on public.daily_tasks;
create policy "Engineers can delete own assigned daily_tasks"
  on public.daily_tasks
  for delete
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

-- ---- cost_entries ----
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
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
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
  );

-- ============================================================================
-- 4. BUDGET THRESHOLD NOTIFICATIONS (80% & 100%, ONCE PER THRESHOLD)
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

  -- If manager raised the budget back below a threshold, allow future alerts again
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
-- 5. SAMPLE DEMO BUDGETS, DAILY TASKS & COST ENTRIES (IDEMPOTENT)
-- ============================================================================

update public.sites
set budget = case id
  when '11111111-1111-4111-8111-111111111101' then 8500000
  when '11111111-1111-4111-8111-111111111102' then 12000000
  when '11111111-1111-4111-8111-111111111103' then 15000000
  when '11111111-1111-4111-8111-111111111104' then 6000000
  else budget
end
where id in (
  '11111111-1111-4111-8111-111111111101',
  '11111111-1111-4111-8111-111111111102',
  '11111111-1111-4111-8111-111111111103',
  '11111111-1111-4111-8111-111111111104'
)
  and budget = 0;

do $$
declare
  v_actor_id uuid;
begin
  select id
    into v_actor_id
    from public.profiles
   order by case when role = 'manager' then 0 else 1 end, created_at asc
   limit 1;

  if v_actor_id is null then
    raise notice 'Created daily_tasks & cost_entries tables. Sign up a user first and re-run this script to populate sample tasks and costs.';
    return;
  end if;

  insert into public.daily_tasks (
    id, site_id, work_date, task_title, description, quantity, unit, status, created_by
  )
  values
    (
      '44444444-4444-4444-8444-444444444401',
      '11111111-1111-4111-8111-111111111101',
      current_date,
      'Level 12 shear wall concrete pouring',
      'Completed M40 pump pour along Grid C3–C7 with needle vibration.',
      42.5, 'm³', 'completed', v_actor_id
    ),
    (
      '44444444-4444-4444-8444-444444444402',
      '11111111-1111-4111-8111-111111111101',
      current_date,
      'Electrical conduit rough-in on Level 10',
      'Conduit sleeves and junction boxes mounted across east wing.',
      180, 'm', 'in_progress', v_actor_id
    ),
    (
      '44444444-4444-4444-8444-444444444403',
      '11111111-1111-4111-8111-111111111101',
      current_date - 1,
      'Level 12 column rebar tying',
      'Fe550D vertical bars and stirrups inspected prior to shuttering.',
      6.4, 'MT', 'completed', v_actor_id
    ),
    (
      '44444444-4444-4444-8444-444444444404',
      '11111111-1111-4111-8111-111111111101',
      current_date - 3,
      'Level 11 slab formwork de-shuttering',
      'Props safely removed after 7-day cube strength test.',
      410, 'sq.m', 'completed', v_actor_id
    ),
    (
      '44444444-4444-4444-8444-444444444405',
      '11111111-1111-4111-8111-111111111102',
      current_date,
      'Tower B curtain wall bracket fixing',
      'Laser-leveled cast-in channel anchors across floor 5.',
      32, 'nos', 'completed', v_actor_id
    ),
    (
      '44444444-4444-4444-8444-444444444406',
      '11111111-1111-4111-8111-111111111103',
      current_date - 1,
      'Span S4 tendon stressing & grouting',
      'Completed post-tensioning jacking to target elongation.',
      16, 'tendons', 'completed', v_actor_id
    )
  on conflict (id) do nothing;

  insert into public.cost_entries (
    id, site_id, work_date, category, description, amount, quantity, unit, created_by
  )
  values
    (
      '55555555-5555-4555-8555-555555555501',
      '11111111-1111-4111-8111-111111111101',
      current_date,
      'material',
      'M40 Ready-Mix Concrete supply (Batch 14)',
      340000, 42.5, 'm³', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555502',
      '11111111-1111-4111-8111-111111111101',
      current_date,
      'labour',
      'Concreting & rebar gang daily wages (62 workers)',
      98500, 62, 'shifts', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555503',
      '11111111-1111-4111-8111-111111111101',
      current_date - 1,
      'material',
      'TMT Fe550D reinforcement steel delivery',
      1420000, 20, 'MT', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555504',
      '11111111-1111-4111-8111-111111111101',
      current_date - 2,
      'equipment',
      'Tower crane & concrete boom pump weekly hire',
      485000, 1, 'week', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555505',
      '11111111-1111-4111-8111-111111111101',
      current_date - 4,
      'subcontractor',
      'MEP riser & fire-fighting first-fix milestone',
      1850000, 1, 'lot', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555506',
      '11111111-1111-4111-8111-111111111101',
      current_date - 6,
      'other',
      'Third-party NABL concrete cube & rebar testing',
      45000, 12, 'tests', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555507',
      '11111111-1111-4111-8111-111111111102',
      current_date,
      'subcontractor',
      'Unitized facade glazing advance billing',
      2450000, 1, 'lot', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555508',
      '11111111-1111-4111-8111-111111111102',
      current_date - 3,
      'labour',
      'Structural masonry & MEP crew payroll',
      820000, 1, 'week', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555509',
      '11111111-1111-4111-8111-111111111103',
      current_date - 2,
      'material',
      'High-tensile prestressing strands & anchorages',
      5400000, 35, 'MT', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555510',
      '11111111-1111-4111-8111-111111111103',
      current_date - 5,
      'equipment',
      'Launching girder & heavy crane rental',
      3800000, 1, 'month', v_actor_id
    ),
    (
      '55555555-5555-4555-8555-555555555511',
      '11111111-1111-4111-8111-111111111104',
      current_date - 1,
      'equipment',
      'Rotary piling rig mobilization & borehole tests',
      780000, 1, 'lot', v_actor_id
    )
  on conflict (id) do nothing;
end;
$$;
