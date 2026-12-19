import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { ReportsDashboard } from "@/components/reports/reports-dashboard"
import { RetryBanner } from "@/components/retry-banner"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  extractAuthorName,
  extractSiteName,
  getCurrentTimestampMs,
  getFileDisplayName,
  isImagePath,
  isManagerNavigationRole,
  parseSiteFilePaths,
  roundCurrency,
  type CostEntryRecord,
  type CostEntryWithAuthor,
  type DailyTaskRecord,
  type DailyTaskWithAuthor,
  type IssueRecord,
  type IssueWithDetails,
  type ProgressHistoryRecord,
  type ResolvedSiteFile,
  type SiteRecord,
  type SiteUpdateRecord,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-16" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-80 w-full rounded-xl" />
        ))}
      </div>
    </div>
  )
}

async function ReportsContent() {
  await connection()
  const renderedAtMs = getCurrentTimestampMs()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, assigned_site_id")
    .eq("id", user.id)
    .maybeSingle()

  const role =
    profile?.role ??
    (typeof user.user_metadata?.role === "string"
      ? user.user_metadata.role
      : "engineer")

  if (!isManagerNavigationRole(role)) {
    if (profile?.assigned_site_id) {
      redirect(`/sites/${profile.assigned_site_id}`)
    }
    redirect("/sites")
  }

  const [
    sitesResult,
    updatesResult,
    issuesResult,
    historyResult,
    tasksResult,
    costsResult,
    appSettingsResult,
  ] = await Promise.all([
    supabase
      .from("sites")
      .select(
        "id, name, location, client, start_date, end_date, status, progress_percent, budget, ifc_file_url, created_at"
      )
      .order("name", { ascending: true }),
    supabase
      .from("site_updates")
      .select(
        "id, site_id, author_id, type, title, description, file_url, report_data, created_at, profiles(full_name)"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("issues")
      .select(
        "id, site_id, created_by, title, description, severity, status, ifc_element_id, photo_url, resolved_at, created_at, sites(name), profiles(full_name)"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("progress_history")
      .select("id, site_id, progress_percent, recorded_at")
      .order("recorded_at", { ascending: true }),
    supabase
      .from("daily_tasks")
      .select(
        "id, site_id, work_date, task_title, description, quantity, unit, status, created_by, created_at, profiles(full_name)"
      )
      .order("work_date", { ascending: false }),
    supabase
      .from("cost_entries")
      .select(
        "id, site_id, work_date, category, description, amount, quantity, unit, status, approved_by, approved_at, rejection_reason, created_by, created_at, profiles!created_by(full_name)"
      )
      .order("work_date", { ascending: false }),
    supabase
      .from("app_settings")
      .select("company_name")
      .eq("id", 1)
      .maybeSingle(),
  ])

  let sites = (sitesResult.data ?? []) as SiteRecord[]
  let siteFatalError = sitesResult.error?.message ?? null
  let rawUpdates = (updatesResult.data ?? []) as SiteUpdateRecord[]
  let rawIssues = (issuesResult.data ?? []) as IssueRecord[]
  const historyRows = (historyResult.data ?? []) as ProgressHistoryRecord[]
  const rawTasks = (tasksResult.data ?? []) as DailyTaskRecord[]
  let rawCosts = (costsResult.data ?? []) as CostEntryRecord[]
  let migrationNotice: string | null = null

  if (sitesResult.error) {
    const fallbackSites = await supabase
      .from("sites")
      .select(
        "id, name, location, client, start_date, end_date, status, progress_percent, ifc_file_url, created_at"
      )
      .order("name", { ascending: true })
    if (!fallbackSites.error) {
      sites = (fallbackSites.data ?? []) as SiteRecord[]
      siteFatalError = null
      migrationNotice =
        "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost charts."
    }
  }

  if (updatesResult.error) {
    migrationNotice =
      "Run supabase/reports-notifications-migration.sql in your Supabase SQL Editor to enable daily report JSON fields, progress_history, and notifications."
    const fallback = await supabase
      .from("site_updates")
      .select(
        "id, site_id, author_id, type, title, description, file_url, created_at, profiles(full_name)"
      )
      .order("created_at", { ascending: false })
    rawUpdates = (fallback.data ?? []) as SiteUpdateRecord[]
  }

  if (issuesResult.error) {
    migrationNotice =
      migrationNotice ??
      "Run supabase/reports-notifications-migration.sql in your Supabase SQL Editor to enable resolved_at tracking and analytics."
    const fallback = await supabase
      .from("issues")
      .select(
        "id, site_id, created_by, title, description, severity, status, ifc_element_id, photo_url, created_at, sites(name), profiles(full_name)"
      )
      .order("created_at", { ascending: false })
    rawIssues = (fallback.data ?? []) as IssueRecord[]
  }

  if (historyResult.error && !migrationNotice) {
    migrationNotice =
      "Run supabase/reports-notifications-migration.sql in your Supabase SQL Editor to populate historical progress trends."
  }

  if ((tasksResult.error || costsResult.error) && !migrationNotice) {
    if (costsResult.error) {
      const fallbackCosts = await supabase
        .from("cost_entries")
        .select(
          "id, site_id, work_date, category, description, amount, quantity, unit, created_by, created_at, profiles(full_name)"
        )
        .order("work_date", { ascending: false })
      if (!fallbackCosts.error) {
        rawCosts = (fallbackCosts.data ?? []) as CostEntryRecord[]
        migrationNotice =
          "Run supabase/cost-approval-migration.sql in your Supabase SQL Editor to enable cost entry approval filtering."
      } else {
        migrationNotice =
          "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost analytics."
      }
    } else {
      migrationNotice =
        "Run supabase/daily-work-costs-migration.sql in your Supabase SQL Editor to enable site budgets, daily tasks, and cost analytics."
    }
  }

  if (siteFatalError) {
    return (
      <RetryBanner
        title="Could not load reports data"
        message={siteFatalError}
      />
    )
  }

  // Collect image storage paths for PDF export (up to recent photos per site)
  const pathsToSign = Array.from(
    new Set([
      ...rawUpdates.flatMap((u) =>
        parseSiteFilePaths(u.file_url).filter(
          (path) =>
            isImagePath(path) &&
            !path.startsWith("http://") &&
            !path.startsWith("https://")
        )
      ),
      ...rawIssues
        .map((i) => i.photo_url)
        .filter(
          (url): url is string =>
            Boolean(url) &&
            !url!.startsWith("http://") &&
            !url!.startsWith("https://")
        ),
    ])
  ).slice(0, 60)

  const signedMap = new Map<string, string>()
  if (pathsToSign.length > 0) {
    const { data: signedList } = await supabase.storage
      .from("site-files")
      .createSignedUrls(pathsToSign, 3600)

    if (signedList) {
      for (const item of signedList) {
        if (item.path && item.signedUrl) {
          signedMap.set(item.path, item.signedUrl)
        }
      }
    }
  }

  const updates: SiteUpdateWithFiles[] = rawUpdates.map((update) => {
    const paths = parseSiteFilePaths(update.file_url)
    const files: ResolvedSiteFile[] = paths
      .map((path) => {
        const isExternal =
          path.startsWith("http://") || path.startsWith("https://")
        const signedUrl = isExternal ? path : (signedMap.get(path) ?? "")
        return {
          path,
          name: getFileDisplayName(path),
          signedUrl,
          isImage: isImagePath(path),
        }
      })
      .filter((f) => f.signedUrl.length > 0)

    return {
      ...update,
      authorName: extractAuthorName(update.profiles),
      files,
    }
  })

  const issues: IssueWithDetails[] = rawIssues.map((issue) => ({
    ...issue,
    authorName: extractAuthorName(issue.profiles),
    siteName: extractSiteName(issue.sites),
    photoSignedUrl: issue.photo_url
      ? issue.photo_url.startsWith("http://") ||
        issue.photo_url.startsWith("https://")
        ? issue.photo_url
        : (signedMap.get(issue.photo_url) ?? null)
      : null,
  }))

  const dailyTasks: DailyTaskWithAuthor[] = rawTasks.map((t) => ({
    ...t,
    authorName: extractAuthorName(t.profiles),
  }))

  const costEntries: CostEntryWithAuthor[] = rawCosts.map((c) => ({
    ...c,
    amount: roundCurrency(Number(c.amount ?? 0)),
    authorName: extractAuthorName(c.profiles),
  }))

  const companyName =
    (!appSettingsResult.error &&
      appSettingsResult.data?.company_name?.trim()) ||
    "SiteSync BIM"

  return (
    <ReportsDashboard
      sites={sites}
      companyName={companyName}
      updates={updates}
      issues={issues}
      progressHistory={historyRows}
      dailyTasks={dailyTasks}
      costEntries={costEntries}
      renderedAtMs={renderedAtMs}
      migrationNotice={migrationNotice}
    />
  )
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsContent />
    </Suspense>
  )
}
