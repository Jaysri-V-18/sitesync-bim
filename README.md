# SiteSync BIM

Multi-site construction management platform connecting project managers and field engineers around live progress tracking, structured daily reports, issue management, real-time alerts, and an interactive in-browser 3D BIM (IFC) viewer.

## What SiteSync BIM Does

- **Public Product Landing Page (`/`)**: Introduces platform capabilities and routes signed-in users straight to `/dashboard`.
- **Manager Portfolio Dashboard (`/dashboard`)**: KPI cards (Total Sites, Active Sites, Open Issues, Critical Issues), site progress cards, a **Add New Site** modal, and a unified cross-site activity feed.
- **Per-Site Workspace (`/sites/[id]`)**:
  - **Overview**: Editable site completion percentage (auto-recorded to `progress_history`), schedule timeline, and assigned site engineers.
  - **Updates & Daily Reports**: Mobile-friendly multi-photo / camera capture uploads (`site-files` bucket), photo lightbox, and a **New Daily Report** modal storing structured weather, manpower, work completed, materials, and delays (`report_data` JSONB) with an expandable report card.
  - **Issues**: Filterable site issue list with status updates, photo attachments, and click-to-focus navigation straight to the 3D BIM element.
  - **3D Model**: Client-side IFC viewer powered by `@thatopen/components`, `@thatopen/fragments`, `web-ifc` WASM, and `three.js` with element property inspection, wireframe, isolate/hide/show-all, section planes, BIM-linked issue creation, and severity-based element coloring (`#ef4444` critical/high, `#f97316` medium, `#eab308` low).
- **Global Issues (`/issues`)**: Manager view across all sites with site, severity, and status filters, search, and inline status changes.
- **Reports & Analytics (`/reports`)**: Manager-only Recharts analytics (progress over time, issues by severity, weekly opened vs. resolved issues, weekly reports per site) with a site filter and client-side **Export PDF** weekly summary generator (`jsPDF`) including up to 4 recent site photos.
- **Team Management (`/team`)**: Manager directory to assign engineers to specific sites and switch user roles.
- **Real-time In-App Notifications**: Top-bar bell with unread count badge, Supabase Realtime live updates, click-to-open navigation, and "Mark all as read".
- **Role-Based Access & Guards**: Custom `404` page (`not-found.tsx`) and `/no-access` page for engineers opening an unassigned site.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack, Cache Components) + TypeScript
- **Styling & UI**: Tailwind CSS v4, shadcn/ui + Base UI, Lucide icons, Sonner toasts, `next-themes`
- **Backend & Auth**: Supabase (Auth, PostgreSQL with Row-Level Security, Storage buckets, Realtime)
- **3D BIM Engine**: `@thatopen/components`, `@thatopen/components-front`, `@thatopen/fragments`, `web-ifc`, `three`
- **Charts & PDF**: `recharts`, `jspdf`

## Setup Steps

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.local.example` to `.env.local` in the project root:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
   *(Never commit `.env.local`; it is excluded in `.gitignore`.)*

3. **Verify static WASM & worker assets**:
   Ensure `public/` contains `web-ifc.wasm`, `web-ifc-mt.wasm`, and `fragments-worker.mjs` (already included in this repo) so the 3D BIM viewer parses `.ifc` models locally without external CDNs.

4. **Run Supabase SQL scripts** (see order below).

5. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public Supabase anon/publishable key (safe for browser use alongside RLS) |

No `SUPABASE_SERVICE_ROLE_KEY` is used or required in the Next.js app.

## Running Supabase SQL Files (In Order)

Open your **Supabase Dashboard → SQL Editor → New query** and run these scripts **in exact order**:

1. `supabase/schema.sql` — Creates core tables (`sites`, `profiles`, `site_updates`, `issues`), RLS helper functions & policies, signup profile trigger (`on_auth_user_created`), and private storage buckets (`site-files`, `ifc-models`) with folder-scoped policies.
2. `supabase/team-migration.sql` — Adds `profiles.email`, keeps signup email synced, and tightens profile update RLS to managers only.
3. `supabase/issues-migration.sql` — Adds `issues.photo_url` and ensures issue creation/status update RLS for managers and assigned engineers.
4. `supabase/reports-notifications-migration.sql` — Adds `site_updates.report_data`, `issues.resolved_at`, `progress_history` (with auto-tracking trigger and seeded history), `notifications` table + triggers, and enables Supabase Realtime on `notifications`.
5. `supabase/daily-work-costs-migration.sql` — Adds `sites.budget` & alert flags, creates `daily_tasks` and `cost_entries` tables with RLS policies, adds 80%/100% budget threshold notification triggers, and seeds sample budgets, daily tasks, and cost entries.
6. `supabase/seed.sql` — Seeds the 4 demo sites (`Chennai Metro Tower`, `Bengaluru Tech Park`, `Hyderabad Bridge`, `Coimbatore Mall`), 6-week `progress_history`, sample daily reports, updates, and issues. **Safe to run multiple times** (`ON CONFLICT DO NOTHING`). Run it again after creating your first manager account if no profile existed during the first run.

## Creating Demo Accounts (Manager & Engineer)

Do **not** insert users directly into `auth.users` via SQL. Create accounts cleanly through the app UI:

1. **Create a Demo Manager**:
   - Visit `/signup`.
   - Enter name (e.g., `Priya Nair`), email (e.g., `manager@sitesync.dev`), and password.
   - Select **Manager** as the role and submit.
   - *(If you ran `seed.sql` before signing up, re-run `supabase/seed.sql` in the SQL Editor now so sample reports and issues attach to your manager profile.)*

2. **Create a Demo Site Engineer**:
   - Sign out (or open a private/incognito window) and visit `/signup`.
   - Enter name (e.g., `Arjun Kumar`), email (e.g., `engineer@sitesync.dev`), and password.
   - Select **Site Engineer** as the role and submit.

3. **Assign the Engineer to a Site**:
   - **Option A (In-app UI)**: Log in as the Manager, open **Team** (`/team`), and pick a site (such as `Chennai Metro Tower`) in the engineer's **Assigned Site** dropdown.
   - **Option B (SQL Editor)**: Run the following in the Supabase SQL Editor (replace the email if you used a different one):
     ```sql
     update public.profiles
     set assigned_site_id = '11111111-1111-4111-8111-111111111101' -- Chennai Metro Tower
     where email = 'engineer@sitesync.dev';
     ```
     *(Available demo site IDs: `...1101` Chennai Metro Tower, `...1102` Bengaluru Tech Park, `...1103` Hyderabad Bridge, `...1104` Coimbatore Mall.)*

## Verification Scripts

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Known Limitations

- **Supabase Email Confirmation**: If "Confirm email" is enabled in your Supabase Auth settings, newly signed-up demo users must verify their email before logging in (or disable "Confirm email" under *Authentication → Providers → Email* for faster local demos).
- **Client-Side BIM Memory**: IFC parsing and Three.js rendering run inside the user's browser (`web-ifc` WASM + WebGL); very large IFC models (>150 MB) may load slowly on low-memory mobile devices.
- **Offline / Storage Signing in PDF Export**: The weekly **Export PDF** button downloads signed image URLs from `site-files` in the browser; photos that fail to fetch or decode are skipped gracefully while the text report still exports.
- **Realtime Requirement**: Live bell notifications require `supabase/reports-notifications-migration.sql` (which adds `public.notifications` to `supabase_realtime`).
