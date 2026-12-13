-- SiteSync BIM: Reporting, Progress History & Real-time Notifications Migration
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).

-- ============================================================================
-- 1. ADD STRUCTURED REPORT DATA & ISSUE RESOLUTION TIMESTAMP
-- ============================================================================

alter table public.site_updates
  add column if not exists report_data jsonb;

alter table public.issues
  add column if not exists resolved_at timestamptz;

update public.issues
set resolved_at = coalesce(resolved_at, created_at)
where status = 'resolved'
  and resolved_at is null;

create or replace function public.handle_issue_resolved_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'resolved' and (tg_op = 'INSERT' or old.status is distinct from 'resolved') then
    new.resolved_at := coalesce(new.resolved_at, now());
  elsif new.status <> 'resolved' then
    new.resolved_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_issue_resolved_at on public.issues;
create trigger trg_issue_resolved_at
  before insert or update of status on public.issues
  for each row
  execute function public.handle_issue_resolved_at();

-- ============================================================================
-- 2. PROGRESS HISTORY TABLE & AUTOMATIC TRACKING TRIGGER
-- ============================================================================

create table if not exists public.progress_history (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  progress_percent integer not null check (progress_percent >= 0 and progress_percent <= 100),
  recorded_at timestamptz not null default now(),
  recorded_by uuid references public.profiles (id) on delete set null
);

create index if not exists idx_progress_history_site_date
  on public.progress_history (site_id, recorded_at desc);

alter table public.progress_history enable row level security;

drop policy if exists "Managers full access on progress_history" on public.progress_history;
create policy "Managers full access on progress_history"
  on public.progress_history
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned progress_history" on public.progress_history;
create policy "Engineers can read assigned progress_history"
  on public.progress_history
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can insert assigned progress_history" on public.progress_history;
create policy "Engineers can insert assigned progress_history"
  on public.progress_history
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

create or replace function public.record_site_progress_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.progress_percent is distinct from old.progress_percent then
    insert into public.progress_history (site_id, progress_percent, recorded_at, recorded_by)
    values (new.id, new.progress_percent, now(), auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_record_site_progress_history on public.sites;
create trigger trg_record_site_progress_history
  after insert or update of progress_percent on public.sites
  for each row
  execute function public.record_site_progress_history();

-- ============================================================================
-- 3. SEED PROGRESS HISTORY FOR SAMPLE SITES (SO CHARTS ARE POPULATED)
-- ============================================================================

insert into public.progress_history (id, site_id, progress_percent, recorded_at)
select
  seed.id,
  seed.site_id,
  seed.progress_percent,
  seed.recorded_at
from (
  values
    -- Chennai Metro Tower (progress: 68%)
    ('22222222-1111-4111-8111-111111110101'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 34, now() - interval '35 days'),
    ('22222222-1111-4111-8111-111111110102'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 43, now() - interval '28 days'),
    ('22222222-1111-4111-8111-111111110103'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 51, now() - interval '21 days'),
    ('22222222-1111-4111-8111-111111110104'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 58, now() - interval '14 days'),
    ('22222222-1111-4111-8111-111111110105'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 63, now() - interval '7 days'),
    ('22222222-1111-4111-8111-111111110106'::uuid, '11111111-1111-4111-8111-111111111101'::uuid, 68, now() - interval '1 day'),
    -- Bengaluru Tech Park (progress: 44%)
    ('22222222-1111-4111-8111-111111110201'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 16, now() - interval '35 days'),
    ('22222222-1111-4111-8111-111111110202'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 22, now() - interval '28 days'),
    ('22222222-1111-4111-8111-111111110203'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 29, now() - interval '21 days'),
    ('22222222-1111-4111-8111-111111110204'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 35, now() - interval '14 days'),
    ('22222222-1111-4111-8111-111111110205'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 40, now() - interval '7 days'),
    ('22222222-1111-4111-8111-111111110206'::uuid, '11111111-1111-4111-8111-111111111102'::uuid, 44, now() - interval '1 day'),
    -- Hyderabad Bridge (progress: 82%)
    ('22222222-1111-4111-8111-111111110301'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 55, now() - interval '35 days'),
    ('22222222-1111-4111-8111-111111110302'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 62, now() - interval '28 days'),
    ('22222222-1111-4111-8111-111111110303'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 68, now() - interval '21 days'),
    ('22222222-1111-4111-8111-111111110304'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 74, now() - interval '14 days'),
    ('22222222-1111-4111-8111-111111110305'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 78, now() - interval '7 days'),
    ('22222222-1111-4111-8111-111111110306'::uuid, '11111111-1111-4111-8111-111111111103'::uuid, 82, now() - interval '1 day'),
    -- Coimbatore Mall (progress: 15%)
    ('22222222-1111-4111-8111-111111110401'::uuid, '11111111-1111-4111-8111-111111111104'::uuid, 2, now() - interval '28 days'),
    ('22222222-1111-4111-8111-111111110402'::uuid, '11111111-1111-4111-8111-111111111104'::uuid, 5, now() - interval '21 days'),
    ('22222222-1111-4111-8111-111111110403'::uuid, '11111111-1111-4111-8111-111111111104'::uuid, 8, now() - interval '14 days'),
    ('22222222-1111-4111-8111-111111110404'::uuid, '11111111-1111-4111-8111-111111111104'::uuid, 12, now() - interval '7 days'),
    ('22222222-1111-4111-8111-111111110405'::uuid, '11111111-1111-4111-8111-111111111104'::uuid, 15, now() - interval '1 day')
) as seed (id, site_id, progress_percent, recorded_at)
where exists (
  select 1 from public.sites s where s.id = seed.site_id
)
on conflict (id) do nothing;

-- ============================================================================
-- 4. IN-APP NOTIFICATIONS TABLE & RLS POLICIES
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id, is_read);

alter table public.notifications enable row level security;

drop policy if exists "Users can read own notifications" on public.notifications;
create policy "Users can read own notifications"
  on public.notifications
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- 5. NOTIFICATION TRIGGERS (CRITICAL ISSUES, DAILY REPORTS, STATUS CHANGES)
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
  where p.role = 'manager';

  return new;
end;
$$;

drop trigger if exists trg_notify_critical_issue on public.issues;
create trigger trg_notify_critical_issue
  after insert on public.issues
  for each row
  execute function public.notify_managers_on_critical_issue();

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

drop trigger if exists trg_notify_daily_report on public.site_updates;
create trigger trg_notify_daily_report
  after insert on public.site_updates
  for each row
  execute function public.notify_managers_on_daily_report();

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

drop trigger if exists trg_notify_issue_status on public.issues;
create trigger trg_notify_issue_status
  after update of status on public.issues
  for each row
  execute function public.notify_engineers_on_issue_status();

-- ============================================================================
-- 6. ENABLE SUPABASE REALTIME ON NOTIFICATIONS
-- ============================================================================

alter table public.notifications replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
