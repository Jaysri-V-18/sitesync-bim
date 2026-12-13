-- SiteSync BIM: Idempotent Demo Seed Data
-- Run this script in the Supabase SQL Editor AFTER running:
--   1. supabase/schema.sql
--   2. supabase/team-migration.sql
--   3. supabase/issues-migration.sql
--   4. supabase/reports-notifications-migration.sql
--
-- Safe to run multiple times: all inserts use deterministic UUIDs with ON CONFLICT DO NOTHING
-- (and never insert into auth.users directly).
-- Tip: Sign up a manager account in the app first, then run (or re-run) this script so
--      sample updates, daily reports, and issues attach to your profile.

-- ============================================================================
-- 1. SEED SITES (4 realistic projects)
-- ============================================================================

insert into public.sites (
  id,
  name,
  location,
  client,
  start_date,
  end_date,
  status,
  progress_percent,
  ifc_file_url,
  created_at
)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Chennai Metro Tower',
    'Guindy, Chennai, TN',
    'Chennai Metro Rail Corp',
    '2025-02-10',
    '2026-11-30',
    'active',
    68,
    null,
    now() - interval '90 days'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Bengaluru Tech Park',
    'Outer Ring Road, Bengaluru, KA',
    'Deccan Innovation Estates',
    '2025-06-01',
    '2027-04-15',
    'active',
    44,
    null,
    now() - interval '75 days'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Hyderabad Bridge',
    'Durgam Cheruvu Corridor, Hyderabad, TS',
    'Telangana Highway Authority',
    '2024-09-15',
    '2026-08-20',
    'active',
    82,
    null,
    now() - interval '120 days'
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'Coimbatore Mall',
    'Avinashi Road, Coimbatore, TN',
    'Kovai Retail Ventures',
    '2026-01-12',
    '2027-10-30',
    'planning',
    15,
    null,
    now() - interval '30 days'
  )
on conflict (id) do nothing;

-- ============================================================================
-- 2. SEED PROGRESS HISTORY FOR CHARTS (6-week realistic progression)
-- ============================================================================

do $$
begin
  if to_regclass('public.progress_history') is not null then
    insert into public.progress_history (id, site_id, progress_percent, recorded_at)
    values
      -- Chennai Metro Tower (68%)
      ('22222222-1111-4111-8111-111111110101', '11111111-1111-4111-8111-111111111101', 34, now() - interval '35 days'),
      ('22222222-1111-4111-8111-111111110102', '11111111-1111-4111-8111-111111111101', 43, now() - interval '28 days'),
      ('22222222-1111-4111-8111-111111110103', '11111111-1111-4111-8111-111111111101', 51, now() - interval '21 days'),
      ('22222222-1111-4111-8111-111111110104', '11111111-1111-4111-8111-111111111101', 58, now() - interval '14 days'),
      ('22222222-1111-4111-8111-111111110105', '11111111-1111-4111-8111-111111111101', 63, now() - interval '7 days'),
      ('22222222-1111-4111-8111-111111110106', '11111111-1111-4111-8111-111111111101', 68, now() - interval '1 day'),
      -- Bengaluru Tech Park (44%)
      ('22222222-1111-4111-8111-111111110201', '11111111-1111-4111-8111-111111111102', 16, now() - interval '35 days'),
      ('22222222-1111-4111-8111-111111110202', '11111111-1111-4111-8111-111111111102', 22, now() - interval '28 days'),
      ('22222222-1111-4111-8111-111111110203', '11111111-1111-4111-8111-111111111102', 29, now() - interval '21 days'),
      ('22222222-1111-4111-8111-111111110204', '11111111-1111-4111-8111-111111111102', 35, now() - interval '14 days'),
      ('22222222-1111-4111-8111-111111110205', '11111111-1111-4111-8111-111111111102', 40, now() - interval '7 days'),
      ('22222222-1111-4111-8111-111111110206', '11111111-1111-4111-8111-111111111102', 44, now() - interval '1 day'),
      -- Hyderabad Bridge (82%)
      ('22222222-1111-4111-8111-111111110301', '11111111-1111-4111-8111-111111111103', 55, now() - interval '35 days'),
      ('22222222-1111-4111-8111-111111110302', '11111111-1111-4111-8111-111111111103', 62, now() - interval '28 days'),
      ('22222222-1111-4111-8111-111111110303', '11111111-1111-4111-8111-111111111103', 68, now() - interval '21 days'),
      ('22222222-1111-4111-8111-111111110304', '11111111-1111-4111-8111-111111111103', 74, now() - interval '14 days'),
      ('22222222-1111-4111-8111-111111110305', '11111111-1111-4111-8111-111111111103', 78, now() - interval '7 days'),
      ('22222222-1111-4111-8111-111111110306', '11111111-1111-4111-8111-111111111103', 82, now() - interval '1 day'),
      -- Coimbatore Mall (15%)
      ('22222222-1111-4111-8111-111111110401', '11111111-1111-4111-8111-111111111104', 2, now() - interval '28 days'),
      ('22222222-1111-4111-8111-111111110402', '11111111-1111-4111-8111-111111111104', 5, now() - interval '21 days'),
      ('22222222-1111-4111-8111-111111110403', '11111111-1111-4111-8111-111111111104', 8, now() - interval '14 days'),
      ('22222222-1111-4111-8111-111111110404', '11111111-1111-4111-8111-111111111104', 12, now() - interval '7 days'),
      ('22222222-1111-4111-8111-111111110405', '11111111-1111-4111-8111-111111111104', 15, now() - interval '1 day')
    on conflict (id) do nothing;
  end if;
end;
$$;

-- ============================================================================
-- 3. SEED SITE UPDATES, DAILY REPORTS & ISSUES (attached to first registered profile)
-- ============================================================================

do $$
declare
  v_actor_id uuid;
  v_has_report_data boolean;
  v_has_resolved_at boolean;
begin
  select id
    into v_actor_id
    from public.profiles
   order by case when role = 'manager' then 0 else 1 end, created_at asc
   limit 1;

  if v_actor_id is null then
    raise notice 'Seeded 4 sites & progress history. Sign up a user in the app and re-run seed.sql to populate updates, daily reports, and issues.';
    return;
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_updates' and column_name = 'report_data'
  ) into v_has_report_data;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'issues' and column_name = 'resolved_at'
  ) into v_has_resolved_at;

  insert into public.site_updates (
    id,
    site_id,
    author_id,
    type,
    title,
    description,
    file_url,
    created_at
  )
  values
    (
      '22222222-2222-4222-8222-222222222201',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'photo',
      'Level 12 Core Shear Wall Pour Completed',
      'Concrete pour for Grid C3-C7 completed ahead of afternoon shift; slump test passed at 110mm.',
      null,
      now() - interval '2 hours'
    ),
    (
      '22222222-2222-4222-8222-222222222202',
      '11111111-1111-4111-8111-111111111103',
      v_actor_id,
      'report',
      'Daily Site Report — Span S4 Grouting',
      '46 workers on site (Clear / Sunny). Span S4 post-tensioning duct grouting verified at 100% pressure hold with zero bleed.',
      null,
      now() - interval '5 hours'
    ),
    (
      '22222222-2222-4222-8222-222222222203',
      '11111111-1111-4111-8111-111111111102',
      v_actor_id,
      'photo',
      'Tower B Curtain Wall Bracket Installation',
      'Anchor channels mounted along East elevation floors 4 through 6.',
      null,
      now() - interval '14 hours'
    ),
    (
      '22222222-2222-4222-8222-222222222204',
      '11111111-1111-4111-8111-111111111104',
      v_actor_id,
      'document',
      'Geotechnical Borehole Log Rev C',
      'Updated rock socket bearing capacity report submitted for basement retaining wall design.',
      null,
      now() - interval '2 days'
    ),
    (
      '22222222-2222-4222-8222-222222222205',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'report',
      'Daily Site Report — MEP Riser Shaft Check',
      '58 workers on site (Partly Cloudy). Laser plumb check across levels 5 to 11 matches IFC structural openings.',
      null,
      now() - interval '2 days'
    ),
    (
      '22222222-2222-4222-8222-222222222206',
      '11111111-1111-4111-8111-111111111102',
      v_actor_id,
      'report',
      'Daily Site Report — Facade Mullion Alignment',
      '39 workers on site (Clear / Sunny). Installed 24 unitized curtain wall brackets on North Tower.',
      null,
      now() - interval '3 days'
    ),
    (
      '22222222-2222-4222-8222-222222222207',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'report',
      'Daily Site Report — Level 11 Slab Curing',
      '64 workers on site (High Heat). Applied membrane curing compound and stripped perimeter edge forms.',
      null,
      now() - interval '4 days'
    ),
    (
      '22222222-2222-4222-8222-222222222208',
      '11111111-1111-4111-8111-111111111104',
      v_actor_id,
      'report',
      'Daily Site Report — Piling Rig Calibration',
      '18 workers on site (Light Rain). Completed load cell check on rotary piling rig #2.',
      null,
      now() - interval '5 days'
    )
  on conflict (id) do nothing;

  if v_has_report_data then
    update public.site_updates
    set report_data = jsonb_build_object(
      'report_date', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD'),
      'weather', case id
        when '22222222-2222-4222-8222-222222222202' then 'Clear / Sunny'
        when '22222222-2222-4222-8222-222222222205' then 'Partly Cloudy'
        when '22222222-2222-4222-8222-222222222206' then 'Clear / Sunny'
        when '22222222-2222-4222-8222-222222222207' then 'High Heat'
        else 'Light Rain'
      end,
      'workers_count', case id
        when '22222222-2222-4222-8222-222222222202' then 46
        when '22222222-2222-4222-8222-222222222205' then 58
        when '22222222-2222-4222-8222-222222222206' then 39
        when '22222222-2222-4222-8222-222222222207' then 64
        else 18
      end,
      'work_completed', coalesce(description, title),
      'materials_used', case id
        when '22222222-2222-4222-8222-222222222202' then '18 bags non-shrink PT grout, HDPE couplers'
        when '22222222-2222-4222-8222-222222222205' then 'Galvanized Unistrut channels, anchor fasteners'
        when '22222222-2222-4222-8222-222222222206' then '24 extruded aluminum bracket assemblies, Hilti anchors'
        when '22222222-2222-4222-8222-222222222207' then '420 L water-based curing compound, Hessian cloth'
        else 'Bentonite slurry additives, tremie pipe seals'
      end,
      'delays_problems', case id
        when '22222222-2222-4222-8222-222222222208' then '90-minute afternoon rain pause; dewatering pump active'
        else 'None reported'
      end
    )
    where id in (
      '22222222-2222-4222-8222-222222222202',
      '22222222-2222-4222-8222-222222222205',
      '22222222-2222-4222-8222-222222222206',
      '22222222-2222-4222-8222-222222222207',
      '22222222-2222-4222-8222-222222222208'
    )
      and report_data is null;
  end if;

  insert into public.issues (
    id,
    site_id,
    created_by,
    title,
    description,
    severity,
    status,
    ifc_element_id,
    created_at
  )
  values
    (
      '33333333-3333-4333-8333-333333333301',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'HVAC Duct Clash with Transfer Beam B-14',
      'Chilled water supply trunk intersects structural transfer beam soffit at Level 8 Grid D4.',
      'critical',
      'open',
      null,
      now() - interval '1 hour'
    ),
    (
      '33333333-3333-4333-8333-333333333302',
      '11111111-1111-4111-8111-111111111103',
      v_actor_id,
      'Pier Cap P-07 Rebar Cover Tolerance',
      'East face stirrup spacing requires 15mm adjustment before formwork closure.',
      'critical',
      'in_progress',
      null,
      now() - interval '4 hours'
    ),
    (
      '33333333-3333-4333-8333-333333333303',
      '11111111-1111-4111-8111-111111111102',
      v_actor_id,
      'Basement Waterproofing Membrane Seam Tear',
      'Minor puncture observed near sump pit S2 during backfill prep; patch repair scheduled.',
      'high',
      'open',
      null,
      now() - interval '9 hours'
    ),
    (
      '33333333-3333-4333-8333-333333333304',
      '11111111-1111-4111-8111-111111111102',
      v_actor_id,
      'Tower Crane Tie-In Anchor Bolt Torque Log',
      'Torque calibration certificate pending upload for level 7 collar.',
      'medium',
      'open',
      null,
      now() - interval '1 day'
    ),
    (
      '33333333-3333-4333-8333-333333333305',
      '11111111-1111-4111-8111-111111111104',
      v_actor_id,
      'Perimeter Shoring Dewatering Pump Switch',
      'Float switch replacement requested on North trench standby pump.',
      'low',
      'open',
      null,
      now() - interval '2 days'
    ),
    (
      '33333333-3333-4333-8333-333333333306',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'Escalator Pit Edge Protection Handrail',
      'Temporary guardrail post re-anchored and signed off by safety officer.',
      'medium',
      'resolved',
      null,
      now() - interval '5 days'
    ),
    (
      '33333333-3333-4333-8333-333333333307',
      '11111111-1111-4111-8111-111111111103',
      v_actor_id,
      'Abutment Expansion Joint Sealant Spec',
      'Approved elastomeric joint profile delivered and verified.',
      'high',
      'resolved',
      null,
      now() - interval '11 days'
    ),
    (
      '33333333-3333-4333-8333-333333333308',
      '11111111-1111-4111-8111-111111111102',
      v_actor_id,
      'Fire Shaft Sleeve Penetration Grouting',
      'Core sleeves grouted with intumescent mortar across levels 1-3.',
      'low',
      'resolved',
      null,
      now() - interval '16 days'
    ),
    (
      '33333333-3333-4333-8333-333333333309',
      '11111111-1111-4111-8111-111111111101',
      v_actor_id,
      'Basement Sump Telemetry Sensor Wiring',
      'Low-voltage conduit re-terminated and tested with BMS panel.',
      'medium',
      'resolved',
      null,
      now() - interval '22 days'
    )
  on conflict (id) do nothing;

  if v_has_resolved_at then
    update public.issues
    set resolved_at = created_at + interval '2 days'
    where id in (
      '33333333-3333-4333-8333-333333333306',
      '33333333-3333-4333-8333-333333333307',
      '33333333-3333-4333-8333-333333333308',
      '33333333-3333-4333-8333-333333333309'
    )
      and status = 'resolved'
      and resolved_at is null;
  end if;
end;
$$;
