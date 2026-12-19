import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  Clock,
  FileSpreadsheet,
  FileText,
  Flame,
  HardHat,
  MapPin,
} from "lucide-react"
import { AddSiteDialog } from "@/components/dashboard/add-site-dialog"
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { InfoTooltip } from "@/components/info-tooltip"
import { RetryBanner } from "@/components/retry-banner"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  extractSiteName,
  formatInr,
  formatRelativeTime,
  isApprovedCostEntry,
  isManagerNavigationRole,
  isRealManagerRole,
  ISSUE_SEVERITY_META,
  roundCurrency,
  SITE_STATUS_META,
  sumRoundedCurrency,
  UPDATE_TYPE_META,
  type CostEntryRecord,
  type IssueRecord,
  type SiteRecord,
  type SiteUpdateRecord,
} from "@/lib/sitesync"
import { cn } from "@/lib/utils"
import { createClient } from "@/lib/supabase/server"

interface ActivityItem {
  id: string
  kind: "update" | "issue"
  siteId: string
  siteName: string
  title: string
  badgeLabel: string
  badgeClassName: string
  createdAt: string
  updateType?: SiteUpdateRecord["type"]
}

function getLatestTimestamp(timestamps: string[]): string | null {
  let latest: string | null = null
  let latestMs = -Infinity
  for (const iso of timestamps) {
    const ms = new Date(iso).getTime()
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms
      latest = iso
    }
  }
  return latest
}

async function DashboardContent() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, assigned_site_id")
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

  const isRealManager = isRealManagerRole(role)

  const [sitesResult, issuesResult, updatesResult, costsResult] =
    await Promise.all([
      supabase
        .from("sites")
        .select(
          "id, name, location, client, start_date, end_date, status, progress_percent, budget, ifc_file_url, created_at"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("issues")
        .select(
          "id, site_id, created_by, title, description, severity, status, ifc_element_id, created_at, sites(name)"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("site_updates")
        .select(
          "id, site_id, author_id, type, title, description, file_url, created_at, sites(name)"
        )
        .order("created_at", { ascending: false })
        .limit(20),
      supabase.from("cost_entries").select("site_id, amount, status"),
    ])

  let resolvedSites = (sitesResult.data ?? []) as SiteRecord[]
  let siteQueryError = sitesResult.error?.message ?? null
  if (sitesResult.error) {
    const fallbackSites = await supabase
      .from("sites")
      .select(
        "id, name, location, client, start_date, end_date, status, progress_percent, ifc_file_url, created_at"
      )
      .order("created_at", { ascending: false })
    if (!fallbackSites.error) {
      resolvedSites = (fallbackSites.data ?? []) as SiteRecord[]
      siteQueryError = null
    }
  }

  const queryError =
    siteQueryError ??
    issuesResult.error?.message ??
    updatesResult.error?.message ??
    null

  const sites = resolvedSites
  const issues = (issuesResult.data ?? []) as IssueRecord[]
  const updates = (updatesResult.data ?? []) as SiteUpdateRecord[]
  let rawCostRows = (costsResult.data ?? []) as Pick<
    CostEntryRecord,
    "site_id" | "amount" | "status"
  >[]

  if (costsResult.error) {
    const fallbackCosts = await supabase
      .from("cost_entries")
      .select("site_id, amount")
    if (!fallbackCosts.error) {
      rawCostRows = (fallbackCosts.data ?? []) as Pick<
        CostEntryRecord,
        "site_id" | "amount" | "status"
      >[]
    }
  }

  const spentBySite = new Map<string, number>()
  for (const row of rawCostRows) {
    if (!isApprovedCostEntry(row)) continue
    spentBySite.set(
      row.site_id,
      sumRoundedCurrency([
        spentBySite.get(row.site_id) ?? 0,
        Number(row.amount || 0),
      ])
    )
  }

  const totalSites = sites.length
  const activeSites = sites.filter((s) => s.status === "active").length
  const unresolvedIssues = issues.filter((i) => i.status !== "resolved")
  const openIssuesCount = unresolvedIssues.length
  const criticalIssuesCount = unresolvedIssues.filter(
    (i) => i.severity === "critical"
  ).length

  // Group per-site open issue counts and latest activity timestamps
  const openIssuesBySite = new Map<string, number>()
  const timestampsBySite = new Map<string, string[]>()

  for (const site of sites) {
    timestampsBySite.set(site.id, [site.created_at])
  }

  for (const issue of issues) {
    if (issue.status !== "resolved") {
      openIssuesBySite.set(
        issue.site_id,
        (openIssuesBySite.get(issue.site_id) ?? 0) + 1
      )
    }
    const existing = timestampsBySite.get(issue.site_id) ?? []
    existing.push(issue.created_at)
    timestampsBySite.set(issue.site_id, existing)
  }

  for (const update of updates) {
    const existing = timestampsBySite.get(update.site_id) ?? []
    existing.push(update.created_at)
    timestampsBySite.set(update.site_id, existing)
  }

  const activityFeed: ActivityItem[] = [
    ...updates.map((update) => {
      const typeMeta = UPDATE_TYPE_META[update.type]
      return {
        id: `update-${update.id}`,
        kind: "update" as const,
        siteId: update.site_id,
        siteName: extractSiteName(update.sites),
        title: update.title,
        badgeLabel: typeMeta.label,
        badgeClassName: typeMeta.className,
        createdAt: update.created_at,
        updateType: update.type,
      }
    }),
    ...issues.slice(0, 20).map((issue) => {
      const severityMeta = ISSUE_SEVERITY_META[issue.severity]
      return {
        id: `issue-${issue.id}`,
        kind: "issue" as const,
        siteId: issue.site_id,
        siteName: extractSiteName(issue.sites),
        title: issue.title,
        badgeLabel: severityMeta.label,
        badgeClassName: severityMeta.className,
        createdAt: issue.created_at,
      }
    }),
  ]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, 12)

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Operations Dashboard
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Portfolio overview across all construction sites, field updates, and open issues.
          </p>
        </div>
        {isRealManager && <AddSiteDialog />}
      </div>

      {queryError && (
        <RetryBanner
          title="Could not load Supabase data"
          message={queryError}
        />
      )}

      {/* Top Row Stat Cards */}
      <div
        data-tour="dashboard-kpis"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-muted-foreground">
              Total Sites
            </CardDescription>
            <div className="flex size-8 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-slate-500/15 dark:text-slate-200">
              <Building2 className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-foreground">
              {totalSites}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Registered construction projects
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-muted-foreground">
              Active Sites
            </CardDescription>
            <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              <HardHat className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-foreground">
              {activeSites}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Currently in active execution
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-muted-foreground">
              Open Issues
            </CardDescription>
            <div className="flex size-8 items-center justify-center rounded-lg bg-safety/15 text-safety">
              <AlertTriangle className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-foreground">
              {openIssuesCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Unresolved field &amp; BIM items
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="flex items-center gap-1 font-medium text-muted-foreground">
              <span>Critical Issues</span>
              <InfoTooltip
                label="What is a Critical issue?"
                text="Urgent safety, structural, or schedule-blocking issues that need immediate manager attention."
              />
            </CardDescription>
            <div className="flex size-8 items-center justify-center rounded-lg bg-red-500/15 text-red-700 dark:text-red-400">
              <Flame className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-foreground">
              {criticalIssuesCount}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Requiring immediate resolution
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content: Site Cards Grid (Left) + Recent Activity Feed (Right) */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Site Cards */}
        <section
          aria-label="Construction sites"
          data-tour="dashboard-sites"
          className="space-y-4 lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              Construction Sites
            </h3>
            <span className="text-xs text-muted-foreground">
              {sites.length} {sites.length === 1 ? "site" : "sites"}
            </span>
          </div>

          {sites.length === 0 ? (
            <Card className="border-dashed">
              <CardHeader className="items-center py-10 text-center">
                <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                  <Building2 className="size-5" />
                </div>
                <CardTitle className="text-base">No sites yet</CardTitle>
                <CardDescription className="max-w-sm">
                  Click &ldquo;Add New Site&rdquo; above to create your first
                  construction site and start tracking progress, costs, and 3D models.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {sites.map((site) => {
                const statusMeta =
                  SITE_STATUS_META[site.status] ?? SITE_STATUS_META.active
                const siteOpenIssues = openIssuesBySite.get(site.id) ?? 0
                const siteSpent = roundCurrency(spentBySite.get(site.id) ?? 0)
                const siteBudget = roundCurrency(site.budget ?? 0)
                const budgetUsedPct =
                  siteBudget > 0
                    ? Math.round((siteSpent / siteBudget) * 1000) / 10
                    : null
                const lastActivityAt = getLatestTimestamp(
                  timestampsBySite.get(site.id) ?? [site.created_at]
                )

                return (
                  <Link
                    key={site.id}
                    href={`/sites/${site.id}`}
                    className="group block focus:outline-none"
                  >
                    <Card className="h-full transition-all group-hover:ring-safety/50 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <CardTitle className="truncate text-base font-semibold transition-colors group-hover:text-safety">
                              {site.name}
                            </CardTitle>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <MapPin className="size-3.5 shrink-0 text-muted-foreground/80" />
                              <span className="truncate">{site.location}</span>
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className={statusMeta.className}
                          >
                            {statusMeta.label}
                          </Badge>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <span>Progress</span>
                              <InfoTooltip
                                label="What is Progress?"
                                text="Overall completion percentage for this site (0% to 100%), updated from the site Overview tab."
                              />
                            </span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {site.progress_percent}%
                            </span>
                          </div>
                          <Progress
                            value={site.progress_percent}
                            className="w-full [&_[data-slot=progress-track]]:h-2"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs">
                          <div>
                            <span className="block text-[11px] text-muted-foreground">
                              Total spent
                            </span>
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatInr(siteSpent)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
                              <span>Budget used</span>
                              <InfoTooltip
                                label="What is Budget used?"
                                text="Total site costs divided by the site budget. Managers get alerts above 80% and 100%."
                              />
                            </span>
                            <span
                              className={cn(
                                "block font-semibold tabular-nums",
                                budgetUsedPct !== null && budgetUsedPct > 100
                                  ? "text-red-600 dark:text-red-400"
                                  : budgetUsedPct !== null && budgetUsedPct > 80
                                    ? "text-orange-600 dark:text-orange-400"
                                    : "text-foreground"
                              )}
                            >
                              {budgetUsedPct !== null
                                ? `${budgetUsedPct}%`
                                : "No budget"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <AlertTriangle
                              className={
                                siteOpenIssues > 0
                                  ? "size-3.5 text-safety"
                                  : "size-3.5 text-muted-foreground/70"
                              }
                            />
                            <span className="font-medium text-foreground tabular-nums">
                              {siteOpenIssues}
                            </span>{" "}
                            {siteOpenIssues === 1 ? "open issue" : "open issues"}
                          </span>

                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5 text-muted-foreground/70" />
                            {lastActivityAt
                              ? formatRelativeTime(lastActivityAt)
                              : "No updates"}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        {/* Recent Activity Feed */}
        <section aria-label="Recent activity" className="lg:col-span-1">
          <Card className="h-full">
            <CardHeader className="border-b border-border/70 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Activity className="size-4 text-safety" />
                    Recent Activity
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-xs">
                    Latest updates and issues across all sites
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4">
              {activityFeed.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No activity yet. Site updates, daily reports, and issues will
                  appear here as your team logs work.
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {activityFeed.map((item) => {
                    const UpdateIcon =
                      item.kind === "issue"
                        ? AlertTriangle
                        : item.updateType === "photo"
                          ? Camera
                          : item.updateType === "document"
                            ? FileSpreadsheet
                            : FileText

                    return (
                      <li
                        key={item.id}
                        className="py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={
                              item.kind === "issue"
                                ? "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-safety/15 text-safety"
                                : "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-navy/10 text-navy dark:bg-slate-500/15 dark:text-slate-200"
                            }
                          >
                            <UpdateIcon className="size-3.5" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant="outline"
                                className={item.badgeClassName}
                              >
                                {item.badgeLabel}
                              </Badge>
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>

                            <p className="line-clamp-2 text-sm leading-snug font-medium text-foreground">
                              {item.title}
                            </p>

                            <Link
                              href={`/sites/${item.siteId}`}
                              className="inline-block text-xs text-muted-foreground transition-colors hover:text-safety hover:underline"
                            >
                              {item.siteName}
                            </Link>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  )
}
