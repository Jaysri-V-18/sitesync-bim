-- SiteSync BIM: Issues BIM & Photo Migration
-- Run this script in the Supabase SQL Editor if you already ran schema.sql earlier.

-- 1. Add optional photo_url column on public.issues (stored in 'site-files' bucket)
alter table public.issues
  add column if not exists photo_url text;

-- 2. Ensure RLS policies allow both managers and assigned site engineers
--    to create issues and update issue statuses for their site.
alter table public.issues enable row level security;

drop policy if exists "Managers full access on issues" on public.issues;
create policy "Managers full access on issues"
  on public.issues
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Engineers can read assigned issues" on public.issues;
create policy "Engineers can read assigned issues"
  on public.issues
  for select
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );

drop policy if exists "Engineers can insert assigned issues" on public.issues;
create policy "Engineers can insert assigned issues"
  on public.issues
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
    and created_by = auth.uid()
  );

drop policy if exists "Engineers can update assigned issues" on public.issues;
create policy "Engineers can update assigned issues"
  on public.issues
  for update
  to authenticated
  using (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  )
  with check (
    public.current_user_role() = 'engineer'
    and site_id = public.current_user_site_id()
  );
