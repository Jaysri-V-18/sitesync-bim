"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  HardHat,
  Loader2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { InfoTooltip } from "@/components/info-tooltip"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  getEnabledPermissionBadges,
  hasAllEngineerPermissions,
  resolveEngineerPermissions,
  type ProfileRecord,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

interface SiteTeamCardProps {
  siteId: string
  siteName: string
  isManager: boolean
  readOnly?: boolean
  engineers: ProfileRecord[]
  sitesList: SiteSummary[]
  currentUserProfile: ProfileRecord | null
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim()
  if (!source) return "E"
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

/**
 * Team section on the Site Overview tab showing assigned engineers and
 * allowing managers to assign or remove engineers.
 */
export function SiteTeamCard({
  siteId,
  siteName,
  isManager,
  readOnly = false,
  engineers,
  sitesList,
  currentUserProfile,
}: SiteTeamCardProps) {
  const router = useRouter()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [pendingUserId, setPendingUserId] = React.useState<string | null>(null)

  const siteNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const s of sitesList) {
      map.set(s.id, s.name)
    }
    return map
  }, [sitesList])

  const assignedEngineers = isManager
    ? engineers.filter((e) => e.assigned_site_id === siteId)
    : currentUserProfile
      ? [currentUserProfile]
      : []

  const availableEngineers = isManager
    ? engineers.filter((e) => e.assigned_site_id !== siteId)
    : []

  async function handleAssign(engineer: ProfileRecord) {
    setPendingUserId(engineer.id)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("profiles")
        .update({ assigned_site_id: siteId })
        .eq("id", engineer.id)

      if (error) {
        toast.error(error.message)
        return
      }

      toast.success(
        `${engineer.full_name || engineer.email} assigned to ${siteName}`
      )
      setDialogOpen(false)
      router.refresh()
    } catch {
      toast.error("Could not assign engineer. Please try again.")
    } finally {
      setPendingUserId(null)
    }
  }

  async function handleRemove(engineer: ProfileRecord) {
    setPendingUserId(engineer.id)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("profiles")
        .update({ assigned_site_id: null })
        .eq("id", engineer.id)

      if (error) {
        toast.error(error.message)
        return
      }

      toast.success(
        `${engineer.full_name || engineer.email} removed from ${siteName}`
      )
      router.refresh()
    } catch {
      toast.error("Could not remove engineer. Please try again.")
    } finally {
      setPendingUserId(null)
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-border/70 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-safety" />
              Team
            </CardTitle>
            <CardDescription className="mt-1">
              {isManager
                ? "Site engineers assigned to this construction site"
                : "Your active assignment on this construction site"}
            </CardDescription>
          </div>

          {isManager && !readOnly && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger
                render={
                  <Button
                    size="sm"
                    className="h-9 gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
                  />
                }
              >
                <UserPlus className="size-4" />
                <span>Assign engineer</span>
              </DialogTrigger>

              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Assign Engineer to {siteName}</DialogTitle>
                  <DialogDescription>
                    Pick an unassigned engineer or reassign an engineer from another site.
                  </DialogDescription>
                </DialogHeader>

                <div className="max-h-80 space-y-2 overflow-y-auto pt-1">
                  {availableEngineers.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      All registered engineers are already assigned to this site.
                    </div>
                  ) : (
                    availableEngineers.map((engineer) => {
                      const currentSiteLabel = engineer.assigned_site_id
                        ? siteNameById.get(engineer.assigned_site_id) ??
                          "Another site"
                        : null
                      const isWorking = pendingUserId === engineer.id

                      return (
                        <div
                          key={engineer.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-muted/20 p-3"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar size="sm" className="size-8 shrink-0">
                              <AvatarFallback className="bg-navy text-[11px] font-semibold text-navy-foreground dark:bg-safety dark:text-safety-foreground">
                                {getInitials(
                                  engineer.full_name,
                                  engineer.email
                                )}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {engineer.full_name || "Unnamed Engineer"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {engineer.email || "No email"}
                              </p>
                              <div className="mt-1">
                                {currentSiteLabel ? (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] text-muted-foreground"
                                  >
                                    Currently at: {currentSiteLabel}
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-400"
                                  >
                                    Unassigned
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            disabled={pendingUserId !== null}
                            onClick={() => handleAssign(engineer)}
                            className="shrink-0 bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
                          >
                            {isWorking ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              "Assign"
                            )}
                          </Button>
                        </div>
                      )
                    })
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {assignedEngineers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-8 text-center">
            <HardHat className="mb-2 size-6 text-muted-foreground/70" />
            <p className="text-sm font-medium text-foreground">
              No engineers assigned yet
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isManager
                ? "Click \"Assign engineer\" above to add field engineers to this site."
                : "Site engineers assigned by your manager will appear here."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {assignedEngineers.map((engineer) => {
              const isRemoving = pendingUserId === engineer.id
              const perms = resolveEngineerPermissions(engineer)
              const fullAccess = hasAllEngineerPermissions(perms)
              const permBadges = getEnabledPermissionBadges(perms)

              return (
                <li
                  key={engineer.id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Avatar size="default" className="size-9 shrink-0">
                      <AvatarFallback className="bg-navy text-xs font-semibold text-navy-foreground dark:bg-safety dark:text-safety-foreground">
                        {getInitials(engineer.full_name, engineer.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 space-y-1">
                      <div>
                        <p className="truncate text-sm font-medium text-foreground">
                          {engineer.full_name || "Site Engineer"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {engineer.email || "Assigned Site Engineer"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {fullAccess ? (
                          <span className="inline-flex items-center gap-1">
                            <Badge
                              variant="outline"
                              className="border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-400"
                            >
                              Full access
                            </Badge>
                            <InfoTooltip
                              label="What is Full access?"
                              text="All six engineer editing permissions are enabled: Costs, Reports, Daily Log, Files, Issues, and Progress."
                            />
                          </span>
                        ) : permBadges.length === 0 ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-muted-foreground"
                          >
                            View only
                          </Badge>
                        ) : (
                          permBadges.map((label) => (
                            <Badge
                              key={label}
                              variant="outline"
                              className="border-safety/30 bg-safety/10 text-[10px] text-safety"
                            >
                              {label}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {isManager && !readOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pendingUserId !== null}
                      onClick={() => handleRemove(engineer)}
                      className="shrink-0 self-end gap-1.5 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive sm:self-auto"
                    >
                      {isRemoving ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="size-3.5" />
                      )}
                      <span>Remove</span>
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
