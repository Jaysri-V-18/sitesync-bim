import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_NOTIFICATION_PREFERENCES,
  isDemoManagerRole,
  isManagerNavigationRole,
  maskEmail,
  resolveEngineerPermissions,
  type AppSettingsRecord,
  type NotificationPreferences,
  type ProfileRecord,
  type UserRole,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-col gap-6 md:flex-row">
        <Skeleton className="h-64 w-full md:w-56" />
        <Card className="flex-1">
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-10 w-36" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

async function SettingsContent() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  let migrationNotice: string | null = null

  const { data: fullProfile, error: fullProfileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress, notify_critical_issues, notify_daily_reports, notify_issue_status, notify_budget_alerts, notify_cost_approvals, is_demo_account, created_at"
    )
    .eq("id", user.id)
    .maybeSingle()

  let profile = fullProfile as ProfileRecord | null

  if (fullProfileError) {
    migrationNotice =
      "Run supabase/settings-migration.sql in your Supabase SQL Editor to enable notification preferences and workspace settings."

    const { data: permProfile, error: permError } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress, created_at"
      )
      .eq("id", user.id)
      .maybeSingle()

    if (!permError) {
      profile = permProfile as ProfileRecord | null
    } else {
      const { data: basicProfile } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, assigned_site_id, created_at")
        .eq("id", user.id)
        .maybeSingle()
      profile = basicProfile as ProfileRecord | null
    }
  }

  const rawRole = profile?.role ?? user.user_metadata?.role
  const role: UserRole =
    rawRole === "manager"
      ? "manager"
      : rawRole === "demo_manager"
        ? "demo_manager"
        : "engineer"
  const isManagerView = isManagerNavigationRole(role)
  const isDemoManager = isDemoManagerRole(role)
  const rawEmail = user.email ?? profile?.email ?? ""
  const displayEmail = isDemoManager ? maskEmail(rawEmail) : rawEmail
  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : ""
  const fullName =
    profile?.full_name || metaName || rawEmail.split("@")[0] || "User"

  const permissions = resolveEngineerPermissions(
    profile,
    role === "manager"
  )

  const initialNotifications: NotificationPreferences = {
    notify_critical_issues:
      profile?.notify_critical_issues ??
      DEFAULT_NOTIFICATION_PREFERENCES.notify_critical_issues,
    notify_daily_reports:
      profile?.notify_daily_reports ??
      DEFAULT_NOTIFICATION_PREFERENCES.notify_daily_reports,
    notify_issue_status:
      profile?.notify_issue_status ??
      DEFAULT_NOTIFICATION_PREFERENCES.notify_issue_status,
    notify_budget_alerts:
      profile?.notify_budget_alerts ??
      DEFAULT_NOTIFICATION_PREFERENCES.notify_budget_alerts,
    notify_cost_approvals:
      profile?.notify_cost_approvals ??
      DEFAULT_NOTIFICATION_PREFERENCES.notify_cost_approvals,
  }

  const assignedSiteId = profile?.assigned_site_id ?? null

  const [siteResult, appSettingsResult, pendingResult] = await Promise.all([
    assignedSiteId
      ? supabase
          .from("sites")
          .select("name")
          .eq("id", assignedSiteId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("app_settings")
      .select("id, company_name, budget_warn_percent, budget_limit_percent")
      .eq("id", 1)
      .maybeSingle(),
    isManagerView
      ? supabase
          .from("cost_entries")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
      : Promise.resolve({ count: 0, error: null }),
  ])

  const assignedSiteName = siteResult.data?.name ?? null

  if (appSettingsResult.error && !migrationNotice) {
    migrationNotice =
      "Run supabase/settings-migration.sql in your Supabase SQL Editor to enable workspace settings and budget thresholds."
  }

  const initialAppSettings: AppSettingsRecord =
    !appSettingsResult.error && appSettingsResult.data
      ? (appSettingsResult.data as AppSettingsRecord)
      : DEFAULT_APP_SETTINGS

  const pendingApprovalsCount =
    !pendingResult.error && typeof pendingResult.count === "number"
      ? pendingResult.count
      : 0

  const configuredDemoEmail =
    process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim().toLowerCase() ?? ""
  const configuredDemoManagerEmail =
    process.env.NEXT_PUBLIC_DEMO_MANAGER_EMAIL?.trim().toLowerCase() ?? ""
  const serverIsDemoAccount = Boolean(
    isDemoManager ||
      profile?.is_demo_account ||
      (configuredDemoEmail &&
        rawEmail.trim().toLowerCase() === configuredDemoEmail) ||
      (configuredDemoManagerEmail &&
        rawEmail.trim().toLowerCase() === configuredDemoManagerEmail)
  )

  return (
    <ProfileSettingsForm
      userId={user.id}
      email={displayEmail}
      initialFullName={fullName}
      role={role}
      assignedSiteId={assignedSiteId}
      assignedSiteName={assignedSiteName}
      permissions={permissions}
      initialNotifications={initialNotifications}
      initialAppSettings={initialAppSettings}
      pendingApprovalsCount={pendingApprovalsCount}
      serverIsDemoAccount={serverIsDemoAccount}
      migrationNotice={migrationNotice}
    />
  )
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  )
}
