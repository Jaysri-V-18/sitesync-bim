"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Box,
  Building2,
  Calendar,
  Check,
  Clock,
  Loader2,
  MapPin,
  UserCheck,
} from "lucide-react"
import { toast } from "sonner"
import { InfoTooltip } from "@/components/info-tooltip"
import { SiteTeamCard } from "@/components/sites/site-team-card"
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
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  formatShortDate,
  SITE_STATUS_META,
  type ProfileRecord,
  type SiteRecord,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

interface SiteOverviewTabProps {
  site: SiteRecord
  openIssuesCount: number
  updatesCount: number
  isManager: boolean
  canViewAllTeam?: boolean
  canUpdateProgress: boolean
  engineers: ProfileRecord[]
  sitesList: SiteSummary[]
  currentUserProfile: ProfileRecord | null
  renderedAtMs: number
}

function getTimelineSummary(
  startDate: string | null,
  endDate: string | null,
  nowMs: number
): string {
  if (!startDate || !endDate) {
    return "Schedule dates not fully configured"
  }
  const startMs = new Date(startDate).getTime()
  const endMs = new Date(endDate).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return "Check start and end schedule dates"
  }

  const totalDays = Math.max(
    1,
    Math.round((endMs - startMs) / (1000 * 60 * 60 * 24))
  )
  const remainingDays = Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24))

  if (remainingDays < 0) {
    return `${totalDays} day schedule • ${Math.abs(remainingDays)} days past target end`
  }
  if (remainingDays === 0) {
    return `${totalDays} day schedule • Target completion today`
  }
  return `${totalDays} day schedule • ${remainingDays} days remaining`
}

/**
 * Overview tab displaying site metadata, editable completion progress, and timeline dates.
 */
export function SiteOverviewTab({
  site,
  openIssuesCount,
  updatesCount,
  isManager,
  canViewAllTeam = isManager,
  canUpdateProgress,
  engineers,
  sitesList,
  currentUserProfile,
  renderedAtMs,
}: SiteOverviewTabProps) {
  const router = useRouter()
  const [progressValue, setProgressValue] = React.useState<number>(
    site.progress_percent
  )
  const [saving, setSaving] = React.useState(false)
  const [savedNotice, setSavedNotice] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const statusMeta = SITE_STATUS_META[site.status] ?? SITE_STATUS_META.active
  const isDirty = progressValue !== site.progress_percent

  async function handleSaveProgress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSavedNotice(false)

    const clamped = Math.min(100, Math.max(0, Math.round(progressValue)))
    setProgressValue(clamped)
    setSaving(true)

    try {
      const supabase = createClient()
      const { error: updateError } = await supabase
        .from("sites")
        .update({ progress_percent: clamped })
        .eq("id", site.id)

      if (updateError) {
        setError(updateError.message)
        return
      }

      setSavedNotice(true)
      toast.success(`Site progress updated to ${clamped}%`)
      router.refresh()
    } catch {
      setError("Failed to update progress. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Left Column: Site Info + Team */}
      <div className="space-y-6 lg:col-span-2">
        <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="size-4 text-safety" />
                Site Information
              </CardTitle>
              <CardDescription className="mt-1">
                Project metadata and BIM asset readiness
              </CardDescription>
            </div>
            <Badge variant="outline" className={statusMeta.className}>
              {statusMeta.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
          <div className="space-y-1 rounded-lg border border-border/70 bg-muted/30 p-3.5">
            <span className="text-xs font-medium text-muted-foreground">
              Site Name
            </span>
            <p className="text-sm font-semibold text-foreground">{site.name}</p>
          </div>

          <div className="space-y-1 rounded-lg border border-border/70 bg-muted/30 p-3.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <MapPin className="size-3.5" />
              Location
            </span>
            <p className="text-sm font-semibold text-foreground">
              {site.location}
            </p>
          </div>

          <div className="space-y-1 rounded-lg border border-border/70 bg-muted/30 p-3.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <UserCheck className="size-3.5" />
              Client
            </span>
            <p className="text-sm font-semibold text-foreground">
              {site.client}
            </p>
          </div>

          <div className="space-y-1 rounded-lg border border-border/70 bg-muted/30 p-3.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Box className="size-3.5" />
              3D BIM (IFC) File
            </span>
            <p className="truncate text-sm font-semibold text-foreground">
              {site.ifc_file_url ? site.ifc_file_url : "Not uploaded yet"}
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs sm:col-span-2">
            <span className="text-muted-foreground">
              Site Activity Summary
            </span>
            <span className="font-medium text-foreground">
              {updatesCount} {updatesCount === 1 ? "update" : "updates"} •{" "}
              {openIssuesCount}{" "}
              {openIssuesCount === 1 ? "open issue" : "open issues"}
            </span>
          </div>
        </CardContent>
      </Card>

        <SiteTeamCard
          siteId={site.id}
          siteName={site.name}
          isManager={canViewAllTeam}
          readOnly={!isManager}
          engineers={engineers}
          sitesList={sitesList}
          currentUserProfile={currentUserProfile}
        />
      </div>

      {/* Right Column: Editable Progress & Timeline */}
      <div className="space-y-6">
        {/* Editable Progress */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-1.5 text-base">
              <span>Completion Progress</span>
              <InfoTooltip
                label="What is Completion Progress?"
                text="Overall completion percentage (0% to 100%) for this site. Every saved change is recorded for progress charts."
              />
            </CardTitle>
            <CardDescription>
              {canUpdateProgress
                ? "Adjust and save site completion percentage"
                : "You have view-only access to site progress"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProgress} className="space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {progressValue}%
                </span>
                <span className="text-xs text-muted-foreground">
                  Saved: {site.progress_percent}%
                </span>
              </div>

              <Progress
                value={progressValue}
                className="w-full [&_[data-slot=progress-track]]:h-2.5"
              />

              {canUpdateProgress ? (
                <>
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="progress-range" className="text-xs">
                        Adjust completion
                      </Label>
                      <div className="flex items-center gap-1">
                        <Input
                          id="progress-number"
                          type="number"
                          min={0}
                          max={100}
                          value={progressValue}
                          onChange={(e) => {
                            setSavedNotice(false)
                            const next = Number(e.target.value)
                            setProgressValue(
                              Number.isNaN(next)
                                ? 0
                                : Math.min(100, Math.max(0, next))
                            )
                          }}
                          className="h-8 w-16 text-right tabular-nums"
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                      </div>
                    </div>

                    <input
                      id="progress-range"
                      type="range"
                      min={0}
                      max={100}
                      value={progressValue}
                      onChange={(e) => {
                        setSavedNotice(false)
                        setProgressValue(Number(e.target.value))
                      }}
                      aria-label="Site completion percentage"
                      className="h-2 w-full cursor-pointer accent-safety"
                    />

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[25, 50, 75, 100].map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setSavedNotice(false)
                            setProgressValue(preset)
                          }}
                        >
                          {preset}%
                        </Button>
                      ))}
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {savedNotice && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="size-3.5" />
                      Progress saved to Supabase
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={saving || !isDirty}
                    className="h-10 w-full bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Progress"
                    )}
                  </Button>
                </>
              ) : (
                <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  You have view-only access to site progress. Contact your manager if you need permission to update progress.
                </p>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Timeline Card */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="size-4 text-safety" />
              Project Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">
                  Start Date
                </span>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {formatShortDate(site.start_date)}
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">
                  End Date
                </span>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {formatShortDate(site.end_date)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
              <Clock className="size-3.5 shrink-0 text-safety" />
              <span>
                {getTimelineSummary(site.start_date, site.end_date, renderedAtMs)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
