import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { RetryBanner } from "@/components/retry-banner"
import { TeamManagementTable } from "@/components/team/team-management-table"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  isDemoManagerRole,
  isManagerNavigationRole,
  maskEmail,
  type ProfileRecord,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function TeamSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-44" />
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

async function TeamContent() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: ownProfile } = await supabase
    .from("profiles")
    .select("role, assigned_site_id")
    .eq("id", user.id)
    .maybeSingle()

  const role =
    ownProfile?.role ??
    (typeof user.user_metadata?.role === "string"
      ? user.user_metadata.role
      : "engineer")

  if (!isManagerNavigationRole(role)) {
    if (ownProfile?.assigned_site_id) {
      redirect(`/sites/${ownProfile.assigned_site_id}`)
    }
    redirect("/sites")
  }

  const isDemoManager = isDemoManagerRole(role)

  const [profilesResult, sitesResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, email, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase.from("sites").select("id, name").order("name", { ascending: true }),
  ])

  let profiles = (profilesResult.data ?? []) as ProfileRecord[]
  let profilesError = profilesResult.error?.message ?? null
  let migrationNotice: string | null = null

  if (profilesResult.error) {
    const fallbackProfiles = await supabase
      .from("profiles")
      .select("id, full_name, email, role, assigned_site_id, created_at")
      .order("created_at", { ascending: true })

    if (!fallbackProfiles.error) {
      profiles = (fallbackProfiles.data ?? []) as ProfileRecord[]
      profilesError = null
      migrationNotice =
        "Run supabase/permissions-migration.sql in your Supabase SQL Editor to enable per-engineer permission columns and RLS enforcement."
    }
  }

  const queryError = profilesError ?? sitesResult.error?.message ?? null

  if (queryError) {
    return (
      <RetryBanner
        title="Could not load team directory"
        message={queryError}
      />
    )
  }

  const sites = (sitesResult.data ?? []) as SiteSummary[]
  const sanitizedProfiles = isDemoManager
    ? profiles.map((p) => ({
        ...p,
        email: maskEmail(p.email),
      }))
    : profiles

  return (
    <TeamManagementTable
      initialProfiles={sanitizedProfiles}
      sites={sites}
      currentUserId={user.id}
      migrationNotice={migrationNotice}
      readOnly={isDemoManager}
    />
  )
}

export default function TeamPage() {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent />
    </Suspense>
  )
}
