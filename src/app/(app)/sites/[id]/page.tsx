import { Suspense } from "react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { connection } from "next/server"
import { ArrowLeft, Calendar, MapPin } from "lucide-react"
import { RetryBanner } from "@/components/retry-banner"
import {
  SiteDetailTabs,
  type SiteTabKey,
} from "@/components/sites/site-detail-tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  extractAuthorName,
  formatShortDate,
  getCurrentTimestampMs,
  getFileDisplayName,
  isDemoManagerRole,
  isImagePath,
  isManagerNavigationRole,
  isRealManagerRole,
  maskEmail,
  parseSiteFilePaths,
  resolveEngineerPermissions,
  roundCurrency,
  SITE_STATUS_META,
  type CostEntryRecord,
  type CostEntryWithAuthor,
  type DailyTaskRecord,
  type DailyTaskWithAuthor,
  type IssueRecord,
  type IssueWithDetails,
  type ProfileRecord,
  type ResolvedSiteFile,
  type SiteRecord,
  type SiteSummary,
  type SiteUpdateRecord,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function SiteDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-10 w-80 max-w-full" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}

function normalizeTab(rawTab: string | undefined): SiteTabKey {
  if (
    rawTab === "overview" ||
    rawTab === "daily-log" ||
    rawTab === "costs" ||
    rawTab === "updates" ||
    rawTab === "issues" ||
    rawTab === "model"
  ) {
    return rawTab
  }
  return "overview"
}

async function SiteDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string; element?: string }>
}) {
  await connection()
  const renderedAtMs = getCurrentTimestampMs()
  const [{ id: siteId }, query] = await Promise.all([params, searchParams])
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: rawProfile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress, created_at"
    )
    .eq("id", user.id)
    .maybeSingle()

  let profile = rawProfile as ProfileRecord | null
  let permissionsMigrated = !profileError
  if (profileError) {
    const { data: fallbackProfile } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, assigned_site_id, created_at")
      .eq("id", user.id)
      .maybeSingle()
    profile = fallbackProfile as ProfileRecord | null
    permissionsMigrated = false
  }

  const role =
    profile?.role ??
    (typeof user.user_metadata?.role === "string"
      ? user.user_metadata.role
      : "engineer")
  const canViewManager = isManagerNavigationRole(role)
  const isRealManager = isRealManagerRole(role)
  const isDemoManager = isDemoManagerRole(role)
  const permissions = resolveEngineerPermissions(
    profile,
    isRealManager || (!isDemoManager && !permissionsMigrated)
  )

  // Enforce engineer permission: can only open their assigned site
  if (!canViewManager) {
    if (!profile?.assigned_site_id) {
      redirect("/sites")
    }
    if (profile.assigned_site_id !== siteId) {
      redirect("/no-access")
    }
  }

  const [
    siteResult,
    updatesResult,
    issuesResult,
    dailyTasksResult,
    costEntriesResult,
    engineersResult,
    sitesListResult,
  ] = await Promise.all([
    supabase
      .from("sites")
      .select(
        "id, name, location, client, start_date, end_date, status, progress_percent, budget, ifc_file_url, created_at"
      )
      .eq("id", siteId)
      .maybeSingle(),
    supabase
      .from("site_updates")
      .select(
        "id, site_id, author_id, type, title, description, file_url, report_data, created_at, profiles(full_name)"
      )
      .eq("site_id", siteId)
      .order("created_at", { ascending: false }),
    supabase
      .from("issues")
      .select(
        "id, site_id, created_by, title, description, severity, status, ifc_element_id, photo_url, created_at, profiles(full_name)"
      )
      .eq("site_id", siteId)
      .order("created_at", { ascending: false }),
    supabase
      .from("daily_tasks")
      .select(
        "id, site_id, work_date, task_title, description, quantity, unit, status, created_by, created_at, profiles(full_name)"
      )
      .eq("site_id", siteId)
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("cost_entries")
      .select(
        "id, site_id, work_date, category, description, amount, quantity, unit, status, approved_by, approved_at, rejection_reason, created_by, created_at, profiles!created_by(full_name), approver:profiles!approved_by(full_name)"
      )
      .eq("site_id", siteId)
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false }),
    canViewManager
      ? supabase
          .from("profiles")
          .select(
            "id, full_name, email, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress, created_at"
          )
          .eq("role", "engineer")
          .order("full_name", { ascending: true })
      : Promise.resolve({ data: [] as ProfileRecord[], error: null }),
    canViewManager
      ? supabase
          .from("sites")
          .select("id, name")
          .order("name", { ascending: true })
      : Promise.resolve({ data: [] as SiteSummary[] }),
  ])

  let site = siteResult.data as SiteRecord | null
  let workCostMigrationNotice: string | null = null

  if (siteResult.error) {
    const fallbackSite = await supabase
      .from("sites")
      .select(
        "id, name, location, client, start_date, end_date, status, progress_percent, ifc_file_url, created_at"
      )
      .eq("id", siteId)
      .maybeSingle()

    if (fallbackSite.error) {
      return (
        <RetryBanner
          title="Could not load construction site"
          message={fallbackSite.error.message}
        />
      )
    }
    site = fallbackSite.data as SiteRecord | null
    workCostMigrationNotice =
      "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost tracking."
  }

  let rawCostEntries = (costEntriesResult.data ?? []) as CostEntryRecord[]

  if (
    !workCostMigrationNotice &&
    (dailyTasksResult.error || costEntriesResult.error)
  ) {
    if (costEntriesResult.error) {
      const fallbackCosts = await supabase
        .from("cost_entries")
        .select(
          "id, site_id, work_date, category, description, amount, quantity, unit, created_by, created_at, profiles(full_name)"
        )
        .eq("site_id", siteId)
        .order("work_date", { ascending: false })
        .order("created_at", { ascending: false })

      if (!fallbackCosts.error) {
        rawCostEntries = (fallbackCosts.data ?? []) as CostEntryRecord[]
        workCostMigrationNotice =
          "Run supabase/cost-approval-migration.sql in your Supabase SQL Editor to enable cost entry approvals."
      } else {
        workCostMigrationNotice =
          "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost tracking."
      }
    } else {
      workCostMigrationNotice =
        "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost tracking."
    }
  }

  if (!site) {
    notFound()
  }

  const rawDailyTasks = (dailyTasksResult.data ?? []) as DailyTaskRecord[]

  const dailyTasksWithAuthor: DailyTaskWithAuthor[] = rawDailyTasks.map(
    (task) => ({
      ...task,
      authorName: extractAuthorName(task.profiles),
    })
  )

  const costEntriesWithAuthor: CostEntryWithAuthor[] = rawCostEntries.map(
    (entry) => {
      const approverRaw = Array.isArray(entry.approver)
        ? entry.approver[0]?.full_name
        : entry.approver?.full_name
      return {
        ...entry,
        amount: roundCurrency(Number(entry.amount ?? 0)),
        authorName: extractAuthorName(entry.profiles),
        approvedByName: approverRaw?.trim() || undefined,
      }
    }
  )

  let rawUpdates = (updatesResult.data ?? []) as SiteUpdateRecord[]
  if (updatesResult.error) {
    const fallbackUpdates = await supabase
      .from("site_updates")
      .select(
        "id, site_id, author_id, type, title, description, file_url, created_at, profiles(full_name)"
      )
      .eq("site_id", siteId)
      .order("created_at", { ascending: false })
    rawUpdates = (fallbackUpdates.data ?? []) as SiteUpdateRecord[]
  }
  const rawIssues = (issuesResult.data ?? []) as IssueRecord[]

  // Batch-sign private 'site-files' storage paths for updates and issue photos,
  // and sign 'ifc-models' path for the 3D BIM viewer if present.
  const storagePathsToSign = Array.from(
    new Set([
      ...rawUpdates.flatMap((update) =>
        parseSiteFilePaths(update.file_url).filter(
          (path) => !path.startsWith("http://") && !path.startsWith("https://")
        )
      ),
      ...rawIssues
        .map((issue) => issue.photo_url)
        .filter(
          (url): url is string =>
            Boolean(url) &&
            !url!.startsWith("http://") &&
            !url!.startsWith("https://")
        ),
    ])
  )

  let ifcSignedUrl: string | null = null
  if (site.ifc_file_url) {
    if (
      site.ifc_file_url.startsWith("http://") ||
      site.ifc_file_url.startsWith("https://") ||
      site.ifc_file_url.startsWith("/")
    ) {
      ifcSignedUrl = site.ifc_file_url
    } else {
      const { data: signedIfc } = await supabase.storage
        .from("ifc-models")
        .createSignedUrl(site.ifc_file_url, 3600)
      ifcSignedUrl = signedIfc?.signedUrl ?? null
    }
  }

  const signedUrlMap = new Map<string, string>()
  if (storagePathsToSign.length > 0) {
    const { data: signedList } = await supabase.storage
      .from("site-files")
      .createSignedUrls(storagePathsToSign, 3600)

    if (signedList) {
      for (const item of signedList) {
        if (item.path && item.signedUrl) {
          signedUrlMap.set(item.path, item.signedUrl)
        }
      }
    }
  }

  const updatesWithFiles: SiteUpdateWithFiles[] = rawUpdates.map((update) => {
    const paths = parseSiteFilePaths(update.file_url)
    const files: ResolvedSiteFile[] = paths
      .map((path) => {
        const isExternal =
          path.startsWith("http://") || path.startsWith("https://")
        const signedUrl = isExternal ? path : (signedUrlMap.get(path) ?? "")
        return {
          path,
          name: getFileDisplayName(path),
          signedUrl,
          isImage: isImagePath(path),
        }
      })
      .filter((file) => file.signedUrl.length > 0)

    return {
      ...update,
      authorName: extractAuthorName(update.profiles),
      files,
    }
  })

  const issuesWithDetails: IssueWithDetails[] = rawIssues.map((issue) => ({
    ...issue,
    authorName: extractAuthorName(issue.profiles),
    siteName: site.name,
    photoSignedUrl: issue.photo_url
      ? issue.photo_url.startsWith("http://") ||
        issue.photo_url.startsWith("https://")
        ? issue.photo_url
        : (signedUrlMap.get(issue.photo_url) ?? null)
      : null,
  }))

  const openIssuesCount = issuesWithDetails.filter(
    (issue) => issue.status !== "resolved"
  ).length
  const statusMeta = SITE_STATUS_META[site.status] ?? SITE_STATUS_META.active

  const initialFocusElementId = query.element?.trim() || null
  const initialTab: SiteTabKey = initialFocusElementId
    ? "model"
    : normalizeTab(query.tab)

  let resolvedEngineers = (engineersResult.data ?? []) as ProfileRecord[]
  if (canViewManager && engineersResult.error) {
    const { data: fallbackEngineers } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, assigned_site_id, created_at")
      .eq("role", "engineer")
      .order("full_name", { ascending: true })
    resolvedEngineers = (fallbackEngineers ?? []) as ProfileRecord[]
  }

  const sanitizedEngineers = isDemoManager
    ? resolvedEngineers.map((eng) => ({
        ...eng,
        email: maskEmail(eng.email),
      }))
    : resolvedEngineers

  const sanitizedProfile =
    profile && isDemoManager
      ? { ...profile, email: maskEmail(profile.email) }
      : profile

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        {canViewManager && (
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard" />}
            className="-ml-2 h-7 px-2 text-xs text-muted-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Dashboard
          </Button>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {site.name}
          </h2>
          <Badge variant="outline" className={statusMeta.className}>
            {statusMeta.label}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4" />
            {site.location}
          </span>
          <span>Client: {site.client}</span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="size-4" />
            {formatShortDate(site.start_date)} &rarr;{" "}
            {formatShortDate(site.end_date)}
          </span>
        </div>
      </div>

      {/* Tabs: Overview, Daily Log, Costs, Updates, Issues, 3D Model */}
      <SiteDetailTabs
        site={site}
        currentUserId={user.id}
        updates={updatesWithFiles}
        issues={issuesWithDetails}
        dailyTasks={dailyTasksWithAuthor}
        costEntries={costEntriesWithAuthor}
        workCostMigrationNotice={workCostMigrationNotice}
        openIssuesCount={openIssuesCount}
        isManager={isRealManager}
        canViewAllTeam={canViewManager}
        isDemoManager={isDemoManager}
        permissions={permissions}
        engineers={sanitizedEngineers}
        sitesList={(sitesListResult.data ?? []) as SiteSummary[]}
        currentUserProfile={sanitizedProfile}
        ifcSignedUrl={ifcSignedUrl}
        renderedAtMs={renderedAtMs}
        initialTab={initialTab}
        initialFocusElementId={initialFocusElementId}
      />
    </div>
  )
}

export default function SiteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string; element?: string }>
}) {
  return (
    <Suspense fallback={<SiteDetailSkeleton />}>
      <SiteDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  )
}
