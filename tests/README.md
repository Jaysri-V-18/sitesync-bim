# SiteSync BIM — Security & RLS Test Suite

Automated database and storage security tests executed directly against Supabase using `@supabase/supabase-js` and **only the public `NEXT_PUBLIC_SUPABASE_ANON_KEY`** (never `service_role`).

## Prerequisites

1. Run these SQL files in **Supabase Dashboard → SQL Editor** in order (if not already run):
   - `supabase/schema.sql`, `supabase/team-migration.sql`, `supabase/issues-migration.sql`, `supabase/reports-notifications-migration.sql`, `supabase/daily-work-costs-migration.sql`, `supabase/permissions-migration.sql`
   - `supabase/cost-approval-migration.sql`
   - `supabase/settings-migration.sql`
   - `supabase/manager-demo-migration.sql`
   - `supabase/security-fixes.sql`
   - `supabase/seed.sql` (provides *Chennai Metro Tower* and *Bengaluru Tech Park*)
   - Set up the demo manager (`npm.cmd run setup:demo-manager` + `supabase/promote-demo-manager.sql`)
2. Make sure **Confirm email** is turned **OFF** in **Supabase Dashboard → Authentication → Providers → Email** so the setup script and public signup escalation check do not block on email confirmation.

## Quick Setup & Run Steps

1. Create the three test engineer accounts (`cost@test.sitesync.io`, `reports@test.sitesync.io`, `other@test.sitesync.io`):
   ```powershell
   npm.cmd run setup:test-accounts
   ```
2. Run `supabase/setup-test-accounts.sql` in the **Supabase SQL Editor** to assign their sites and permission flags.
3. Open `tests/.env.test` and fill in your real manager email and password for `TEST_MANAGER_EMAIL` and `TEST_MANAGER_PASSWORD`. *(The demo and test engineer accounts are already filled in; `/tests/.env.test` is ignored by git.)*
4. Run the security test suite:
   ```powershell
   npm.cmd run test:security
   ```

## Notes

- All rows and storage objects created by the suite are prefixed with `[SECURITY-TEST]` and cleaned up automatically when the run finishes.
- The public signup escalation check registers two temporary test users via public `signUp` to confirm `handle_new_user()` forces `role = 'engineer'` and all six permissions `false`. You can periodically delete `[SECURITY-TEST]` auth users in **Supabase Dashboard → Authentication → Users**.
- Exits with code `0` if every check passes, or `1` if any check fails.
