"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  Box,
  Clock,
  Loader2,
  Plus,
  User,
} from "lucide-react"
import { toast } from "sonner"
import { CreateIssueDialog } from "@/components/issues/create-issue-dialog"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  formatRelativeTime,
  ISSUE_SEVERITY_META,
  ISSUE_STATUS_META,
  type IssueStatus,
  type IssueWithDetails,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface SiteIssuesTabProps {
  siteId: string
  currentUserId: string
  isManager: boolean
  canManageIssues: boolean
  canUploadFiles: boolean
  issues: IssueWithDetails[]
  hasIfcModel: boolean
  onFocusElement: (ifcElementId: string) => void
}

type StatusFilter = "all" | IssueStatus

/**
 * Site Issues tab displaying all site issues with inline status updates,
 * photo lightbox, standalone issue creation, and 3D BIM element navigation.
 */
export function SiteIssuesTab({
  siteId,
  currentUserId,
  isManager,
  canManageIssues,
  canUploadFiles,
  issues,
  hasIfcModel,
  onFocusElement,
}: SiteIssuesTabProps) {
  const router = useRouter()
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [updatingId, setUpdatingId] = React.useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  const filteredIssues = React.useMemo(() => {
    if (statusFilter === "all") return issues
    return issues.filter((issue) => issue.status === statusFilter)
  }, [issues, statusFilter])

  const lightboxPhotos = React.useMemo<LightboxPhoto[]>(() => {
    return issues
      .filter((issue) => !!issue.photoSignedUrl)
      .map((issue) => ({
        url: issue.photoSignedUrl!,
        name: issue.title,
        title: issue.title,
        meta: `${issue.authorName} • ${formatRelativeTime(issue.created_at)}`,
      }))
  }, [issues])

  function openPhoto(url: string) {
    const idx = lightboxPhotos.findIndex((p) => p.url === url)
    if (idx !== -1) setLightboxIndex(idx)
  }

  async function handleStatusChange(
    issue: IssueWithDetails,
    nextValue: string | null
  ) {
    if (
      nextValue !== "open" &&
      nextValue !== "in_progress" &&
      nextValue !== "resolved"
    ) {
      return
    }
    if (nextValue === issue.status) return

    setUpdatingId(issue.id)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("issues")
        .update({ status: nextValue })
        .eq("id", issue.id)

      if (error) {
        toast.error(error.message)
        return
      }

      toast.success(
        `Status updated to ${ISSUE_STATUS_META[nextValue].label}`
      )
      router.refresh()
    } catch {
      toast.error("Failed to update issue status.")
    } finally {
      setUpdatingId(null)
    }
  }

  const openCount = issues.filter((i) => i.status === "open").length
  const inProgressCount = issues.filter((i) => i.status === "in_progress").length
  const resolvedCount = issues.filter((i) => i.status === "resolved").length

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "all", label: `All (${issues.length})` },
              { value: "open", label: `Open (${openCount})` },
              { value: "in_progress", label: `In Progress (${inProgressCount})` },
              { value: "resolved", label: `Resolved (${resolvedCount})` },
            ] as { value: StatusFilter; label: string }[]
          ).map((pill) => (
            <Button
              key={pill.value}
              type="button"
              variant={statusFilter === pill.value ? "default" : "outline"}
              size="sm"
              onClick={() => setStatusFilter(pill.value)}
              className={cn(
                "h-8 text-xs",
                statusFilter === pill.value &&
                  "bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
              )}
            >
              {pill.label}
            </Button>
          ))}
        </div>

        {canManageIssues ? (
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-9 gap-1.5 self-start bg-safety text-safety-foreground hover:bg-safety/90 sm:self-auto"
          >
            <Plus className="size-4" />
            <span>New Issue</span>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">
            You have view-only access to issues
          </span>
        )}
      </div>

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
                : "No issues match this filter"}
            </CardTitle>
            <CardDescription className="max-w-md">
              {issues.length === 0
                ? canManageIssues
                  ? 'No issues yet. Click "New Issue" above or select an element in the 3D Model tab to report the first problem.'
                  : "No issues yet. Any field or 3D model issues logged for this site will appear here."
                : "Try switching the status filter above to see other site issues."}
            </CardDescription>
            {issues.length === 0 && canManageIssues && (
              <div className="pt-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
                >
                  <Plus className="size-4" />
                  <span>New Issue</span>
                </Button>
              </div>
            )}
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredIssues.map((issue) => {
            const sevMeta = ISSUE_SEVERITY_META[issue.severity]
            const statusMeta = ISSUE_STATUS_META[issue.status]
            const isUpdating = updatingId === issue.id
            const hasBimLink = Boolean(issue.ifc_element_id)

            return (
              <Card
                key={issue.id}
                onClick={() => {
                  if (issue.ifc_element_id && hasIfcModel) {
                    onFocusElement(issue.ifc_element_id)
                  }
                }}
                className={cn(
                  "transition-colors",
                  hasBimLink &&
                    hasIfcModel &&
                    "cursor-pointer hover:border-safety/50"
                )}
              >
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    {issue.photoSignedUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openPhoto(issue.photoSignedUrl!)
                        }}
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
                        {issue.ifc_element_id && (
                          <Badge
                            variant="outline"
                            className="gap-1 border-navy/25 bg-navy/10 font-mono text-[11px] text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                          >
                            <Box className="size-3 text-safety" />
                            <span>BIM #{issue.ifc_element_id}</span>
                          </Badge>
                        )}
                      </div>

                      <h4 className="text-sm font-semibold text-foreground sm:text-base">
                        {issue.title}
                      </h4>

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
                        {hasBimLink && hasIfcModel && (
                          <span className="font-medium text-safety">
                            Click to inspect in 3D Model &rarr;
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Inline Status Control */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto sm:self-start"
                  >
                    {canManageIssues &&
                    (isManager || issue.created_by === currentUserId) ? (
                      <>
                        {isUpdating && (
                          <Loader2 className="size-4 animate-spin text-safety" />
                        )}
                        <Select
                          value={issue.status}
                          onValueChange={(val) =>
                            handleStatusChange(issue, val)
                          }
                          disabled={isUpdating}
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
                            <SelectItem value="in_progress">
                              In Progress
                            </SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                          </SelectContent>
                        </Select>
                      </>
                    ) : (
                      <Badge variant="outline" className={statusMeta.className}>
                        {statusMeta.label}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <CreateIssueDialog
        siteId={siteId}
        currentUserId={currentUserId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        ifcElement={null}
        canUploadFiles={canUploadFiles}
      />

      <PhotoLightbox
        photos={lightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  )
}
