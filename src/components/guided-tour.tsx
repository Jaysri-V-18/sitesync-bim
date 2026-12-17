"use client"

import * as React from "react"
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { EngineerPermissions } from "@/lib/sitesync"
import { cn } from "@/lib/utils"

interface TourStep {
  id: string
  title: string
  description: string
  selector?: string
  mobileNote?: string
  accessBadge?: {
    label: string
    editable: boolean
  }
}

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

interface GuidedTourProps {
  open: boolean
  onClose: () => void
  role: "manager" | "engineer" | null
  assignedSiteId: string | null
  permissions: EngineerPermissions
}

function buildManagerSteps(): TourStep[] {
  return [
    {
      id: "manager-welcome",
      title: "Welcome to SiteSync BIM",
      description:
        "Here is a quick tour of your manager workspace. You can replay this guide anytime by clicking \"Take the tour\" in the top bar.",
    },
    {
      id: "manager-kpis",
      selector: '[data-tour="dashboard-kpis"]',
      title: "Portfolio Dashboard Cards",
      description:
        "See your total sites, active projects, open issues, and critical issues across every site at a glance.",
    },
    {
      id: "manager-sites",
      selector: '[data-tour="dashboard-sites"]',
      title: "Site Cards",
      description:
        "Each card shows completion progress, total spent, budget used, and open issues. Click any site to open its workspace and 3D model.",
    },
    {
      id: "manager-team",
      selector: '[data-tour="nav-team"]',
      title: "Team Page",
      description:
        "Assign engineers to construction sites and control which tabs each engineer can view or edit.",
      mobileNote:
        "On mobile, tap the menu button at the top left and choose Team.",
    },
    {
      id: "manager-reports",
      selector: '[data-tour="nav-reports"]',
      title: "Reports Page",
      description:
        "Review progress trends, issue charts, and cost vs. budget graphs, or export a weekly PDF summary for any site.",
      mobileNote:
        "On mobile, tap the menu button at the top left and choose Reports.",
    },
    {
      id: "manager-bell",
      selector: '[data-tour="notifications-bell"]',
      title: "Notification Bell",
      description:
        "Receive live alerts here whenever a critical issue is reported, a daily report is submitted, or a site passes 80% or 100% of its budget.",
    },
  ]
}

function buildEngineerSteps(
  assignedSiteId: string | null,
  permissions: EngineerPermissions
): TourStep[] {
  if (!assignedSiteId) {
    return [
      {
        id: "engineer-unassigned-welcome",
        title: "Welcome to SiteSync BIM",
        description:
          "Your engineer account is ready. Once your project manager assigns you to a construction site, your site workspace and 3D model will open automatically.",
      },
      {
        id: "engineer-unassigned-bell",
        selector: '[data-tour="notifications-bell"]',
        title: "Notifications & Help",
        description:
          "Check this bell for live alerts when your site updates. You can also open Help in the navigation menu anytime.",
      },
    ]
  }

  const updatesEditable =
    permissions.can_submit_reports || permissions.can_upload_files
  const updatesBadgeLabel =
    permissions.can_submit_reports && permissions.can_upload_files
      ? "Can edit"
      : permissions.can_submit_reports
        ? "Reports only"
        : permissions.can_upload_files
          ? "Files only"
          : "View only"
  const updatesDescription =
    permissions.can_submit_reports && permissions.can_upload_files
      ? "You can upload site photos and files, and submit structured daily reports."
      : permissions.can_submit_reports
        ? "You can submit structured daily reports. Uploading photos or files is view-only."
        : permissions.can_upload_files
          ? "You can upload site photos and files. Submitting daily reports is view-only."
          : "View only. You can read photos, files, and daily reports posted for your site."

  return [
    {
      id: "engineer-tabs",
      selector: '[data-tour="site-tabs-list"]',
      title: "Your Site Tabs",
      description:
        "Everything for your assigned site lives in these tabs. Next, we will highlight each tab and show what you can edit based on your permissions.",
    },
    {
      id: "engineer-daily-log",
      selector: '[data-tour="tab-daily-log"]',
      title: "Daily Log",
      accessBadge: {
        label: permissions.can_manage_daily_log ? "Can edit" : "View only",
        editable: permissions.can_manage_daily_log,
      },
      description: permissions.can_manage_daily_log
        ? "You can add, edit, and delete your own daily work tasks and quantities here."
        : "View only. You can read daily tasks logged by the team, but need Daily Work Log permission to add entries.",
    },
    {
      id: "engineer-costs",
      selector: '[data-tour="tab-costs"]',
      title: "Costs",
      accessBadge: {
        label: permissions.can_manage_costs ? "Can edit" : "View only",
        editable: permissions.can_manage_costs,
      },
      description: permissions.can_manage_costs
        ? "You can log labour, material, equipment, and subcontractor expenses and track the site budget."
        : "View only. You can see spend totals and budget used, while your manager controls cost edits.",
    },
    {
      id: "engineer-updates",
      selector: '[data-tour="tab-updates"]',
      title: "Updates",
      accessBadge: {
        label: updatesBadgeLabel,
        editable: updatesEditable,
      },
      description: updatesDescription,
    },
    {
      id: "engineer-issues",
      selector: '[data-tour="tab-issues"]',
      title: "Issues",
      accessBadge: {
        label: permissions.can_manage_issues ? "Can edit" : "View only",
        editable: permissions.can_manage_issues,
      },
      description: permissions.can_manage_issues
        ? "You can report new field issues, attach photos, and update the status of issues you created."
        : "View only. You can inspect site issues and click BIM-linked items to jump straight to the 3D element.",
    },
    {
      id: "engineer-model",
      selector: '[data-tour="tab-model"]',
      title: "3D Model",
      accessBadge: {
        label: permissions.can_manage_issues
          ? "Can pin issues"
          : "View & inspect",
        editable: permissions.can_manage_issues,
      },
      description: permissions.can_manage_issues
        ? "Explore the 3D IFC building, inspect element properties, and click any 3D element to pin an issue to it."
        : "Explore the 3D IFC building, inspect element properties, and view color-coded pinned issues.",
    },
    {
      id: "engineer-overview",
      selector: '[data-tour="tab-overview"]',
      title: "Overview & Progress",
      accessBadge: {
        label: permissions.can_update_progress
          ? "Can edit progress"
          : "View only",
        editable: permissions.can_update_progress,
      },
      description: permissions.can_update_progress
        ? "View site schedule and teammates, and update the site completion percentage."
        : "View site schedule, teammates, and current completion progress. Open Help in the menu anytime.",
    },
  ]
}

/**
 * Lightweight, responsive spotlight tour for managers and site engineers.
 */
export function GuidedTour({
  open,
  onClose,
  role,
  assignedSiteId,
  permissions,
}: GuidedTourProps) {
  if (!open) return null

  return (
    <GuidedTourContent
      key={role ?? "guest"}
      onClose={onClose}
      role={role}
      assignedSiteId={assignedSiteId}
      permissions={permissions}
    />
  )
}

function GuidedTourContent({
  onClose,
  role,
  assignedSiteId,
  permissions,
}: Omit<GuidedTourProps, "open">) {
  const [stepIndex, setStepIndex] = React.useState(0)
  const [rect, setRect] = React.useState<SpotlightRect | null>(null)
  const [viewport, setViewport] = React.useState({ width: 1024, height: 768 })

  const steps = React.useMemo(() => {
    if (role === "manager") {
      return buildManagerSteps()
    }
    return buildEngineerSteps(assignedSiteId, permissions)
  }, [assignedSiteId, permissions, role])

  const currentStep = steps[stepIndex] ?? steps[0]

  const measureTarget = React.useCallback(() => {
    if (typeof window === "undefined") return
    setViewport({ width: window.innerWidth, height: window.innerHeight })

    if (!currentStep?.selector) {
      setRect(null)
      return
    }

    const el = document.querySelector<HTMLElement>(currentStep.selector)
    if (!el) {
      setRect(null)
      return
    }

    const box = el.getBoundingClientRect()
    if (box.width <= 0 || box.height <= 0) {
      setRect(null)
      return
    }

    const padding = 6
    setRect({
      top: Math.max(4, box.top - padding),
      left: Math.max(4, box.left - padding),
      width: Math.min(window.innerWidth - 8, box.width + padding * 2),
      height: Math.min(window.innerHeight - 8, box.height + padding * 2),
    })
  }, [currentStep])

  React.useEffect(() => {
    let scrollTimer: number | undefined
    if (currentStep?.selector) {
      const el = document.querySelector<HTMLElement>(currentStep.selector)
      if (el) {
        const box = el.getBoundingClientRect()
        if (box.width > 0 && box.height > 0) {
          el.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
            inline: "center",
          })
          scrollTimer = window.setTimeout(measureTarget, 240)
        }
      }
    }

    const rafId = window.requestAnimationFrame(measureTarget)
    window.addEventListener("resize", measureTarget)
    window.addEventListener("scroll", measureTarget, true)

    return () => {
      window.cancelAnimationFrame(rafId)
      if (scrollTimer) window.clearTimeout(scrollTimer)
      window.removeEventListener("resize", measureTarget)
      window.removeEventListener("scroll", measureTarget, true)
    }
  }, [currentStep, measureTarget])

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose()
      } else if (event.key === "ArrowRight") {
        setStepIndex((prev) =>
          prev < steps.length - 1 ? prev + 1 : prev
        )
      } else if (event.key === "ArrowLeft") {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : prev))
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose, steps.length])

  if (!currentStep) return null

  const isFirst = stepIndex === 0
  const isLast = stepIndex === steps.length - 1
  const isMobile = viewport.width < 640

  // Compute popover card position on desktop or safe top/bottom dock on mobile
  const popoverStyle: React.CSSProperties = (() => {
    if (isMobile) {
      const targetInBottomHalf =
        rect !== null && rect.top + rect.height / 2 > viewport.height * 0.52
      return targetInBottomHalf
        ? {
            top: 16,
            left: 12,
            right: 12,
          }
        : {
            bottom: 16,
            left: 12,
            right: 12,
          }
    }

    const cardWidth = Math.min(360, viewport.width - 24)
    if (!rect) {
      return {
        top: "50%",
        left: "50%",
        width: cardWidth,
        transform: "translate(-50%, -50%)",
      }
    }

    const spaceBelow = viewport.height - (rect.top + rect.height)
    const spaceAbove = rect.top
    const placeBelow = spaceBelow >= 210 || spaceBelow >= spaceAbove

    const clampedLeft = Math.max(
      12,
      Math.min(
        rect.left + rect.width / 2 - cardWidth / 2,
        viewport.width - cardWidth - 12
      )
    )

    if (placeBelow) {
      return {
        top: Math.min(rect.top + rect.height + 12, viewport.height - 230),
        left: clampedLeft,
        width: cardWidth,
      }
    }

    return {
      bottom: Math.min(
        viewport.height - rect.top + 12,
        viewport.height - 230
      ),
      left: clampedLeft,
      width: cardWidth,
    }
  })()

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
      className="fixed inset-0 z-50"
    >
      {/* Backdrop: either full dim (centered card) or cutout spotlight shadow */}
      {rect ? (
        <>
          <div
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed rounded-xl ring-2 ring-safety transition-all duration-200"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.62)",
            }}
          />
        </>
      ) : (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
        />
      )}

      {/* Floating Tour Card */}
      <div
        style={popoverStyle}
        className="fixed z-50 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-2xl ring-1 ring-foreground/10 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-safety/15 px-2 py-0.5 text-[11px] font-semibold text-safety">
              <Sparkles className="size-3" />
              Step {stepIndex + 1} of {steps.length}
            </span>
            {currentStep.accessBadge && (
              <Badge
                variant="outline"
                className={cn(
                  "text-[11px]",
                  currentStep.accessBadge.editable
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-border bg-muted/50 text-muted-foreground"
                )}
              >
                {currentStep.accessBadge.label}
              </Badge>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-2.5 space-y-1.5">
          <h3
            id="guided-tour-title"
            className="text-base font-semibold tracking-tight text-foreground"
          >
            {currentStep.title}
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {currentStep.description}
          </p>
          {!rect && currentStep.mobileNote && (
            <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">
              {currentStep.mobileNote}
            </p>
          )}
        </div>

        {/* Progress Dots + Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back</span>
              </Button>
            )}

            {isLast ? (
              <Button
                type="button"
                size="sm"
                onClick={onClose}
                className="h-8 gap-1 bg-safety px-3 text-xs text-safety-foreground hover:bg-safety/90"
              >
                <Check className="size-3.5" />
                <span>Done</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))
                }
                className="h-8 gap-1 bg-safety px-3 text-xs text-safety-foreground hover:bg-safety/90"
              >
                <span>Next</span>
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
