"use client"

import * as React from "react"
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Download,
  FileDown,
  Loader2,
  TrendingUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"
import { InfoTooltip } from "@/components/info-tooltip"
import { exportReportsSummaryToCsv } from "@/lib/export-data"
import { exportWeeklySiteSummaryPdf } from "@/lib/export-weekly-pdf"
import {
  formatInr,
  formatShortDate,
  getLast7DaysCalendarWindow,
  isApprovedCostEntry,
  ISSUE_SEVERITY_META,
  parseDailyReportData,
  roundCurrency,
  sumRoundedCurrency,
  toLocalIsoDate,
  type CostEntryWithAuthor,
  type DailyTaskWithAuthor,
  type IssueWithDetails,
  type ProgressHistoryRecord,
  type SiteRecord,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface ReportsDashboardProps {
  sites: SiteRecord[]
  companyName?: string
  updates: SiteUpdateWithFiles[]
  issues: IssueWithDetails[]
  progressHistory: ProgressHistoryRecord[]
  dailyTasks?: DailyTaskWithAuthor[]
  costEntries?: CostEntryWithAuthor[]
  renderedAtMs: number
  migrationNotice?: string | null
}

const SITE_LINE_COLORS = [
  "#ea580c",
  "#0ea5e9",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
]

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "#ef4444",
  High: "#dc2626",
  Medium: "#f97316",
  Low: "#eab308",
}

function getMondayStart(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  const day = copy.getDay()
  const diff = day === 0 ? -6 : 1 - day
  copy.setDate(copy.getDate() + diff)
  return copy
}

function formatDayKey(isoDate: string): string {
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toISOString().slice(0, 10)
}

function formatChartDateLabel(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return dayKey
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

const subscribeNoop = () => () => {}

export function ReportsDashboard({
  sites,
  companyName = "SiteSync BIM",
  updates,
  issues,
  progressHistory,
  dailyTasks = [],
  costEntries = [],
  renderedAtMs,
  migrationNotice = null,
}: ReportsDashboardProps) {
  const [siteFilter, setSiteFilter] = React.useState<string>("all")
  const hasMounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  )
  const [exportDialogOpen, setExportDialogOpen] = React.useState(false)
  const [exportSiteId, setExportSiteId] = React.useState<string>(
    sites[0]?.id ?? ""
  )
  const [exporting, setExporting] = React.useState(false)

  const resolvedExportSiteId =
    exportSiteId && sites.some((s) => s.id === exportSiteId)
      ? exportSiteId
      : (sites[0]?.id ?? "")

  const activeSites = React.useMemo(
    () =>
      siteFilter === "all"
        ? sites
        : sites.filter((site) => site.id === siteFilter),
    [sites, siteFilter]
  )

  const filteredIssues = React.useMemo(
    () =>
      siteFilter === "all"
        ? issues
        : issues.filter((issue) => issue.site_id === siteFilter),
    [issues, siteFilter]
  )

  const filteredUpdates = React.useMemo(
    () =>
      siteFilter === "all"
        ? updates
        : updates.filter((upd) => upd.site_id === siteFilter),
    [updates, siteFilter]
  )

  const {
    rangeStart: sevenDayStart,
    rangeEnd: sevenDayEnd,
    startIso: sevenDayStartIso,
    endIso: sevenDayEndIso,
  } = React.useMemo(
    () => getLast7DaysCalendarWindow(renderedAtMs),
    [renderedAtMs]
  )

  const dailyReports = React.useMemo(
    () => filteredUpdates.filter((u) => u.type === "report"),
    [filteredUpdates]
  )

  const reportsThisWeekCount = React.useMemo(
    () =>
      dailyReports.filter((r) => {
        const parsed = parseDailyReportData(r.report_data)
        const day = parsed?.report_date || toLocalIsoDate(r.created_at)
        return day >= sevenDayStartIso && day <= sevenDayEndIso
      }).length,
    [dailyReports, sevenDayStartIso, sevenDayEndIso]
  )

  // Chart 1: Progress per site over time
  const progressChartData = React.useMemo(() => {
    const allowedIds = new Set(activeSites.map((s) => s.id))
    const relevantHistory = progressHistory.filter((h) =>
      allowedIds.has(h.site_id)
    )

    // Fallback to current snapshot if progress_history is empty
    const points =
      relevantHistory.length > 0
        ? relevantHistory
        : activeSites.map((s) => ({
            id: s.id,
            site_id: s.id,
            progress_percent: s.progress_percent,
            recorded_at: new Date(renderedAtMs).toISOString(),
          }))

    const byDay = new Map<string, Map<string, number>>()
    for (const entry of points) {
      const dayKey = formatDayKey(entry.recorded_at)
      let siteMap = byDay.get(dayKey)
      if (!siteMap) {
        siteMap = new Map()
        byDay.set(dayKey, siteMap)
      }
      siteMap.set(entry.site_id, entry.progress_percent)
    }

    const sortedDays = Array.from(byDay.keys()).sort()
    const lastKnown = new Map<string, number>()

    return sortedDays.map((dayKey) => {
      const siteMap = byDay.get(dayKey)!
      const row: Record<string, string | number> = {
        dateLabel: formatChartDateLabel(dayKey),
      }
      for (const site of activeSites) {
        if (siteMap.has(site.id)) {
          lastKnown.set(site.id, siteMap.get(site.id)!)
        }
        if (lastKnown.has(site.id)) {
          row[site.id] = lastKnown.get(site.id)!
        }
      }
      return row
    })
  }, [activeSites, progressHistory, renderedAtMs])

  // Chart 2: Issues by severity
  const severityChartData = React.useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 }
    for (const issue of filteredIssues) {
      if (issue.severity in counts) {
        counts[issue.severity] += 1
      }
    }
    return [
      { severity: "Critical", count: counts.critical },
      { severity: "High", count: counts.high },
      { severity: "Medium", count: counts.medium },
      { severity: "Low", count: counts.low },
    ]
  }, [filteredIssues])

  // Chart 3: Issues opened vs resolved per week (6 weekly buckets)
  const weeklyIssuesChartData = React.useMemo(() => {
    const currentWeekMonday = getMondayStart(new Date(renderedAtMs))
    const weeks: { start: number; end: number; label: string }[] = []

    for (let offset = 5; offset >= 0; offset--) {
      const start = new Date(currentWeekMonday)
      start.setDate(start.getDate() - offset * 7)
      const end = new Date(start)
      end.setDate(end.getDate() + 7)
      weeks.push({
        start: start.getTime(),
        end: end.getTime(),
        label: start.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        }),
      })
    }

    return weeks.map((week) => {
      let opened = 0
      let resolved = 0
      for (const issue of filteredIssues) {
        const createdMs = new Date(issue.created_at).getTime()
        if (createdMs >= week.start && createdMs < week.end) {
          opened += 1
        }
        if (issue.status === "resolved") {
          const resolvedMs = new Date(
            issue.resolved_at ?? issue.created_at
          ).getTime()
          if (resolvedMs >= week.start && resolvedMs < week.end) {
            resolved += 1
          }
        }
      }
      return {
        week: week.label,
        opened,
        resolved,
      }
    })
  }, [filteredIssues, renderedAtMs])

  // Chart 4: Reports submitted per site this week
  const reportsPerSiteData = React.useMemo(() => {
    return activeSites.map((site) => {
      const count = updates.filter((u) => {
        if (u.site_id !== site.id || u.type !== "report") return false
        const parsed = parseDailyReportData(u.report_data)
        const day = parsed?.report_date || toLocalIsoDate(u.created_at)
        return day >= sevenDayStartIso && day <= sevenDayEndIso
      }).length
      const shortName =
        site.name.length > 18 ? `${site.name.slice(0, 16)}…` : site.name
      return {
        siteName: shortName,
        fullName: site.name,
        reports: count,
      }
    })
  }, [activeSites, updates, sevenDayStartIso, sevenDayEndIso])

  const approvedCostEntries = React.useMemo(
    () => costEntries.filter(isApprovedCostEntry),
    [costEntries]
  )

  // Charts 5 & 6: Spend per site and Budget vs Actual per site (approved costs only)
  const siteCostComparisonData = React.useMemo(() => {
    return activeSites.map((site) => {
      const spent = sumRoundedCurrency(
        approvedCostEntries
          .filter((c) => c.site_id === site.id)
          .map((c) => Number(c.amount || 0))
      )
      const budget = roundCurrency(site.budget ?? 0)
      const shortName =
        site.name.length > 18 ? `${site.name.slice(0, 16)}…` : site.name
      return {
        siteName: shortName,
        fullName: site.name,
        spent,
        budget,
      }
    })
  }, [activeSites, approvedCostEntries])

  async function runPdfExport(targetSiteId: string) {
    const chosenSite = sites.find((s) => s.id === targetSiteId)
    if (!chosenSite) {
      toast.error("Please select a valid site to export.")
      return
    }

    setExporting(true)
    try {
      const siteUpdates = updates.filter((u) => u.site_id === chosenSite.id)
      const siteIssues = issues.filter((i) => i.site_id === chosenSite.id)
      const siteTasks = dailyTasks.filter((t) => t.site_id === chosenSite.id)
      const siteCosts = approvedCostEntries.filter(
        (c) => c.site_id === chosenSite.id
      )

      await exportWeeklySiteSummaryPdf({
        site: chosenSite,
        companyName,
        updates: siteUpdates,
        issues: siteIssues,
        dailyTasks: siteTasks,
        costEntries: siteCosts,
        rangeStart: sevenDayStart,
        rangeEnd: sevenDayEnd,
      })
      toast.success(`Weekly PDF exported for ${chosenSite.name}`)
      setExportDialogOpen(false)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate weekly PDF."
      )
    } finally {
      setExporting(false)
    }
  }

  function handleExportButtonClick() {
    if (siteFilter !== "all") {
      void runPdfExport(siteFilter)
      return
    }
    setExportDialogOpen(true)
  }

  const openCriticalCount = filteredIssues.filter(
    (i) => i.status !== "resolved" && i.severity === "critical"
  ).length

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Reports &amp; Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Track construction progress trends, issue resolution velocity, and daily site report cadence.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Label htmlFor="reports-site-filter" className="shrink-0 text-xs text-muted-foreground">
              Site:
            </Label>
            <Select
              value={siteFilter}
              onValueChange={(val) => {
                if (val) {
                  setSiteFilter(val)
                  if (val !== "all") setExportSiteId(val)
                }
              }}
            >
              <SelectTrigger id="reports-site-filter" className="w-full bg-card sm:w-52">
                <SelectValue placeholder="All sites" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sites</SelectItem>
                {sites.map((site) => (
                  <SelectItem key={site.id} value={site.id}>
                    {site.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              disabled={activeSites.length === 0}
              onClick={() => {
                const label =
                  siteFilter === "all"
                    ? "all"
                    : (activeSites[0]?.name ?? "site")
                exportReportsSummaryToCsv({
                  sites: activeSites,
                  approvedCostEntries,
                  issues: filteredIssues,
                  updates: filteredUpdates,
                  sevenDayStartIso,
                  sevenDayEndIso,
                  siteFilterLabel: label,
                })
                toast.success("Report summary exported as CSV")
              }}
              className="w-full gap-1.5 sm:w-auto"
            >
              <Download className="size-4 text-safety" />
              <span>Export CSV</span>
            </Button>

            <Button
              type="button"
              onClick={handleExportButtonClick}
              disabled={exporting || sites.length === 0}
              className="w-full gap-2 bg-safety text-safety-foreground hover:bg-safety/90 sm:w-auto"
            >
              {exporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileDown className="size-4" />
              )}
              <span>Export PDF</span>
            </Button>
          </div>
        </div>
      </div>

      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Database migration note</p>
            <p className="mt-0.5 opacity-90">{migrationNotice}</p>
          </div>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Sites in Scope</span>
              <Building2 className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">
              {activeSites.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Avg progress:{" "}
            {activeSites.length > 0
              ? Math.round(
                  activeSites.reduce((acc, s) => acc + s.progress_percent, 0) /
                    activeSites.length
                )
              : 0}
            %
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Daily Reports (This Week)</span>
              <ClipboardCheck className="size-4 text-safety" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">
              {reportsThisWeekCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {dailyReports.length} total reports logged
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Total Issues Tracked</span>
              <TrendingUp className="size-4 text-sky-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">
              {filteredIssues.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {filteredIssues.filter((i) => i.status === "resolved").length} resolved
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1">
                <span>Open Critical Issues</span>
                <InfoTooltip
                  label="What is a Critical issue?"
                  text="Urgent safety, structural, or schedule-blocking issues that require immediate manager attention."
                />
              </span>
              <AlertTriangle className="size-4 text-red-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-red-600 dark:text-red-400">
              {openCriticalCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Requires urgent attention
          </CardContent>
        </Card>
      </div>

      {/* 4 Recharts Analytics Panels */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Progress Over Time */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-base">
              <span>Progress Over Time (%)</span>
              <InfoTooltip
                label="What is Progress?"
                text="Each site's completion percentage (0% to 100%) tracked over time whenever progress is saved."
              />
            </CardTitle>
            <CardDescription>
              Historical site completion percentage recorded across updates
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted && progressChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    data={progressChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="dateLabel" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {activeSites.map((site, idx) => (
                      <Line
                        key={site.id}
                        type="monotone"
                        dataKey={site.id}
                        name={site.name}
                        stroke={SITE_LINE_COLORS[idx % SITE_LINE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  No progress history yet. Update a site&apos;s completion percentage
                  on its Overview tab to start tracking trends.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Chart 2: Issues by Severity */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Issues by Severity</CardTitle>
            <CardDescription>
              Distribution across critical, high, medium, and low severities
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={severityChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="severity" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Issues" radius={[6, 6, 0, 0]}>
                      {severityChartData.map((entry) => (
                        <Cell
                          key={entry.severity}
                          fill={SEVERITY_COLORS[entry.severity] ?? "#64748b"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Chart 3: Issues Opened vs Resolved Per Week */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Issues Opened vs Resolved (Weekly)
            </CardTitle>
            <CardDescription>
              Weekly issue creation versus resolution over the past 6 weeks
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={weeklyIssuesChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="opened"
                      name="Opened"
                      fill="#ea580c"
                      radius={[5, 5, 0, 0]}
                    />
                    <Bar
                      dataKey="resolved"
                      name="Resolved"
                      fill="#10b981"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Chart 4: Reports Submitted Per Site This Week */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Reports Submitted Per Site (Last 7 Days)
            </CardTitle>
            <CardDescription>
              Daily field reports logged per site during the current 7-day window
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={reportsPerSiteData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="siteName" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar
                      dataKey="reports"
                      name="Daily Reports"
                      fill="#0f2942"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Chart 5: Spend Per Site */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Total Spend Per Site (₹)</CardTitle>
            <CardDescription>
              Cumulative expenditure logged per construction site
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={siteCostComparisonData}
                    margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="siteName" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) =>
                        `₹${Number(v) >= 100000 ? `${(Number(v) / 100000).toFixed(1)}L` : Math.round(Number(v) / 1000) + "k"}`
                      }
                    />
                    <Tooltip formatter={(val) => formatInr(Number(val ?? 0))} />
                    <Bar
                      dataKey="spent"
                      name="Total Spent"
                      fill="#ea580c"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Chart 6: Budget vs Actual Per Site */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Budget vs Actual Spend Per Site (₹)
            </CardTitle>
            <CardDescription>
              Allocated site budget compared against actual recorded costs
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              {hasMounted ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={siteCostComparisonData}
                    margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="siteName" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) =>
                        `₹${Number(v) >= 100000 ? `${(Number(v) / 100000).toFixed(1)}L` : Math.round(Number(v) / 1000) + "k"}`
                      }
                    />
                    <Tooltip formatter={(val) => formatInr(Number(val ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="budget"
                      name="Budget"
                      fill="#0f2942"
                      radius={[5, 5, 0, 0]}
                    />
                    <Bar
                      dataKey="spent"
                      name="Actual Spent"
                      fill="#ea580c"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Daily Reports Log */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Daily Site Reports</CardTitle>
          <CardDescription>
            Structured daily logs submitted from site engineers
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dailyReports.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No daily reports yet. Engineers can submit daily reports from a
              site&apos;s Updates tab.
            </p>
          ) : (
            <div className="space-y-3">
              {dailyReports.slice(0, 8).map((report) => {
                const parsed = parseDailyReportData(report.report_data)
                const siteName =
                  sites.find((s) => s.id === report.site_id)?.name ?? "Site"
                return (
                  <div
                    key={report.id}
                    className="rounded-lg border border-border/80 bg-muted/20 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-navy/25 bg-navy/10 text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                        >
                          Daily Report
                        </Badge>
                        <span className="text-sm font-semibold text-foreground">
                          {siteName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          • {report.title}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {report.authorName} •{" "}
                        {formatShortDate(report.created_at)}
                      </span>
                    </div>

                    {parsed ? (
                      <div className="mt-2 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                        <p>
                          <strong className="text-foreground">Weather:</strong>{" "}
                          {parsed.weather} ({parsed.workers_count} workers)
                        </p>
                        <p className="sm:col-span-2">
                          <strong className="text-foreground">Work:</strong>{" "}
                          {parsed.work_completed}
                        </p>
                        <p>
                          <strong className="text-foreground">
                            Materials:
                          </strong>{" "}
                          {parsed.materials_used}
                        </p>
                        <p className="sm:col-span-2">
                          <strong className="text-foreground">Delays:</strong>{" "}
                          {parsed.delays_problems}
                        </p>
                      </div>
                    ) : (
                      report.description && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {report.description}
                        </p>
                      )
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Open Critical Issues Snapshot */}
      {openCriticalCount > 0 && (
        <Card className="border-red-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-base text-red-600 dark:text-red-400">
              <AlertTriangle className="size-4" />
              <span>Active Critical Issues ({openCriticalCount})</span>
              <InfoTooltip
                label="What is a Critical issue?"
                text="Highest-severity issues that are not resolved yet and notify the project manager right away."
              />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {filteredIssues
              .filter(
                (i) => i.status !== "resolved" && i.severity === "critical"
              )
              .slice(0, 6)
              .map((issue) => (
                <div
                  key={issue.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-foreground">
                      {issue.title}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      ({issue.siteName})
                    </span>
                  </div>
                  <Badge
                    variant="outline"
                    className={ISSUE_SEVERITY_META.critical.className}
                  >
                    Critical
                  </Badge>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      {/* Export Weekly Summary PDF Site Picker Dialog (when viewing All Sites) */}
      <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="size-5 text-safety" />
              Export Weekly Site Summary PDF
            </DialogTitle>
            <DialogDescription>
              Choose which construction site to include in the weekly summary PDF report.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="pdf-export-site">Construction Site</Label>
            <Select
              value={resolvedExportSiteId}
              onValueChange={(val) => {
                if (val) setExportSiteId(val)
              }}
            >
              <SelectTrigger id="pdf-export-site" className="w-full">
                <SelectValue placeholder="Choose a site" />
              </SelectTrigger>
              <SelectContent>
                {sites.map((site) => (
                  <SelectItem key={site.id} value={site.id}>
                    {site.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={exporting}
              onClick={() => setExportDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={exporting || !resolvedExportSiteId}
              onClick={() => runPdfExport(resolvedExportSiteId)}
              className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
            >
              {exporting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="size-4" />
                  <span>Generate PDF</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
