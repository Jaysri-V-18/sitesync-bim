import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { ApprovalsQueue } from "@/components/approvals/approvals-queue"
import { RetryBanner } from "@/components/retry-banner"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  extractAuthorName,
  extractSiteName,
  isDemoManagerRole,
  isManagerNavigationRole,
  roundCurrency,
  type CostEntryRecord,
  type CostEntryWithSite,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function ApprovalsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

async function ApprovalsContent({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>
}) {
  await connection()
  const query = await searchParams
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
      redirect(`/sites/${ownProfile.assigned_site_id}?tab=costs`)
    }
    redirect("/sites")
  }

  const isDemoManager = isDemoManagerRole(role)

  const [pendingResult, sitesResult] = await Promise.all([
    supabase
      .from("cost_entries")
      .select(
        "id, site_id, work_date, category, description, amount, quantity, unit, status, approved_by, approved_at, rejection_reason, created_by, created_at, sites(name), profiles!created_by(full_name)"
      )
      .eq("status", "pending")
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("sites").select("id, name").order("name", { ascending: true }),
  ])

  let migrationNotice: string | null = null
  let rawPending = (pendingResult.data ?? []) as CostEntryRecord[]

  if (pendingResult.error) {
    // Check if the table exists without the approval status column yet
    const probeResult = await supabase
      .from("cost_entries")
      .select("id")
      .limit(1)

    if (probeResult.error) {
      return (
        <RetryBanner
          title="Could not load pending cost approvals"
          message={pendingResult.error.message}
        />
      )
    }

    rawPending = []
    migrationNotice =
      "Run supabase/cost-approval-migration.sql in your Supabase SQL Editor to enable cost entry approval status tracking."
  }

  if (sitesResult.error) {
    return (
      <RetryBanner
        title="Could not load sites"
        message={sitesResult.error.message}
      />
    )
  }

  const entries: CostEntryWithSite[] = rawPending.map((item) => ({
    ...item,
    amount: roundCurrency(Number(item.amount ?? 0)),
    authorName: extractAuthorName(item.profiles),
    siteName: extractSiteName(item.sites),
  }))

  const sites = (sitesResult.data ?? []) as SiteSummary[]

  return (
    <ApprovalsQueue
      key={entries
        .map((e) => `${e.id}:${e.amount}:${e.work_date}:${e.description}`)
        .join("|")}
      initialEntries={entries}
      sites={sites}
      currentUserId={user.id}
      initialSiteFilter={query.site?.trim() || "all"}
      migrationNotice={migrationNotice}
      readOnly={isDemoManager}
    />
  )
}

export default function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>
}) {
  return (
    <Suspense fallback={<ApprovalsSkeleton />}>
      <ApprovalsContent searchParams={searchParams} />
    </Suspense>
  )
}
