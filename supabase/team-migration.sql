-- SiteSync BIM: Team Management Migration
-- Run this script in the Supabase SQL Editor if you already ran schema.sql earlier.

-- 1. Store email on public.profiles so managers can view user emails on /team
alter table public.profiles
  add column if not exists email text not null default '';

update public.profiles p
   set email = coalesce(u.email, '')
  from auth.users u
 where p.id = u.id
   and (p.email is null or p.email = '');

-- 2. Keep profiles.email synced on new signups
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := coalesce(new.raw_user_meta_data ->> 'role', 'engineer');
  if v_role not in ('manager', 'engineer') then
    v_role := 'engineer';
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1),
    'User'
  );

  insert into public.profiles (id, full_name, email, role)
  values (new.id, v_full_name, coalesce(new.email, ''), v_role)
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

-- 3. Tighten profiles RLS:
--    - Managers can read all profiles and update assigned_site_id / role
--    - Engineers can only read their own profile
drop policy if exists "Engineers can read assigned site profiles" on public.profiles;

drop policy if exists "Managers full access on profiles" on public.profiles;
create policy "Managers full access on profiles"
  on public.profiles
  for all
  to authenticated
  using (public.current_user_role() = 'manager')
  with check (public.current_user_role() = 'manager');

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());
