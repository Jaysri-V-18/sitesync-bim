# SiteSync BIM — Security & RLS Test Suite

Automated database & storage security tests executed directly against Supabase using `@supabase/supabase-js` and **only the public `NEXT_PUBLIC_SUPABASE_ANON_KEY`** (never `service_role`).

## 1. Prerequisites

Run these SQL migrations in **Supabase Dashboard → SQL Editor** in order before running tests:

1. `supabase/schema.sql`, `supabase/team-migration.sql`, `supabase/issues-migration.sql`, `supabase/reports-notifications-migration.sql`, `supabase/daily-work-costs-migration.sql`, `supabase/permissions-migration.sql`
2. `supabase/cost-approval-migration.sql`
3. `supabase/settings-migration.sql`
4. `supabase/manager-demo-migration.sql`
5. `supabase/security-fixes.sql` *(tightens Storage MIME/size limits, anon table grants, and profile guards)*

Make sure **Confirm email** is turned **OFF** in **Supabase Dashboard → Authentication → Providers → Email** so the public signup security test can inspect the newly created user's `profiles` row immediately.

## 2. Create the 6 Test Accounts

You need 6 accounts across two sites (**Site A** and **Site B**):

1. **Manager** (`role = 'manager'`): your existing manager account.
2. **Demo Manager** (`role = 'demo_manager'`): created via `npm.cmd run setup:demo-manager` and promoted with `supabase/promote-demo-manager.sql`.
3. **View-only Engineer** (Site A): e.g. `demo@sitesync.io`, assigned to Site A with all 6 permission flags `false`.
4. **Cost-only Engineer** (Site A): sign up at `/signup` (or Dashboard → Authentication → Users), assign to **Site A**, enable only `can_manage_costs` (`Costs`).
5. **Reporting-only Engineer** (Site A): sign up at `/signup`, assign to **Site A**, enable only `can_submit_reports` (`Reports`).
6. **Other-Site Engineer** (Site B): sign up at `/signup`, assign to **Site B** (any site different from Site A).

## 3. Configure `/tests/.env.test`

Copy the example file and enter the emails and passwords:

```powershell
Copy-Item tests\.env.test.example tests\.env.test
```

Edit `tests\.env.test` with the credentials for the 6 accounts. Supabase URL and public anon key are read automatically from `.env.local`.

> `/tests/.env.test` is listed in `.gitignore` and must never be committed.

## 4. Run the Security Tests

```powershell
npm.cmd run test:security
```

- All created rows use `[SECURITY-TEST]` prefixes and are cleaned up automatically when the run finishes.
- Note: the public signup test registers two throwaway auth users (`sec-test-mgr-*` and `sec-test-dmgr-*`) via public `signUp` to confirm `handle_new_user()` forces `role = 'engineer'` and all permissions `false`. You can periodically prune `[SECURITY-TEST]` auth users in **Supabase Dashboard → Authentication → Users** if desired.
- Exits with code `0` if every check passes, or `1` if any check fails.
