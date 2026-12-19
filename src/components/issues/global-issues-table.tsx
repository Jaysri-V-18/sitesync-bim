"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  Box,
  Building2,
  Clock,
  Download,
  Loader2,
  Search,
  User,
} from "lucide-react"
import { toast } from "sonner"
import {
  PhotoLightbox,
  type LightboxPhoto,
} from "@/components/sites/photo-lightbox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { exportIssuesToCsv } from "@/lib/export-data"
import {
  formatRelativeTime,
  ISSUE_SEVERITY_META,
  ISSUE_STATUS_META,
  type IssueSeverity,
  type IssueStatus,
  type IssueWithDetails,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface GlobalIssuesTableProps {
  initialIssues: IssueWithDetails[]
  sites: SiteSummary[]
  readOnly?: boolean
}

export function GlobalIssuesTable({
  initialIssues,
  sites,
  readOnly = false,
}: GlobalIssuesTableProps) {
  const router = useRouter()
  const [issues, setIssues] = React.useState<IssueWithDetails[]>(initialIssues)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [siteFilter, setSiteFilter] = React.useState<string>("all")
  const [severityFilter, setSeverityFilter] = React.useState<
    "all" | IssueSeverity
  >("all")
  const [statusFilter, setStatusFilter] = React.useState<"all" | IssueStatus>(
    "all"
  )
  const [updatingId, setUpdatingId] = React.useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  const siteNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const s of sites) {
      map.set(s.id, s.name)
    }
    return map
  }, [sites])

  const filteredIssues = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return issues.filter((issue) => {
      if (siteFilter !== "all" && issue.site_id !== siteFilter) return false
      if (severityFilter !== "all" && issue.severity !== severityFilter) {
        return false
      }
      if (statusFilter !== "all" && issue.status !== statusFilter) return false
      if (!query) return true

      return (
        issue.title.toLowerCase().includes(query) ||
        (issue.description?.toLowerCase().includes(query) ?? false) ||
        issue.siteName.toLowerCase().includes(query) ||
        (issue.ifc_element_id?.toLowerCase().includes(query) ?? false)
      )
    })
  }, [issues, searchQuery, siteFilter, severityFilter, statusFilter])

  const lightboxPhotos = React.useMemo<LightboxPhoto[]>(() => {
    return filteredIssues
      .filter((issue) => !!issue.photoSignedUrl)
      .map((issue) => ({
        url: issue.photoSignedUrl!,
        name: issue.title,
        title: issue.title,
        meta: `${issue.siteName} • ${formatRelativeTime(issue.created_at)}`,
      }))
  }, [filteredIssues])

  function openPhoto(url: string) {
    const idx = lightboxPhotos.findIndex((p) => p.url === url)
    if (idx !== -1) setLightboxIndex(idx)
  }

  async function handleStatusChange(
    issue: IssueWithDetails,
    nextValue: string | null
  ) {
    if (readOnly) return
    if (
      nextValue !== "open" &&
      nextValue !== "in_progress" &&
      nextValue !== "resolved"
    ) {
      return
    }
    if (nextValue === issue.status) return

    const prevIssues = issues
    setUpdatingId(issue.id)
    setIssues((curr) =>
      curr.map((item) =>
        item.id === issue.id ? { ...item, status: nextValue } : item
      )
    )

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("issues")
        .update({ status: nextValue })
        .eq("id", issue.id)

      if (error) {
        setIssues(prevIssues)
        toast.error(error.message)
        return
      }

      toast.success(
        `Status updated to ${ISSUE_STATUS_META[nextValue].label}`
      )
      router.refresh()
    } catch {
      setIssues(prevIssues)
      toast.error("Failed to update issue status.")
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            All Issues
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track and resolve field and 3D BIM issues across every construction site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="w-fit px-2.5 py-1 text-xs">
            Showing {filteredIssues.length} of {issues.length}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={filteredIssues.length === 0}
            onClick={() => {
              exportIssuesToCsv(filteredIssues)
              toast.success("Issues exported as CSV")
            }}
            className="h-8 gap-1.5 text-xs"
          >
            <Download className="size-3.5 text-safety" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search title, site, or BIM ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 pl-8"
            />
          </div>

          <Select
            value={siteFilter}
            onValueChange={(val) => setSiteFilter(val ?? "all")}
          >
            <SelectTrigger aria-label="Filter by site" className="h-9 w-full">
              <span className="truncate">
                {siteFilter === "all"
                  ? "All Sites"
                  : siteNameById.get(siteFilter) ?? "Site"}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sites</SelectItem>
              {sites.map((site) => (
                <SelectItem key={site.id} value={site.id}>
                  {site.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={severityFilter}
            onValueChange={(val) => {
              if (
                val === "all" ||
                val === "low" ||
                val === "medium" ||
                val === "high" ||
                val === "critical"
              ) {
                setSeverityFilter(val)
              }
            }}
          >
            <SelectTrigger
              aria-label="Filter by severity"
              className="h-9 w-full"
            >
              <span className="truncate">
                {severityFilter === "all"
                  ? "All Severities"
                  : ISSUE_SEVERITY_META[severityFilter].label}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Severities</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (
                val === "all" ||
                val === "open" ||
                val === "in_progress" ||
                val === "resolved"
              ) {
                setStatusFilter(val)
              }
            }}
          >
            <SelectTrigger aria-label="Filter by status" className="h-9 w-full">
              <span className="truncate">
                {statusFilter === "all"
                  ? "All Statuses"
                  : ISSUE_STATUS_META[statusFilter].label}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Issues List */}
      {filteredIssues.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center py-12 text-center">
            <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
              <AlertTriangle className="size-5" />
            </div>
            <CardTitle className="text-base">
              {issues.length === 0
                ? "No issues yet"
                : "No issues match your filters"}
            </CardTitle>
            <CardDescription className="max-w-md">
              {issues.length === 0
                ? "No issues logged yet. Open any site's Issues or 3D Model tab to report the first field or BIM issue."
                : "Try clearing the search query or adjusting the site, severity, or status filters."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredIssues.map((issue) => {
            const sevMeta = ISSUE_SEVERITY_META[issue.severity]
            const statusMeta = ISSUE_STATUS_META[issue.status]
            const isUpdating = updatingId === issue.id
            const targetHref = issue.ifc_element_id
              ? `/sites/${issue.site_id}?tab=model&element=${encodeURIComponent(issue.ifc_element_id)}`
              : `/sites/${issue.site_id}?tab=issues`

            return (
              <Card key={issue.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    {issue.photoSignedUrl && (
                      <button
                        type="button"
                        onClick={() => openPhoto(issue.photoSignedUrl!)}
                        className="group relative size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-20"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={issue.photoSignedUrl}
                          alt={issue.title}
                          loading="lazy"
                          className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span className="sr-only">
                          View photo for {issue.title}
                        </span>
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={sevMeta.className}>
                          {sevMeta.label}
                        </Badge>
                        <Link
                          href={targetHref}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:border-safety/50 hover:text-safety"
                        >
                          <Building2 className="size-3" />
                          <span>{issue.siteName}</span>
                        </Link>
                        {issue.ifc_element_id && (
                          <Link
                            href={targetHref}
                            className="inline-flex items-center gap-1 rounded-full border border-navy/25 bg-navy/10 px-2 py-0.5 font-mono text-[11px] font-medium text-navy transition-colors hover:border-safety/50 hover:text-safety dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                          >
                            <Box className="size-3 text-safety" />
                            <span>BIM #{issue.ifc_element_id}</span>
                          </Link>
                        )}
                      </div>

                      <Link
                        href={targetHref}
                        className="block text-sm font-semibold text-foreground transition-colors hover:text-safety sm:text-base"
                      >
                        {issue.title}
                      </Link>

                      {issue.description && (
                        <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm">
                          {issue.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <User className="size-3.5" />
                          {issue.authorName}
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title={new Date(issue.created_at).toLocaleString()}
                        >
                          <Clock className="size-3.5" />
                          {formatRelativeTime(issue.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Inline Status Control */}
                  <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto sm:self-start">
                    {isUpdating && (
                      <Loader2 className="size-4 animate-spin text-safety" />
                    )}
                    <Select
                      value={issue.status}
                      onValueChange={(val) => handleStatusChange(issue, val)}
                      disabled={readOnly || isUpdating}
                    >
                      <SelectTrigger
                        aria-label={`Status for ${issue.title}`}
                        className={cn(
                          "h-9 w-full text-xs font-medium sm:h-8 sm:w-36",
                          statusMeta.className
                        )}
                      >
                        <span className="truncate">{statusMeta.label}</span>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <PhotoLightbox
        photos={lightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  )
}
