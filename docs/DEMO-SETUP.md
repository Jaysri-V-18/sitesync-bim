# SiteSync BIM — Read-Only Demo Setup Guide

Follow these steps in order to set up the read-only **Manager Demo** (`demo-manager@sitesync.io`) without using a Supabase `service_role` key.

## Prerequisites

1. In your **Supabase Dashboard → Authentication → Providers → Email**, make sure **Confirm email** is turned **OFF** (or confirm the demo user manually under **Authentication → Users** after running the setup script).
2. Confirm your `.env.local` includes your Supabase project URL, anon key, and the demo credentials:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_DEMO_MANAGER_EMAIL=demo-manager@sitesync.io`
   - `NEXT_PUBLIC_DEMO_MANAGER_PASSWORD=demomgr123`
   *(Placeholders are documented in `.env.local.example`.)*

## Step-by-Step Setup Order

Run the following SQL files in your **Supabase Dashboard → SQL Editor**, in this exact order:

1. `supabase/cost-approval-migration.sql`
2. `supabase/settings-migration.sql`
3. `supabase/manager-demo-migration.sql`

Next, create the demo manager Auth account using the public anon signup script from your project root (PowerShell):

4. Run:
   ```powershell
   npm.cmd run setup:demo-manager
   ```

Finally, promote the newly created profile to `demo_manager` in the **Supabase SQL Editor**:

5. Run `supabase/promote-demo-manager.sql`

*(Safe to re-run: it sets `role = 'demo_manager'`, clears `assigned_site_id`, disables all six engineer permission flags, and prints a notice if the profile does not exist yet.)*

## Production (Vercel)

To show **Try the manager demo** and **Try the engineer demo** on your live site, add the matching environment variables in **Vercel Project Settings → Environment Variables** and redeploy:

- `NEXT_PUBLIC_DEMO_EMAIL` & `NEXT_PUBLIC_DEMO_PASSWORD` (engineer demo)
- `NEXT_PUBLIC_DEMO_MANAGER_EMAIL` & `NEXT_PUBLIC_DEMO_MANAGER_PASSWORD` (manager demo)
