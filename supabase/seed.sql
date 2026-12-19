-- SiteSync BIM: Realistic, Idempotent Demo Data Seed
-- Run this script in the Supabase SQL Editor AFTER running:
--   1. supabase/schema.sql
--   2. supabase/team-migration.sql
--   3. supabase/issues-migration.sql
--   4. supabase/reports-notifications-migration.sql
--   5. supabase/daily-work-costs-migration.sql
--   6. supabase/permissions-migration.sql
--
-- Also ensure at least one manager profile exists in public.profiles (role = 'manager').
-- Safe to run multiple times: deletes only previous demo rows (is_demo = true and
-- legacy seed IDs) without touching any data created manually in the app, and
-- temporarily disables notification/budget/progress triggers so no alerts flood.

begin;

-- ============================================================================
-- 1. ADD IDEMPOTENT DEMO MARKER COLUMN TO CHILD TABLES
-- ============================================================================

alter table public.progress_history
  add column if not exists is_demo boolean not null default false;

alter table public.daily_tasks
  add column if not exists is_demo boolean not null default false;

alter table public.cost_entries
  add column if not exists is_demo boolean not null default false;

alter table public.issues
  add column if not exists is_demo boolean not null default false;

alter table public.site_updates
  add column if not exists is_demo boolean not null default false;

-- ============================================================================
-- 2. SEED / REFRESH DEMO DATA WITHOUT TRIGGERING NOTIFICATION FLOODS
-- ============================================================================

do $$
declare
  v_manager_id uuid;
  v_submitter_id uuid;
  v_has_cost_status boolean;
  v_run_started_at timestamptz := clock_timestamp();
  v_site_chennai uuid := '11111111-1111-4111-8111-111111111101';
  v_site_bengaluru uuid := '11111111-1111-4111-8111-111111111102';
  v_site_hyderabad uuid := '11111111-1111-4111-8111-111111111103';
  v_site_coimbatore uuid := '11111111-1111-4111-8111-111111111104';

  -- Specific triggers to pause during bulk demo seeding
  v_trigger_list text[][] := array[
    array['sites', 'trg_record_site_progress_history'],
    array['sites', 'trg_check_site_budget_update'],
    array['issues', 'trg_notify_critical_issue'],
    array['issues', 'trg_notify_issue_status'],
    array['site_updates', 'trg_notify_daily_report'],
    array['cost_entries', 'trg_check_cost_entry_budget'],
    array['cost_entries', 'trg_guard_cost_entry_approval'],
    array['cost_entries', 'trg_notify_cost_entry_approval']
  ];
  v_pair text[];
begin
  -- Find the existing manager profile (do NOT insert into auth.users)
  select id
    into v_manager_id
    from public.profiles
   where role = 'manager'
   order by created_at asc
   limit 1;

  if v_manager_id is null then
    raise exception 'No manager profile found in public.profiles (role = ''manager''). Promote or create your manager profile first, then re-run supabase/seed.sql.';
  end if;

  -- Prefer an existing engineer as submitter for pending/rejected demo costs
  select coalesce(
    (select id from public.profiles where role = 'engineer' order by created_at asc limit 1),
    v_manager_id
  ) into v_submitter_id;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'cost_entries'
      and column_name = 'status'
  ) into v_has_cost_status;

  -- Pause notification, progress-history, and budget-alert triggers if present
  foreach v_pair slice 1 in array v_trigger_list loop
    if exists (
      select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = v_pair[1]
        and t.tgname = v_pair[2]
        and not t.tgisinternal
    ) then
      execute format('alter table public.%I disable trigger %I', v_pair[1], v_pair[2]);
    end if;
  end loop;

  -- --------------------------------------------------------------------------
  -- A. UPSERT THE 4 DEMO SITES (preserving ifc_file_url & manual child data)
  --    Chennai Metro Tower:  68% progress, ₹1.20 Cr budget, 83.5% spent (>80%)
  --    Bengaluru Tech Park:  44% progress, ₹2.50 Cr budget, 52.0% spent
  --    Hyderabad Bridge:     82% progress, ₹3.00 Cr budget, 72.0% spent
  --    Coimbatore Mall:      31% progress, ₹1.60 Cr budget, 32.0% spent
  -- --------------------------------------------------------------------------
  insert into public.sites (
    id, name, location, client, start_date, end_date,
    status, progress_percent, budget, budget_alert_80_sent, budget_alert_100_sent,
    ifc_file_url, created_at
  )
  values
    (
      v_site_chennai,
      'Chennai Metro Tower',
      'Guindy, Chennai, TN',
      'Chennai Metro Rail Corp',
      '2025-02-10',
      '2026-11-30',
      'active',
      68,
      12000000.00,
      true,
      false,
      null,
      now() - interval '90 days'
    ),
    (
      v_site_bengaluru,
      'Bengaluru Tech Park',
      'Outer Ring Road, Bengaluru, KA',
      'Deccan Innovation Estates',
      '2025-06-01',
      '2027-04-15',
      'active',
      44,
      25000000.00,
      false,
      false,
      null,
      now() - interval '75 days'
    ),
    (
      v_site_hyderabad,
      'Hyderabad Bridge',
      'Durgam Cheruvu Corridor, Hyderabad, TS',
      'Telangana Highway Authority',
      '2024-09-15',
      '2026-08-20',
      'active',
      82,
      30000000.00,
      false,
      false,
      null,
      now() - interval '120 days'
    ),
    (
      v_site_coimbatore,
      'Coimbatore Mall',
      'Avinashi Road, Coimbatore, TN',
      'Kovai Retail Ventures',
      '2026-01-12',
      '2027-10-30',
      'active',
      31,
      16000000.00,
      false,
      false,
      null,
      now() - interval '45 days'
    )
  on conflict (id) do update set
    name = excluded.name,
    location = excluded.location,
    client = excluded.client,
    start_date = excluded.start_date,
    end_date = excluded.end_date,
    status = excluded.status,
    progress_percent = excluded.progress_percent,
    budget = excluded.budget,
    budget_alert_80_sent = excluded.budget_alert_80_sent,
    budget_alert_100_sent = excluded.budget_alert_100_sent;

  -- --------------------------------------------------------------------------
  -- B. REMOVE ONLY PREVIOUS DEMO ROWS (leave all manual app data untouched)
  -- --------------------------------------------------------------------------
  delete from public.progress_history
   where is_demo = true
      or id::text like '22222222-1111-4111-8111-11111111%';

  delete from public.daily_tasks
   where is_demo = true
      or id::text like '44444444-4444-4444-8444-44444444%';

  delete from public.cost_entries
   where is_demo = true
      or id::text like '55555555-5555-4555-8555-55555555%';

  delete from public.issues
   where is_demo = true
      or id::text like '33333333-3333-4333-8333-33333333%';

  delete from public.site_updates
   where is_demo = true
      or id::text like '22222222-2222-4222-8222-22222222%';

  -- --------------------------------------------------------------------------
  -- C. 6 WEEKS OF PROGRESS HISTORY (7 points per site)
  -- --------------------------------------------------------------------------
  insert into public.progress_history (site_id, progress_percent, recorded_at, recorded_by, is_demo)
  values
    -- Chennai Metro Tower (28% -> 68%)
    (v_site_chennai, 28, now() - interval '42 days', v_manager_id, true),
    (v_site_chennai, 35, now() - interval '35 days', v_manager_id, true),
    (v_site_chennai, 43, now() - interval '28 days', v_manager_id, true),
    (v_site_chennai, 51, now() - interval '21 days', v_manager_id, true),
    (v_site_chennai, 58, now() - interval '14 days', v_manager_id, true),
    (v_site_chennai, 63, now() - interval '7 days',  v_manager_id, true),
    (v_site_chennai, 68, now() - interval '1 day',   v_manager_id, true),
    -- Bengaluru Tech Park (12% -> 44%)
    (v_site_bengaluru, 12, now() - interval '42 days', v_manager_id, true),
    (v_site_bengaluru, 16, now() - interval '35 days', v_manager_id, true),
    (v_site_bengaluru, 22, now() - interval '28 days', v_manager_id, true),
    (v_site_bengaluru, 29, now() - interval '21 days', v_manager_id, true),
    (v_site_bengaluru, 35, now() - interval '14 days', v_manager_id, true),
    (v_site_bengaluru, 40, now() - interval '7 days',  v_manager_id, true),
    (v_site_bengaluru, 44, now() - interval '1 day',   v_manager_id, true),
    -- Hyderabad Bridge (48% -> 82%)
    (v_site_hyderabad, 48, now() - interval '42 days', v_manager_id, true),
    (v_site_hyderabad, 55, now() - interval '35 days', v_manager_id, true),
    (v_site_hyderabad, 62, now() - interval '28 days', v_manager_id, true),
    (v_site_hyderabad, 68, now() - interval '21 days', v_manager_id, true),
    (v_site_hyderabad, 74, now() - interval '14 days', v_manager_id, true),
    (v_site_hyderabad, 78, now() - interval '7 days',  v_manager_id, true),
    (v_site_hyderabad, 82, now() - interval '1 day',   v_manager_id, true),
    -- Coimbatore Mall (8% -> 31%)
    (v_site_coimbatore, 8,  now() - interval '42 days', v_manager_id, true),
    (v_site_coimbatore, 12, now() - interval '35 days', v_manager_id, true),
    (v_site_coimbatore, 16, now() - interval '28 days', v_manager_id, true),
    (v_site_coimbatore, 20, now() - interval '21 days', v_manager_id, true),
    (v_site_coimbatore, 24, now() - interval '14 days', v_manager_id, true),
    (v_site_coimbatore, 28, now() - interval '7 days',  v_manager_id, true),
    (v_site_coimbatore, 31, now() - interval '1 day',   v_manager_id, true);

  -- --------------------------------------------------------------------------
  -- D. DAILY TASKS (15-25 tasks per site over the last 4 weeks)
  -- --------------------------------------------------------------------------
  insert into public.daily_tasks (
    site_id, work_date, task_title, description, quantity, unit, status, created_by, is_demo
  )
  values
    -- Chennai Metro Tower (20 tasks)
    (v_site_chennai, current_date,      'Level 12 shear wall concrete pour', 'M40 RMC pump pour along Grid C3-C7 with needle vibration.', 42.5, 'm³', 'completed', v_manager_id, true),
    (v_site_chennai, current_date,      'Electrical conduit rough-in on Level 10', 'PVC sleeves and GI junction boxes fixed in east wing.', 180, 'm', 'in_progress', v_manager_id, true),
    (v_site_chennai, current_date - 1,  'Level 12 column rebar fixing', 'Fe550D vertical bars and stirrup spacing checked.', 6.4, 'MT', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 2,  'Level 9 AAC blockwork partitions', '200mm AAC blocks laid with polymer mortar.', 145, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 3,  'Level 11 slab formwork de-shuttering', 'Props removed after 7-day cube strength confirmation.', 410, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 4,  'Level 8 internal wall plastering', '12mm cement-sand plaster with chicken mesh at joints.', 220, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 5,  'Firefighting sprinkler branch piping L7', 'Schedule 40 MS pipe threading and hydrostatic check.', 115, 'm', 'in_progress', v_manager_id, true),
    (v_site_chennai, current_date - 7,  'Level 11 beam and slab concrete pour', 'Night pour completed using 2 boom placers.', 68.0, 'm³', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 8,  'Level 11 slab bottom & top rebar mesh', 'T12 and T16 main reinforcement placed and chaired.', 9.2, 'MT', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 10, 'Curtain wall embed anchor survey L6-L8', 'Total station alignment verified against BIM grid.', 48, 'nos', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 11, 'Chilled water riser insulation L5-L7', 'Closed-cell nitrile rubber cladding installed.', 95, 'm', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 13, 'Level 7 corridor gypsum ceiling framing', 'GI perimeter channels and hangers laser-leveled.', 190, 'sq.m', 'in_progress', v_manager_id, true),
    (v_site_chennai, current_date - 14, 'Basement 1 epoxy floor primer coat', 'Surface shot-blasted and moisture-checked before prime.', 380, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 16, 'Level 10 core wall formwork erection', 'Doka jump-form panels plumbed and tie-rods torqued.', 160, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 18, 'Lift shaft steel guide rail bracket fixing', 'Anchor fasteners pull-tested across Shafts 1-3.', 36, 'nos', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 19, 'Level 6 wet-area waterproofing screed', 'Crystalline waterproofing coat with ponding test.', 130, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 21, 'Level 10 slab concrete pouring', 'M35 concrete placed across West quadrant.', 54.0, 'm³', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 23, 'STP tank internal wall plastering', 'Waterproof mortar coat with SBR bonding agent.', 110, 'sq.m', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 25, 'Level 8 facade mullion bracket fixing', 'Aluminum T-brackets aligned to 2mm tolerance.', 44, 'nos', 'completed', v_manager_id, true),
    (v_site_chennai, current_date - 27, 'Main LT cable tray installation B1', 'Perforated 450mm GI tray bolted on ceiling trapezes.', 140, 'm', 'completed', v_manager_id, true),

    -- Bengaluru Tech Park (18 tasks)
    (v_site_bengaluru, current_date,      'Tower B curtain wall bracket fixing', 'Laser-leveled cast-in channel anchors across floor 5.', 32, 'nos', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 1,  'Tower A Level 6 PT slab concrete pour', 'M40 pumpable concrete placed with power-trowel finish.', 78.5, 'm³', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 2,  'Tower A Level 6 PT tendon profiling', 'High-tensile strands laid over bar chairs per profile.', 4.8, 'MT', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 4,  'Tower B Level 4 AAC brickwork', '150mm partition walls along service core.', 210, 'sq.m', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 5,  'Podium MEP chilled water header welding', '250mm MS pipe butt welds DP-tested.', 64, 'm', 'in_progress', v_manager_id, true),
    (v_site_bengaluru, current_date - 7,  'Tower B Level 5 column rebar tying', 'Fe550D column cages checked for cover blocks.', 8.5, 'MT', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 9,  'Basement 2 storm-water sump concrete pour', 'M35 concrete with integral waterproofing admixture.', 36.0, 'm³', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 10, 'Tower A Level 3 wall plastering', 'Internal cement plaster with corner beads.', 285, 'sq.m', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 12, 'Unitized glazing panel hoisting North face', 'Double-glazed units installed on Level 3 grid.', 22, 'nos', 'in_progress', v_manager_id, true),
    (v_site_bengaluru, current_date - 14, 'Tower B Level 4 slab formwork staging', 'Cuplock scaffolding and aluminum beams erected.', 520, 'sq.m', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 16, 'Electrical busbar riser bracket fixing', 'Fire-rated shaft brackets anchored L1-L4.', 28, 'nos', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 17, 'Tower A Level 5 PT slab stressing', 'Mono-strand hydraulic jacking after 30 MPa test.', 38, 'tendons', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 19, 'Podium fire pump room plinth concreting', 'Inertia bases and pump pads cast to level.', 14.5, 'm³', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 21, 'Tower B Level 3 shaft brickwork & lintels', 'Precast lintel beams grouted over MEP openings.', 135, 'sq.m', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 23, 'AHU room acoustic lining & duct drops L2', 'GI rectangular ducting hung with vibration isolators.', 92, 'm', 'in_progress', v_manager_id, true),
    (v_site_bengaluru, current_date - 24, 'Tower A Level 5 slab rebar binding', 'Bottom mat and shear stud rails installed.', 11.4, 'MT', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 26, 'Basement 1 ramp broom-finish concreting', 'Grooved anti-skid concrete finish poured.', 44.0, 'm³', 'completed', v_manager_id, true),
    (v_site_bengaluru, current_date - 27, 'Perimeter retaining wall drainage board', 'Geotextile and HDPE dimple membrane fixed.', 195, 'sq.m', 'completed', v_manager_id, true),

    -- Hyderabad Bridge (16 tasks)
    (v_site_hyderabad, current_date,      'Span S4 crash barrier slipform concreting', 'M40 concrete barrier poured along West carriageway.', 68, 'm', 'in_progress', v_manager_id, true),
    (v_site_hyderabad, current_date - 1,  'Span S4 tendon stressing & grouting', 'Post-tensioning jacking to target elongation.', 16, 'tendons', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 3,  'Span S3 elastomeric expansion joint fixing', 'Recess chipped, epoxy-mortared, and joint anchored.', 18.5, 'm', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 5,  'Deck slab waterproofing membrane torch-on', 'SBS bituminous sheet laid across Span S3.', 640, 'sq.m', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 7,  'Span S4 box-girder deck concrete pour', 'Continuous M45 pour with 3 transit mixers.', 112.0, 'm³', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 9,  'Span S4 diaphragm & web rebar fixing', 'Fe550D CRS rebar cages tied inside steel shuttering.', 18.6, 'MT', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 11, 'Bridge street-lighting HDPE ducting S2-S3', 'Concealed conduit embedded inside median kerb.', 240, 'm', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 13, 'Abutment A2 approach slab concrete pour', 'M35 concrete placed over compacted WMM base.', 48.0, 'm³', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 15, 'Pier P-08 POT-PTFE bearing grouting', 'Non-shrink high-strength grout poured under baseplate.', 4, 'nos', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 17, 'Span S3 precast parapet panels alignment', 'Craned panels bolted and joint-sealed.', 28, 'nos', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 19, 'Stormwater drainage scupper & downpipes', 'HDPE 150mm downspouts clamped along Pier P-06.', 84, 'm', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 21, 'Pier cap P-07 anti-carbonation coating', 'Two-coat acrylic elastomeric paint applied.', 165, 'sq.m', 'in_progress', v_manager_id, true),
    (v_site_hyderabad, current_date - 23, 'Approach embankment RE wall panel erection', 'Precast fascia panels plumbed with geogrid.', 120, 'sq.m', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 24, 'Span S3 shear key & stitch concrete pour', 'M50 micro-concrete placed between segments.', 22.0, 'm³', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 26, 'Approach slab rebar mesh tying A2', 'T16 double mat fixed over polythene sheet.', 5.4, 'MT', 'completed', v_manager_id, true),
    (v_site_hyderabad, current_date - 27, 'Sub-base WMM grading and compaction', 'Vibratory roller compaction tested at 98% MDD.', 420, 'sq.m', 'completed', v_manager_id, true),

    -- Coimbatore Mall (16 tasks)
    (v_site_coimbatore, current_date,      'Raft zone R3 concrete pouring', 'M35 sulphate-resistant concrete placed in continuous pour.', 96.0, 'm³', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 1,  'Raft zone R3 top & bottom rebar fixing', 'Fe550D T20 bars tied with chairs and spacer bars.', 14.2, 'MT', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 3,  'Basement retaining wall West shuttering', 'Heavy-duty steel wall forms aligned with tie-cones.', 185, 'sq.m', 'in_progress', v_manager_id, true),
    (v_site_coimbatore, current_date - 5,  'Under-raft waterproofing membrane laying', 'HDPE pre-applied blind-side membrane seam-welded.', 480, 'sq.m', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 7,  'Zone R3 PCC leveling course pouring', 'M15 plain cement concrete screeded to datum.', 38.0, 'm³', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 9,  'Secant pile cap chipping & trimming', 'Pile heads dressed to cut-off level with rebar exposed.', 26, 'nos', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 11, 'Basement dewatering French drain trenching', 'Perforated 160mm pipes wrapped in geotextile.', 130, 'm', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 13, 'South wing plinth beam rebar fabrication', 'Stirrups and main bars bundled at yard.', 7.8, 'MT', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 15, 'Lift pit P1-P2 concrete wall pour', 'M35 concrete poured with waterstop PVC strips.', 28.5, 'm³', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 17, 'Earthing grid copper strip laying under raft', '50x6mm GI/Cu earthing strips exothermic-welded.', 210, 'm', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 19, 'Rotary bored piling Grid F1-F6', '800mm dia piles bored to hard rock socket.', 8, 'nos', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 21, 'Basement column starter rebar dowels', 'Starter bars fixed on Raft Zone R2.', 3.6, 'MT', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 23, 'Raft zone R2 concrete pouring', 'M35 pump pour completed with curing pond.', 88.0, 'm³', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 24, 'Atrium perimeter brickwork starter plinth', '230mm clay brickwork laid for service duct.', 65, 'sq.m', 'in_progress', v_manager_id, true),
    (v_site_coimbatore, current_date - 26, 'Boundary compound wall plastering North', 'External sand-faced plaster finished.', 150, 'sq.m', 'completed', v_manager_id, true),
    (v_site_coimbatore, current_date - 27, 'Soil stabilization & rock anchor grouting', 'Tie-back anchors tensioned along East shoring.', 14, 'nos', 'completed', v_manager_id, true);

  -- --------------------------------------------------------------------------
  -- E. COST ENTRIES (25-40 entries per site over last 4 weeks, all 5 categories)
  --    Chennai Metro Tower:  30 entries = ₹1,00,20,000 (83.5% of ₹1.20 Cr) [>80%]
  --    Bengaluru Tech Park:  28 entries = ₹1,30,00,000 (52.0% of ₹2.50 Cr)
  --    Hyderabad Bridge:     26 entries = ₹2,16,00,000 (72.0% of ₹3.00 Cr)
  --    Coimbatore Mall:      26 entries =   ₹51,20,000 (32.0% of ₹1.60 Cr)
  -- --------------------------------------------------------------------------
  insert into public.cost_entries (
    site_id, work_date, category, description, amount, quantity, unit, created_by, is_demo
  )
  values
    -- Chennai Metro Tower (30 entries -> 10,020,000 / 12,000,000 = 83.5%)
    (v_site_chennai, current_date,      'material',      'M40 Ready-Mix Concrete supply (Batch 14)', 340000, 42.5, 'm³', v_manager_id, true),
    (v_site_chennai, current_date,      'labour',        'Concreting & rebar gang daily wages (62 workers)', 98500, 62, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 1,  'material',      'TMT Fe550D reinforcement steel delivery', 1420000, 20, 'MT', v_manager_id, true),
    (v_site_chennai, current_date - 2,  'equipment',     'Tower crane & concrete boom pump weekly hire', 485000, 1, 'week', v_manager_id, true),
    (v_site_chennai, current_date - 3,  'material',      '200mm AAC blocks & polymer jointing mortar', 520000, 160, 'm³', v_manager_id, true),
    (v_site_chennai, current_date - 4,  'subcontractor', 'MEP riser & fire-fighting first-fix milestone', 1850000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 5,  'labour',        'Masonry, plastering & MEP crew payroll', 112000, 74, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 6,  'other',         'Third-party NABL concrete cube & rebar testing', 45000, 12, 'tests', v_manager_id, true),
    (v_site_chennai, current_date - 7,  'material',      'M40 & M35 RMC supply for Level 11 slab', 680000, 88, 'm³', v_manager_id, true),
    (v_site_chennai, current_date - 8,  'equipment',     'Passenger & material hoist monthly rental', 185000, 1, 'month', v_manager_id, true),
    (v_site_chennai, current_date - 9,  'labour',        'Bar benders and formwork carpenter shift wages', 105000, 68, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 10, 'subcontractor', 'Curtain wall embed survey & bracket fixing', 620000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 11, 'material',      'Chilled water nitrile insulation & GI cladding', 490000, 220, 'm', v_manager_id, true),
    (v_site_chennai, current_date - 12, 'equipment',     'DG set 250 kVA diesel & maintenance', 165000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 13, 'other',         'CMRL safety audit & scaffolding certification', 38000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 14, 'subcontractor', 'Basement epoxy priming & surface prep', 480000, 380, 'sq.m', v_manager_id, true),
    (v_site_chennai, current_date - 15, 'labour',        'Night-shift concreting & curing gang wages', 96000, 60, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 16, 'material',      'River sand, OPC 53 cement & chicken mesh', 385000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 17, 'equipment',     'Aluminum formwork tie-rods & wing-nuts hire', 92000, 1, 'month', v_manager_id, true),
    (v_site_chennai, current_date - 18, 'subcontractor', 'Lift shaft guide rail bracket installation', 310000, 36, 'nos', v_manager_id, true),
    (v_site_chennai, current_date - 19, 'labour',        'Waterproofing & finishing crew weekly wages', 118500, 76, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 20, 'other',         'Debris haulage & site housekeeping tippers', 32000, 8, 'trips', v_manager_id, true),
    (v_site_chennai, current_date - 21, 'material',      'M35 RMC supply for Level 10 west quadrant', 410000, 54, 'm³', v_manager_id, true),
    (v_site_chennai, current_date - 22, 'equipment',     'Scissor lift & boom lift rental for MEP', 88000, 2, 'weeks', v_manager_id, true),
    (v_site_chennai, current_date - 23, 'labour',        'General helper, rigger & storekeeping payroll', 102000, 70, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 24, 'subcontractor', 'Gypsum ceiling GI framing contractor billing', 240000, 190, 'sq.m', v_manager_id, true),
    (v_site_chennai, current_date - 25, 'material',      'Perforated GI cable trays & anchor fasteners', 275000, 140, 'm', v_manager_id, true),
    (v_site_chennai, current_date - 26, 'equipment',     'Needle vibrators, bar cutting & bending tools', 95000, 1, 'lot', v_manager_id, true),
    (v_site_chennai, current_date - 27, 'labour',        'Electrical & plumbing gang weekly wages', 108000, 68, 'shifts', v_manager_id, true),
    (v_site_chennai, current_date - 27, 'other',         'Site electricity & municipal water tanker supply', 35000, 1, 'month', v_manager_id, true),

    -- Bengaluru Tech Park (28 entries -> 13,000,000 / 25,000,000 = 52.0%)
    (v_site_bengaluru, current_date,      'subcontractor', 'Unitized facade glazing advance billing', 2450000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 1,  'material',      'M40 PT-grade concrete supply Tower A L6', 1650000, 210, 'm³', v_manager_id, true),
    (v_site_bengaluru, current_date - 2,  'labour',        'Structural masonry & MEP crew payroll', 165000, 95, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 3,  'material',      'Fe550D TMT rebar & PT strand coils', 1280000, 18, 'MT', v_manager_id, true),
    (v_site_bengaluru, current_date - 4,  'equipment',     'Dual tower crane monthly lease Tower A & B', 280000, 1, 'month', v_manager_id, true),
    (v_site_bengaluru, current_date - 5,  'subcontractor', 'HVAC chilled water header fabrication', 890000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 6,  'other',         'Third-party ultrasonic weld & concrete testing', 52000, 16, 'tests', v_manager_id, true),
    (v_site_bengaluru, current_date - 7,  'material',      'AAC blocks, mortar & plastering sand bulk lot', 940000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 8,  'labour',        'PT stressing & formwork gang wages', 158000, 90, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 9,  'equipment',     'Concrete stationary pump & pipeline rental', 215000, 1, 'month', v_manager_id, true),
    (v_site_bengaluru, current_date - 10, 'material',      'MS chilled water pipes & butterfly valves', 760000, 120, 'm', v_manager_id, true),
    (v_site_bengaluru, current_date - 11, 'subcontractor', 'Curtain wall bracket survey & anchor fixing', 640000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 12, 'labour',        'Tower B column rebar & shuttering crew', 172000, 98, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 13, 'other',         'BBMP safety compliance & PPE procurement', 44000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 14, 'material',      'HDPE dimple drainage board & geotextile', 620000, 320, 'sq.m', v_manager_id, true),
    (v_site_bengaluru, current_date - 15, 'equipment',     'Cuplock scaffolding & aluminum beam hire', 175000, 1, 'month', v_manager_id, true),
    (v_site_bengaluru, current_date - 16, 'labour',        'Plastering and blockwork gang weekly wages', 149000, 86, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 17, 'subcontractor', 'Post-tensioning stressing & grouting team', 420000, 38, 'tendons', v_manager_id, true),
    (v_site_bengaluru, current_date - 18, 'material',      'GI rectangular ducting sheets & hangers', 480000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 19, 'equipment',     'Mobile crane 20T for glazing panel hoist', 145000, 10, 'days', v_manager_id, true),
    (v_site_bengaluru, current_date - 20, 'labour',        'Electrical busbar & fire-shaft gang wages', 161000, 92, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 21, 'other',         'DG diesel & temporary site lighting', 39000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 22, 'material',      'Integral crystalline waterproofing admixture', 370000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 23, 'subcontractor', 'Podium fire pump plinth & civil works', 300000, 1, 'lot', v_manager_id, true),
    (v_site_bengaluru, current_date - 24, 'labour',        'Basement waterproofing & concrete crew', 155000, 88, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 25, 'equipment',     'Power trowel, laser level & Hilti core rigs', 115000, 1, 'month', v_manager_id, true),
    (v_site_bengaluru, current_date - 26, 'labour',        'Site security, store & rigging crew payroll', 140000, 82, 'shifts', v_manager_id, true),
    (v_site_bengaluru, current_date - 27, 'other',         'Excavation muck disposal & wheel washing', 35000, 10, 'trips', v_manager_id, true),

    -- Hyderabad Bridge (26 entries -> 21,600,000 / 30,000,000 = 72.0%)
    (v_site_hyderabad, current_date,      'material',      'M45 high-performance concrete Span S4 deck', 5400000, 112, 'm³', v_manager_id, true),
    (v_site_hyderabad, current_date - 1,  'equipment',     'Launching girder & heavy crane monthly rental', 3800000, 1, 'month', v_manager_id, true),
    (v_site_hyderabad, current_date - 2,  'material',      'High-tensile prestressing strands & anchorages', 2150000, 35, 'MT', v_manager_id, true),
    (v_site_hyderabad, current_date - 3,  'subcontractor', 'Post-tensioning stressing & vacuum grouting', 950000, 16, 'tendons', v_manager_id, true),
    (v_site_hyderabad, current_date - 4,  'labour',        'Box girder rebar & concreting gang wages', 165000, 88, 'shifts', v_manager_id, true),
    (v_site_hyderabad, current_date - 5,  'material',      'Fe550D CRS corrosion-resistant rebar steel', 1680000, 24, 'MT', v_manager_id, true),
    (v_site_hyderabad, current_date - 6,  'other',         'Load cell calibration & NDT pile/girder tests', 72000, 1, 'lot', v_manager_id, true),
    (v_site_hyderabad, current_date - 7,  'equipment',     'Concrete boom placer 42m hire for viaduct', 620000, 2, 'weeks', v_manager_id, true),
    (v_site_hyderabad, current_date - 8,  'material',      'Elastomeric strip-seal expansion joints', 1120000, 38, 'm', v_manager_id, true),
    (v_site_hyderabad, current_date - 9,  'subcontractor', 'Crash barrier slipform & parapet erection', 680000, 1, 'lot', v_manager_id, true),
    (v_site_hyderabad, current_date - 10, 'labour',        'Formwork & heavy rigging crew weekly payroll', 152000, 82, 'shifts', v_manager_id, true),
    (v_site_hyderabad, current_date - 12, 'material',      'SBS torch-on deck waterproofing membrane', 890000, 680, 'sq.m', v_manager_id, true),
    (v_site_hyderabad, current_date - 13, 'equipment',     '80T crawler crane standby & operator hire', 480000, 1, 'month', v_manager_id, true),
    (v_site_hyderabad, current_date - 14, 'other',         'Traffic diversion marshals & night barricades', 58000, 1, 'month', v_manager_id, true),
    (v_site_hyderabad, current_date - 15, 'material',      'POT-PTFE bridge bearings & non-shrink grout', 640000, 6, 'nos', v_manager_id, true),
    (v_site_hyderabad, current_date - 16, 'labour',        'Waterproofing & expansion joint gang wages', 148000, 78, 'shifts', v_manager_id, true),
    (v_site_hyderabad, current_date - 18, 'subcontractor', 'RE wall geogrid & approach embankment crew', 470000, 120, 'sq.m', v_manager_id, true),
    (v_site_hyderabad, current_date - 19, 'equipment',     'Vibratory tandem roller & motor grader hire', 390000, 2, 'weeks', v_manager_id, true),
    (v_site_hyderabad, current_date - 20, 'material',      'WMM aggregate, HDPE ducts & elastomeric paint', 520000, 1, 'lot', v_manager_id, true),
    (v_site_hyderabad, current_date - 21, 'labour',        'Approach road & drainage crew weekly wages', 170000, 90, 'shifts', v_manager_id, true),
    (v_site_hyderabad, current_date - 22, 'other',         'Highway authority inspection & survey charges', 48000, 1, 'lot', v_manager_id, true),
    (v_site_hyderabad, current_date - 23, 'equipment',     'Multi-strand hydraulic stressing jacks rental', 270000, 1, 'month', v_manager_id, true),
    (v_site_hyderabad, current_date - 24, 'subcontractor', 'Anti-carbonation pier painting contractor', 300000, 165, 'sq.m', v_manager_id, true),
    (v_site_hyderabad, current_date - 25, 'equipment',     'Transit mixer dedicated fleet standby charges', 240000, 1, 'month', v_manager_id, true),
    (v_site_hyderabad, current_date - 26, 'labour',        'Night concreting & quality control helpers', 145000, 76, 'shifts', v_manager_id, true),
    (v_site_hyderabad, current_date - 27, 'other',         'Diesel generator fuel & site cabin utilities', 42000, 1, 'month', v_manager_id, true),

    -- Coimbatore Mall (26 entries -> 5,120,000 / 16,000,000 = 32.0%)
    (v_site_coimbatore, current_date,      'material',      'M35 sulphate-resistant RMC Raft Zone R3', 720000, 96, 'm³', v_manager_id, true),
    (v_site_coimbatore, current_date - 1,  'equipment',     'Rotary piling rig mobilization & borehole tests', 780000, 1, 'lot', v_manager_id, true),
    (v_site_coimbatore, current_date - 2,  'material',      'Fe550D T20 & T16 rebar delivery for raft', 580000, 8.5, 'MT', v_manager_id, true),
    (v_site_coimbatore, current_date - 3,  'labour',        'Raft rebar tying & concrete gang wages', 68000, 44, 'shifts', v_manager_id, true),
    (v_site_coimbatore, current_date - 4,  'subcontractor', 'HDPE under-raft blind-side waterproofing', 240000, 480, 'sq.m', v_manager_id, true),
    (v_site_coimbatore, current_date - 5,  'material',      'HDPE waterproofing rolls & PVC waterstops', 410000, 500, 'sq.m', v_manager_id, true),
    (v_site_coimbatore, current_date - 6,  'other',         'Borehole rock-core lab strength testing', 28000, 8, 'tests', v_manager_id, true),
    (v_site_coimbatore, current_date - 7,  'equipment',     'Excavator 20T & rock-breaker weekly hire', 195000, 1, 'week', v_manager_id, true),
    (v_site_coimbatore, current_date - 8,  'material',      'M35 RMC supply for Raft Zone R2', 340000, 46, 'm³', v_manager_id, true),
    (v_site_coimbatore, current_date - 9,  'labour',        'Pile head chipping & excavation gang wages', 64000, 42, 'shifts', v_manager_id, true),
    (v_site_coimbatore, current_date - 10, 'subcontractor', 'Soil rock-anchor drilling & grouting team', 185000, 14, 'nos', v_manager_id, true),
    (v_site_coimbatore, current_date - 11, 'equipment',     'Submersible dewatering pumps (6 nos) rental', 145000, 1, 'month', v_manager_id, true),
    (v_site_coimbatore, current_date - 12, 'material',      'M15 PCC concrete & crushed M-sand lot', 260000, 45, 'm³', v_manager_id, true),
    (v_site_coimbatore, current_date - 13, 'other',         'Groundwater level monitoring & survey fees', 24000, 1, 'month', v_manager_id, true),
    (v_site_coimbatore, current_date - 14, 'labour',        'Retaining wall shuttering & mason wages', 62000, 40, 'shifts', v_manager_id, true),
    (v_site_coimbatore, current_date - 15, 'subcontractor', 'Under-raft copper earthing grid installation', 140000, 210, 'm', v_manager_id, true),
    (v_site_coimbatore, current_date - 16, 'material',      'Bentonite slurry & tremie consumables', 195000, 1, 'lot', v_manager_id, true),
    (v_site_coimbatore, current_date - 17, 'equipment',     'Heavy steel retaining-wall formwork hire', 115000, 1, 'month', v_manager_id, true),
    (v_site_coimbatore, current_date - 18, 'labour',        'General civil helpers & dewatering operators', 58000, 38, 'shifts', v_manager_id, true),
    (v_site_coimbatore, current_date - 19, 'other',         'Site perimeter lighting & security cabin', 21000, 1, 'month', v_manager_id, true),
    (v_site_coimbatore, current_date - 20, 'material',      'Clay bricks, OPC cement & geotextile filter', 145000, 1, 'lot', v_manager_id, true),
    (v_site_coimbatore, current_date - 21, 'equipment',     'Transit mixer pump boom hire Zone R2', 95000, 2, 'days', v_manager_id, true),
    (v_site_coimbatore, current_date - 22, 'subcontractor', 'Compound wall plastering & finishing', 95000, 150, 'sq.m', v_manager_id, true),
    (v_site_coimbatore, current_date - 24, 'equipment',     'Bar cutting machine & plate compactor hire', 80000, 1, 'month', v_manager_id, true),
    (v_site_coimbatore, current_date - 25, 'labour',        'Weekend curing & bar yard crew payroll', 58000, 38, 'shifts', v_manager_id, true),
    (v_site_coimbatore, current_date - 27, 'other',         'Temporary water connection & safety signage', 17000, 1, 'lot', v_manager_id, true);

  -- Mark the baseline demo cost entries above as approved, then add a few pending/rejected entries
  if v_has_cost_status then
    execute $sql$
      update public.cost_entries
         set status = 'approved',
             approved_by = $1,
             approved_at = coalesce(approved_at, created_at),
             rejection_reason = null
       where is_demo = true
    $sql$ using v_manager_id;

    execute $sql$
      insert into public.cost_entries (
        site_id, work_date, category, description, amount, quantity, unit,
        created_by, status, approved_by, approved_at, rejection_reason, is_demo
      )
      values
        (
          $1, current_date, 'material',
          'Level 12 fire-rated shaft doors & hardware delivery',
          145000, 8, 'nos', $5, 'pending', null, null, null, true
        ),
        (
          $1, current_date - 1, 'equipment',
          'Ultrasonic pulse velocity concrete scanner hire (3 days)',
          62000, 3, 'days', $5, 'pending', null, null, null, true
        ),
        (
          $1, current_date - 2, 'material',
          'Duplicate Batch 14 concrete pump hose surcharge',
          88000, 1, 'lot', $5, 'rejected', $6, now() - interval '1 day',
          'Duplicate charge — already covered under Batch 14 RMC supply invoice.', true
        ),
        (
          $2, current_date, 'subcontractor',
          'Tower B Level 5 facade pull-test remediation anchors',
          185000, 12, 'nos', $5, 'pending', null, null, null, true
        ),
        (
          $3, current_date, 'material',
          'Span S4 crash barrier curing compound & form release oil',
          240000, 1, 'lot', $5, 'pending', null, null, null, true
        ),
        (
          $4, current_date, 'equipment',
          'Standby dewatering pump motor rewind & float switch kit',
          74000, 2, 'nos', $5, 'pending', null, null, null, true
        )
    $sql$ using v_site_chennai, v_site_bengaluru, v_site_hyderabad, v_site_coimbatore, v_submitter_id, v_manager_id;
  end if;

  -- --------------------------------------------------------------------------
  -- F. ISSUES (6-10 issues per site, open critical issues on Chennai & Bengaluru)
  -- --------------------------------------------------------------------------
  insert into public.issues (
    site_id, created_by, title, description, severity, status, ifc_element_id, resolved_at, created_at, is_demo
  )
  values
    -- Chennai Metro Tower (8 issues, 2 critical open)
    (v_site_chennai, v_manager_id, 'HVAC Duct Clash with Transfer Beam B-14', 'Chilled water supply trunk intersects structural transfer beam soffit at Level 8 Grid D4.', 'critical', 'open', null, null, now() - interval '2 hours', true),
    (v_site_chennai, v_manager_id, 'Level 12 Core Shear Wall Honeycombing', 'Surface voiding observed near vertical starter joint at Grid C5 after form removal; ultrasonic scan ordered.', 'critical', 'open', null, null, now() - interval '1 day', true),
    (v_site_chennai, v_manager_id, 'Firefighting Riser Sleeve Offset at Level 7', 'Core cutout shifted 45mm east of shaft centerline; structural check for widening in review.', 'high', 'in_progress', null, null, now() - interval '3 days', true),
    (v_site_chennai, v_manager_id, 'Level 9 AAC Blockwork Lintel Bearing Shortfall', 'Door opening D-09 lintel seating on west jamb is 120mm instead of 150mm spec.', 'medium', 'open', null, null, now() - interval '5 days', true),
    (v_site_chennai, v_manager_id, 'Passenger Hoist Landing Gate Interlock Lag', 'Level 6 safety limit switch needs adjustment to prevent premature buzzer.', 'low', 'in_progress', null, null, now() - interval '8 days', true),
    (v_site_chennai, v_manager_id, 'Escalator Pit Edge Protection Handrail', 'Temporary guardrail post re-anchored and signed off by safety officer.', 'medium', 'resolved', null, now() - interval '4 days', now() - interval '10 days', true),
    (v_site_chennai, v_manager_id, 'Basement Sump Telemetry Sensor Wiring', 'Low-voltage conduit re-terminated and tested with BMS panel.', 'medium', 'resolved', null, now() - interval '12 days', now() - interval '16 days', true),
    (v_site_chennai, v_manager_id, 'Level 10 Staircase Landing Rebar Spacing', 'Extra distribution bars added and approved prior to concrete pour.', 'high', 'resolved', null, now() - interval '19 days', now() - interval '22 days', true),

    -- Bengaluru Tech Park (7 issues, 1 critical open)
    (v_site_bengaluru, v_manager_id, 'Tower B Facade Anchor Load Test Deviation', 'Two cast-in halfen channels on Level 5 North grid showed 1.8mm slip at 120% proof load.', 'critical', 'open', null, null, now() - interval '4 hours', true),
    (v_site_bengaluru, v_manager_id, 'Basement Waterproofing Membrane Seam Tear', 'Minor puncture observed near sump pit S2 during backfill prep; patch repair scheduled.', 'high', 'open', null, null, now() - interval '18 hours', true),
    (v_site_bengaluru, v_manager_id, 'Tower A Level 6 PT Tendon Profile Clash', 'Tendon duct crosses electrical floor box sleeve at Grid B3; sleeve relocated.', 'high', 'in_progress', null, null, now() - interval '4 days', true),
    (v_site_bengaluru, v_manager_id, 'Tower Crane Tie-In Anchor Bolt Torque Log', 'Torque calibration certificate pending upload for level 4 collar.', 'medium', 'open', null, null, now() - interval '6 days', true),
    (v_site_bengaluru, v_manager_id, 'AHU Room Acoustic Louver Delivery Delay', 'Vendor shipment pushed by 3 days; duct drop alignment paused.', 'low', 'open', null, null, now() - interval '9 days', true),
    (v_site_bengaluru, v_manager_id, 'Fire Shaft Sleeve Penetration Grouting', 'Core sleeves grouted with intumescent mortar across levels 1-3.', 'low', 'resolved', null, now() - interval '11 days', now() - interval '15 days', true),
    (v_site_bengaluru, v_manager_id, 'Podium Fire Pump Pad Level Tolerance', 'Epoxy self-leveling grout applied and verified within 1mm.', 'medium', 'resolved', null, now() - interval '18 days', now() - interval '21 days', true),

    -- Hyderabad Bridge (6 issues)
    (v_site_hyderabad, v_manager_id, 'Pier Cap P-07 Rebar Cover Tolerance', 'East face stirrup spacing requires 15mm adjustment before formwork closure.', 'critical', 'in_progress', null, null, now() - interval '6 hours', true),
    (v_site_hyderabad, v_manager_id, 'Span S4 Crash Barrier Form Alignment', 'Slipform rail shifted 8mm over 12m length at chainage 1+240.', 'high', 'open', null, null, now() - interval '2 days', true),
    (v_site_hyderabad, v_manager_id, 'Median Street-Light Pull Box Lid Seal', 'Gasket missing on junction box #14 along Span S2.', 'low', 'open', null, null, now() - interval '7 days', true),
    (v_site_hyderabad, v_manager_id, 'Abutment Expansion Joint Sealant Spec', 'Approved elastomeric joint profile delivered and verified.', 'high', 'resolved', null, now() - interval '5 days', now() - interval '11 days', true),
    (v_site_hyderabad, v_manager_id, 'Pier P-08 Bearing Plinth Grout Bleed', 'Replaced with pre-bagged non-shrink grout; cube strength passed.', 'medium', 'resolved', null, now() - interval '14 days', now() - interval '18 days', true),
    (v_site_hyderabad, v_manager_id, 'Approach Embankment Compaction Re-test', 'Moisture adjusted and rolled to 98.4% MDD.', 'medium', 'resolved', null, now() - interval '21 days', now() - interval '25 days', true),

    -- Coimbatore Mall (6 issues)
    (v_site_coimbatore, v_manager_id, 'Raft Zone R3 Waterstop Weld Continuity', 'PVC waterstop junction at Lift Pit P2 requires re-welding before pour.', 'high', 'open', null, null, now() - interval '1 day', true),
    (v_site_coimbatore, v_manager_id, 'East Shoring Secant Pile Seepage', 'Minor groundwater weepage at Pile #19; polyurethane injection scheduled.', 'medium', 'in_progress', null, null, now() - interval '4 days', true),
    (v_site_coimbatore, v_manager_id, 'Perimeter Shoring Dewatering Pump Switch', 'Float switch replacement requested on North trench standby pump.', 'low', 'open', null, null, now() - interval '6 days', true),
    (v_site_coimbatore, v_manager_id, 'Retaining Wall Tie-Cone Plugging Delay', 'Non-shrink mortar cones awaiting curing check before backfill.', 'medium', 'open', null, null, now() - interval '10 days', true),
    (v_site_coimbatore, v_manager_id, 'Under-Raft Earthing Weld Resistance', 'Joints re-welded and earth pit resistance measured under 1.2 ohm.', 'low', 'resolved', null, now() - interval '13 days', now() - interval '17 days', true),
    (v_site_coimbatore, v_manager_id, 'Bored Pile F4 Tremie Concrete Slump', 'Adjusted superplasticizer dosage; pile integrity test passed.', 'high', 'resolved', null, now() - interval '20 days', now() - interval '24 days', true);

  -- --------------------------------------------------------------------------
  -- G. DAILY REPORTS (4-6 per site with structured report_data) + UPDATES
  -- --------------------------------------------------------------------------
  insert into public.site_updates (
    site_id, author_id, type, title, description, file_url, report_data, created_at, is_demo
  )
  values
    -- Chennai Metro Tower (5 reports + 1 photo + 1 document)
    (
      v_site_chennai, v_manager_id, 'photo',
      'Level 12 Core Shear Wall Pour Completed',
      'Concrete pour for Grid C3-C7 completed ahead of afternoon shift; slump test passed at 110mm.',
      null, null, now() - interval '3 hours', true
    ),
    (
      v_site_chennai, v_manager_id, 'report',
      'Daily Site Report — Level 12 Shear Wall & MEP',
      '62 workers on site (Clear / Sunny). Poured 42.5 m³ M40 concrete at Level 12 shear walls and completed Level 10 conduit rough-in.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 62,
        'work_completed', 'Poured 42.5 m³ M40 concrete for Level 12 shear walls Grid C3-C7; installed 180m electrical conduit on Level 10.',
        'materials_used', '42.5 m³ M40 RMC, 180m 25mm PVC conduit, 45 GI junction boxes',
        'delays_problems', 'Minor honeycombing spotted on Grid C5 shear wall starter; NDT scan scheduled.'
      ),
      now() - interval '5 hours', true
    ),
    (
      v_site_chennai, v_manager_id, 'report',
      'Daily Site Report — Level 9 Blockwork & L11 De-shuttering',
      '68 workers on site (Partly Cloudy). Completed 145 sq.m AAC blockwork on Level 9 and stripped Level 11 slab props.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 2, 'YYYY-MM-DD'),
        'weather', 'Partly Cloudy',
        'workers_count', 68,
        'work_completed', 'Completed 145 sq.m 200mm AAC partition masonry on Level 9 and de-shuttered 410 sq.m on Level 11.',
        'materials_used', '1,820 AAC blocks, 64 bags polymer mortar, 120m galvanized wall ties',
        'delays_problems', 'None reported'
      ),
      now() - interval '2 days', true
    ),
    (
      v_site_chennai, v_manager_id, 'report',
      'Daily Site Report — Level 8 Plastering & Fire Piping',
      '64 workers on site (High Heat). Plastered 220 sq.m internal walls on Level 8 and advanced Level 7 sprinkler piping.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 4, 'YYYY-MM-DD'),
        'weather', 'High Heat',
        'workers_count', 64,
        'work_completed', 'Completed 220 sq.m cement-sand internal plaster on Level 8 and hung 115m MS fire sprinkler branches on Level 7.',
        'materials_used', '95 bags OPC 53 cement, 14 m³ M-sand, 115m Schedule 40 MS pipe',
        'delays_problems', '30-minute afternoon hydration break during peak heat.'
      ),
      now() - interval '4 days', true
    ),
    (
      v_site_chennai, v_manager_id, 'report',
      'Daily Site Report — Level 11 Night Slab Pour',
      '58 workers on site (Clear / Sunny). Completed 68 m³ M35/M40 night concrete pour on Level 11.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 7, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 58,
        'work_completed', 'Poured 68 m³ concrete on Level 11 beams and slab using two boom placers; cast 18 test cubes.',
        'materials_used', '68 m³ RMC, 240 L curing compound, 9.2 MT Fe550D rebar',
        'delays_problems', 'One transit mixer delayed 25 mins in Guindy traffic.'
      ),
      now() - interval '7 days', true
    ),
    (
      v_site_chennai, v_manager_id, 'report',
      'Daily Site Report — MEP Riser Shaft Check',
      '56 workers on site (Partly Cloudy). Laser plumb check across Levels 5-11 and chilled water insulation.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 11, 'YYYY-MM-DD'),
        'weather', 'Partly Cloudy',
        'workers_count', 56,
        'work_completed', 'Installed 95m chilled water riser insulation on L5-L7 and verified 48 curtain wall embed anchors.',
        'materials_used', '95m nitrile rubber insulation, aluminum cladding sheets, 48 Hilti anchors',
        'delays_problems', 'Level 7 riser core offset flagged for structural review.'
      ),
      now() - interval '11 days', true
    ),

    -- Bengaluru Tech Park (5 reports + 1 photo)
    (
      v_site_bengaluru, v_manager_id, 'photo',
      'Tower B Curtain Wall Bracket Installation',
      'Anchor channels mounted and laser-leveled along East elevation floors 4 through 6.',
      null, null, now() - interval '6 hours', true
    ),
    (
      v_site_bengaluru, v_manager_id, 'report',
      'Daily Site Report — Tower A PT Slab & Tower B Facade',
      '92 workers on site (Clear / Sunny). Placed 78.5 m³ concrete on Tower A Level 6 PT slab and fixed 32 facade brackets.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 92,
        'work_completed', 'Fixed 32 curtain wall brackets on Tower B Level 5 and completed 78.5 m³ PT slab pour on Tower A Level 6.',
        'materials_used', '78.5 m³ M40 RMC, 32 extruded aluminum brackets, 4.8 MT PT strands',
        'delays_problems', '2 facade anchor channels on North grid failed 120% proof-load check.'
      ),
      now() - interval '7 hours', true
    ),
    (
      v_site_bengaluru, v_manager_id, 'report',
      'Daily Site Report — Tower B Blockwork & Chilled Water',
      '86 workers on site (Partly Cloudy). Completed 210 sq.m AAC blockwork on Level 4 and welded podium headers.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 4, 'YYYY-MM-DD'),
        'weather', 'Partly Cloudy',
        'workers_count', 86,
        'work_completed', 'Laid 210 sq.m 150mm AAC partition walls in Tower B Level 4 and welded 64m of 250mm chilled water header.',
        'materials_used', '2,400 AAC blocks, 64m MS schedule 40 pipe, welding consumables',
        'delays_problems', 'None reported'
      ),
      now() - interval '4 days', true
    ),
    (
      v_site_bengaluru, v_manager_id, 'report',
      'Daily Site Report — Tower B Column Rebar & Sump Pour',
      '88 workers on site (Clear / Sunny). Tied 8.5 MT column rebar on Level 5 and poured Basement 2 sump.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 8, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 88,
        'work_completed', 'Completed 8.5 MT Fe550D column cages on Tower B Level 5 and poured 36 m³ M35 waterproof concrete in B2 sump.',
        'materials_used', '8.5 MT Fe550D rebar, 36 m³ M35 RMC, crystalline admixture',
        'delays_problems', 'None reported'
      ),
      now() - interval '8 days', true
    ),
    (
      v_site_bengaluru, v_manager_id, 'report',
      'Daily Site Report — Glazing Panel Hoisting',
      '80 workers on site (Windy). Hoisted 22 double-glazed facade panels on Tower A North elevation.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 12, 'YYYY-MM-DD'),
        'weather', 'Windy',
        'workers_count', 80,
        'work_completed', 'Installed 22 unitized DGU panels on Tower A Level 3 and erected 520 sq.m cuplock staging on Tower B.',
        'materials_used', '22 DGU facade units, EPDM weather gaskets, structural silicone',
        'delays_problems', 'Crane glazing lift paused 45 minutes due to high afternoon wind gusts.'
      ),
      now() - interval '12 days', true
    ),
    (
      v_site_bengaluru, v_manager_id, 'report',
      'Daily Site Report — Tower A Level 5 PT Stressing',
      '78 workers on site (Clear / Sunny). Stressed and grouted 38 post-tensioning tendons on Level 5.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 17, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 78,
        'work_completed', 'Completed mono-strand jacking on 38 PT tendons after cube strength hit 32 MPa; cast podium pump plinths.',
        'materials_used', '24 bags non-shrink PT grout, wedges, 14.5 m³ M30 RMC',
        'delays_problems', 'None reported'
      ),
      now() - interval '17 days', true
    ),

    -- Hyderabad Bridge (4 reports + 1 document)
    (
      v_site_hyderabad, v_manager_id, 'report',
      'Daily Site Report — Span S4 Grouting & Crash Barrier',
      '74 workers on site (Clear / Sunny). Completed Span S4 post-tensioning grouting and slipformed 68m crash barrier.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 1, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 74,
        'work_completed', 'Stressed and grouted 16 PT tendons on Span S4 at 100% pressure hold; slipformed 68m West crash barrier.',
        'materials_used', '36 bags non-shrink PT grout, 18 m³ M40 slipform concrete',
        'delays_problems', 'Minor 8mm slipform rail drift corrected at chainage 1+240.'
      ),
      now() - interval '1 day', true
    ),
    (
      v_site_hyderabad, v_manager_id, 'report',
      'Daily Site Report — Deck Waterproofing & Expansion Joint',
      '68 workers on site (High Heat). Laid 640 sq.m SBS deck membrane and anchored Span S3 expansion joint.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 4, 'YYYY-MM-DD'),
        'weather', 'High Heat',
        'workers_count', 68,
        'work_completed', 'Torch-applied 640 sq.m SBS bituminous waterproofing across Span S3 and installed 18.5m elastomeric expansion joint.',
        'materials_used', '68 rolls SBS membrane, bituminous primer, 18.5m strip-seal joint',
        'delays_problems', 'None reported'
      ),
      now() - interval '4 days', true
    ),
    (
      v_site_hyderabad, v_manager_id, 'report',
      'Daily Site Report — Span S4 Box Girder Pour',
      '82 workers on site (Clear / Sunny). Continuous 112 m³ M45 deck concrete pour completed without cold joints.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 7, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 82,
        'work_completed', 'Placed 112 m³ M45 concrete across Span S4 top flange and webs using 42m boom placer.',
        'materials_used', '112 m³ M45 RMC, 18.6 MT CRS Fe550D rebar, curing hessian',
        'delays_problems', 'None reported'
      ),
      now() - interval '7 days', true
    ),
    (
      v_site_hyderabad, v_manager_id, 'report',
      'Daily Site Report — Abutment A2 & Bearing Grouting',
      '64 workers on site (Partly Cloudy). Poured Abutment A2 approach slab and grouted Pier P-08 bearings.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 13, 'YYYY-MM-DD'),
        'weather', 'Partly Cloudy',
        'workers_count', 64,
        'work_completed', 'Poured 48 m³ M35 approach slab at Abutment A2 and grouted 4 POT-PTFE bearings on Pier P-08.',
        'materials_used', '48 m³ M35 RMC, 4 POT-PTFE bearings, 16 bags high-strength grout',
        'delays_problems', 'Traffic diversion shifted 20m south for crane outrigger clearance.'
      ),
      now() - interval '13 days', true
    ),
    (
      v_site_hyderabad, v_manager_id, 'document',
      'Span S4 Post-Tensioning Elongation & Grout Certificate',
      'Signed jack calibration and tendon elongation sheet verified by Highway Authority consultant.',
      null, null, now() - interval '15 days', true
    ),

    -- Coimbatore Mall (4 reports + 1 document)
    (
      v_site_coimbatore, v_manager_id, 'report',
      'Daily Site Report — Raft Zone R3 Concrete Pour',
      '44 workers on site (Clear / Sunny). Completed 96 m³ M35 raft pour and tied 14.2 MT reinforcement.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 44,
        'work_completed', 'Poured 96 m³ M35 sulphate-resistant concrete in Raft Zone R3 and aligned 185 sq.m West retaining wall forms.',
        'materials_used', '96 m³ M35 RMC, 14.2 MT Fe550D rebar, PVC waterstop coils',
        'delays_problems', 'Lift Pit P2 waterstop junction flagged for re-weld before wall pour.'
      ),
      now() - interval '4 hours', true
    ),
    (
      v_site_coimbatore, v_manager_id, 'report',
      'Daily Site Report — Under-Raft Waterproofing & PCC',
      '38 workers on site (Partly Cloudy). Seam-welded 480 sq.m HDPE membrane and poured 38 m³ PCC.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 5, 'YYYY-MM-DD'),
        'weather', 'Partly Cloudy',
        'workers_count', 38,
        'work_completed', 'Laid 480 sq.m blind-side HDPE waterproofing membrane over 38 m³ M15 PCC leveling course in Zone R3.',
        'materials_used', '480 sq.m HDPE membrane, 38 m³ M15 PCC, seam tape',
        'delays_problems', 'Minor seepage near East Pile #19 being pumped out cleanly.'
      ),
      now() - interval '5 days', true
    ),
    (
      v_site_coimbatore, v_manager_id, 'report',
      'Daily Site Report — Pile Head Trimming & Dewatering',
      '34 workers on site (Light Rain). Trimmed 26 secant pile heads and laid 130m French drain.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 9, 'YYYY-MM-DD'),
        'weather', 'Light Rain',
        'workers_count', 34,
        'work_completed', 'Chipped 26 secant pile heads to cut-off datum and trenched 130m perforated basement French drain.',
        'materials_used', '130m 160mm perforated HDPE pipe, 20mm filter aggregate, geotextile',
        'delays_problems', '60-minute afternoon rain pause; 6 dewatering pumps kept excavation dry.'
      ),
      now() - interval '9 days', true
    ),
    (
      v_site_coimbatore, v_manager_id, 'report',
      'Daily Site Report — Piling Rig & Lift Pit Pour',
      '36 workers on site (Clear / Sunny). Completed 8 bored piles on Grid F1-F6 and poured Lift Pit P1-P2.',
      null,
      jsonb_build_object(
        'report_date', to_char(current_date - 16, 'YYYY-MM-DD'),
        'weather', 'Clear / Sunny',
        'workers_count', 36,
        'work_completed', 'Bored and concreted 8 rock-socketed piles (800mm dia) and poured 28.5 m³ concrete for Lift Pit P1-P2.',
        'materials_used', '28.5 m³ M35 RMC, bentonite slurry, tremie seals, 210m copper earthing',
        'delays_problems', 'None reported'
      ),
      now() - interval '16 days', true
    ),
    (
      v_site_coimbatore, v_manager_id, 'document',
      'Geotechnical Borehole Log Rev C',
      'Updated rock socket bearing capacity report submitted for basement retaining wall design.',
      null, null, now() - interval '18 days', true
    );

  -- Safety net: clear any notifications created during this script execution
  delete from public.notifications
   where created_at >= v_run_started_at;

  -- Re-enable the triggers
  foreach v_pair slice 1 in array v_trigger_list loop
    if exists (
      select 1
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = v_pair[1]
        and t.tgname = v_pair[2]
        and not t.tgisinternal
    ) then
      execute format('alter table public.%I enable trigger %I', v_pair[1], v_pair[2]);
    end if;
  end loop;
end;
$$;

commit;
