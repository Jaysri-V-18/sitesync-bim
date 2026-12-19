"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Building2,
  HardHat,
  Loader2,
  Shield,
  ShieldCheck,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  ALL_PERMISSIONS_OFF,
  ALL_PERMISSIONS_ON,
  ENGINEER_PERMISSION_META,
  ENGINEER_PERMISSION_PRESETS,
  formatPermissionSummary,
  hasAllEngineerPermissions,
  resolveEngineerPermissions,
  type EngineerPermissionKey,
  type EngineerPermissions,
  type ProfileRecord,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface TeamManagementTableProps {
  initialProfiles: ProfileRecord[]
  sites: SiteSummary[]
  currentUserId: string
  migrationNotice?: string | null
  readOnly?: boolean
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim()
  if (!source) return "U"
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

const UNASSIGNED_VALUE = "__unassigned__"

function PermissionSwitch({
  checked,
  disabled,
  label,
  onCheckedChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onCheckedChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-safety" : "bg-muted-foreground/30"
      )}
    >
      <span
        className={cn(
          "pointer-events-none block size-4 rounded-full bg-white shadow-xs transition-transform",
          checked ? "translate-x-4" : "translate-x-0"
        )}
      />
    </button>
  )
}

/**
 * Manager workspace directory for assigning site engineers to sites and
 * managing granular per-engineer permissions (single-manager model).
 */
export function TeamManagementTable({
  initialProfiles,
  sites,
  currentUserId,
  migrationNotice = null,
  readOnly = false,
}: TeamManagementTableProps) {
  const router = useRouter()
  const [profiles, setProfiles] = React.useState<ProfileRecord[]>(initialProfiles)
  const [savingUserId, setSavingUserId] = React.useState<string | null>(null)

  const siteNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const site of sites) {
      map.set(site.id, site.name)
    }
    return map
  }, [sites])

  const managersCount = profiles.filter((p) => p.role === "manager").length
  const engineersCount = profiles.filter((p) => p.role === "engineer").length
  const unassignedCount = profiles.filter(
    (p) => p.role === "engineer" && !p.assigned_site_id
  ).length

  async function handleSiteChange(
    profile: ProfileRecord,
    nextValue: string | null
  ) {
    if (readOnly) return
    if (!nextValue) return
    const nextSiteId = nextValue === UNASSIGNED_VALUE ? null : nextValue
    if (nextSiteId === profile.assigned_site_id) return

    const previousProfiles = profiles
    setSavingUserId(profile.id)
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === profile.id ? { ...p, assigned_site_id: nextSiteId } : p
      )
    )

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("profiles")
        .update({ assigned_site_id: nextSiteId })
        .eq("id", profile.id)

      if (error) {
        setProfiles(previousProfiles)
        toast.error(error.message)
        return
      }

      const siteLabel = nextSiteId
        ? siteNameById.get(nextSiteId) ?? "selected site"
        : "Unassigned"
      toast.success(
        `${profile.full_name || profile.email} assigned to ${siteLabel}`
      )
      router.refresh()
    } catch {
      setProfiles(previousProfiles)
      toast.error("Failed to update assigned site.")
    } finally {
      setSavingUserId(null)
    }
  }

  async function updateEngineerPermissions(
    profile: ProfileRecord,
    nextPerms: EngineerPermissions,
    successMessage: string
  ) {
    if (readOnly) return
    const previousProfiles = profiles
    setSavingUserId(profile.id)
    setProfiles((prev) =>
      prev.map((p) => (p.id === profile.id ? { ...p, ...nextPerms } : p))
    )

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("profiles")
        .update(nextPerms)
        .eq("id", profile.id)

      if (error) {
        setProfiles(previousProfiles)
        toast.error(error.message)
        return
      }

      toast.success(successMessage)
      router.refresh()
    } catch {
      setProfiles(previousProfiles)
      toast.error("Failed to update engineer permissions.")
    } finally {
      setSavingUserId(null)
    }
  }

  function handleToggleSinglePermission(
    profile: ProfileRecord,
    key: EngineerPermissionKey,
    nextVal: boolean
  ) {
    const current = resolveEngineerPermissions(profile)
    const nextPerms: EngineerPermissions = {
      ...current,
      [key]: nextVal,
    }
    const meta = ENGINEER_PERMISSION_META.find((m) => m.key === key)
    void updateEngineerPermissions(
      profile,
      nextPerms,
      `${meta?.label ?? "Permission"} ${nextVal ? "enabled" : "disabled"} for ${profile.full_name || profile.email}`
    )
  }

  function handleToggleMasterFullAccess(profile: ProfileRecord) {
    const current = resolveEngineerPermissions(profile)
    const isCurrentlyFull = hasAllEngineerPermissions(current)
    const nextPerms = isCurrentlyFull
      ? { ...ALL_PERMISSIONS_OFF }
      : { ...ALL_PERMISSIONS_ON }
    void updateEngineerPermissions(
      profile,
      nextPerms,
      `${isCurrentlyFull ? "Disabled full access" : "Granted full access"} for ${profile.full_name || profile.email}`
    )
  }

  function handleApplyPreset(
    profile: ProfileRecord,
    presetLabel: string,
    presetPerms: EngineerPermissions
  ) {
    void updateEngineerPermissions(
      profile,
      presetPerms,
      `Applied "${presetLabel}" permissions to ${profile.full_name || profile.email}`
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Team Management
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Assign site engineers to construction sites and control granular permissions per engineer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
            <Shield className="size-3.5 text-navy dark:text-slate-200" />
            {managersCount} {managersCount === 1 ? "Manager" : "Managers"}
          </Badge>
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
            <HardHat className="size-3.5 text-safety" />
            {engineersCount} {engineersCount === 1 ? "Engineer" : "Engineers"}
          </Badge>
          {unassignedCount > 0 && (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-700 dark:text-amber-400"
            >
              {unassignedCount} unassigned
            </Badge>
          )}
        </div>
      </div>

      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{migrationNotice}</span>
        </div>
      )}

      {/* Team Members */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4 text-safety" />
            Workspace Members ({profiles.length})
          </CardTitle>
          <CardDescription>
            New signups join as restricted Site Engineers. Managers are provisioned only directly in Supabase.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {profiles.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No team members yet. Engineers will appear here after they sign up.
            </div>
          ) : (
            <div className="divide-y divide-border/80">
              {profiles.map((profile) => {
                const isSelf = profile.id === currentUserId
                const isSaving = savingUserId === profile.id
                const isDemoProfile = profile.role === "demo_manager"
                const isProfileManager =
                  profile.role === "manager" || isDemoProfile
                const perms = resolveEngineerPermissions(
                  profile,
                  profile.role === "manager"
                )
                const isFullAccess =
                  !isProfileManager && hasAllEngineerPermissions(perms)
                const summaryText = isDemoProfile
                  ? "Read-only manager demo view"
                  : isProfileManager
                    ? "Full portfolio & administrative access"
                    : formatPermissionSummary(perms)
                const assignedSiteName = profile.assigned_site_id
                  ? siteNameById.get(profile.assigned_site_id) ?? "Assigned site"
                  : "Unassigned"

                return (
                  <div key={profile.id} className="space-y-4 p-4 sm:p-6">
                    {/* Top Row: Identity, Role Badge, Site Assignment */}
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar size="default" className="size-10 shrink-0">
                          <AvatarFallback className="bg-navy text-xs font-semibold text-navy-foreground dark:bg-safety dark:text-safety-foreground">
                            {getInitials(profile.full_name, profile.email)}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-foreground sm:text-base">
                              {profile.full_name || "Unnamed User"}
                            </span>
                            {isSelf && (
                              <Badge variant="secondary" className="text-[10px]">
                                You
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[11px]",
                                isProfileManager
                                  ? "border-navy/30 bg-navy/10 text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                                  : "border-safety/30 bg-safety/10 text-safety"
                              )}
                            >
                              {isDemoProfile
                                ? "Manager (Demo)"
                                : isProfileManager
                                  ? "Manager"
                                  : "Site Engineer"}
                            </Badge>
                            {isFullAccess && (
                              <span className="inline-flex items-center gap-1">
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-emerald-500/35 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-400"
                                >
                                  <ShieldCheck className="size-3" />
                                  Full access
                                </Badge>
                                <InfoTooltip
                                  label="What is Full access?"
                                  text="All six engineer editing permissions are turned on: Costs, Reports, Daily Log, Files, Issues, and Progress."
                                />
                              </span>
                            )}
                            {isSaving && (
                              <Loader2 className="size-3.5 animate-spin text-safety" />
                            )}
                          </div>

                          <p className="truncate text-xs text-muted-foreground">
                            {profile.email || "No email stored"}
                          </p>
                          <p className="text-xs font-medium text-muted-foreground">
                            {summaryText}
                          </p>
                        </div>
                      </div>

                      {/* Assigned Site Selector (or All sites for Manager) */}
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center md:shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">
                          Site:
                        </span>
                        {isProfileManager ? (
                          <div className="inline-flex h-9 w-full items-center gap-1.5 rounded-lg border border-border/60 bg-muted/30 px-3 text-xs text-muted-foreground sm:w-52">
                            <Building2 className="size-3.5 shrink-0" />
                            <span className="truncate">All sites (Manager)</span>
                          </div>
                        ) : (
                          <div className="flex w-full items-center gap-2 sm:w-auto">
                            <Select
                              value={profile.assigned_site_id ?? UNASSIGNED_VALUE}
                              onValueChange={(value) =>
                                handleSiteChange(profile, value)
                              }
                              disabled={readOnly || isSaving}
                            >
                              <SelectTrigger
                                aria-label={`Assigned site for ${profile.full_name || profile.email}`}
                                className="h-9 w-full sm:w-56"
                              >
                                <span className="truncate">{assignedSiteName}</span>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={UNASSIGNED_VALUE}>
                                  Unassigned
                                </SelectItem>
                                {sites.map((site) => (
                                  <SelectItem key={site.id} value={site.id}>
                                    {site.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {profile.assigned_site_id && (
                              <Link
                                href={`/sites/${profile.assigned_site_id}`}
                                className="shrink-0 text-xs font-medium text-safety hover:underline"
                              >
                                Open
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Engineer Permissions Matrix & Presets */}
                    {!isProfileManager && (
                      <div className="space-y-3 rounded-xl border border-border/75 bg-muted/20 p-3.5 sm:p-4">
                        {/* Master Switch + Preset Buttons */}
                        <div className="flex flex-col gap-3 border-b border-border/60 pb-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="flex items-center gap-2.5">
                            <PermissionSwitch
                              checked={isFullAccess}
                              disabled={readOnly || isSaving}
                              label={`Full access for ${profile.full_name || profile.email}`}
                              onCheckedChange={() =>
                                handleToggleMasterFullAccess(profile)
                              }
                            />
                            <div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                                <span>Full access</span>
                                <InfoTooltip
                                  label="What does Full access mean?"
                                  text="Turns all six site editing permissions on or off at once for this engineer. It does not grant manager-only Team or Reports access."
                                />
                              </span>
                              <p className="text-[11px] text-muted-foreground">
                                Toggle all six permissions on or off at once
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 text-[11px] font-medium text-muted-foreground">
                              Presets:
                            </span>
                            {ENGINEER_PERMISSION_PRESETS.map((preset) => (
                              <Button
                                key={preset.id}
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={readOnly || isSaving}
                                onClick={() =>
                                  handleApplyPreset(
                                    profile,
                                    preset.label,
                                    preset.permissions
                                  )
                                }
                                className="h-7 px-2.5 text-[11px]"
                              >
                                {preset.label}
                              </Button>
                            ))}
                          </div>
                        </div>

                        {/* Individual Permission Toggles */}
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {ENGINEER_PERMISSION_META.map((perm) => {
                            const isEnabled = perms[perm.key]
                            return (
                              <div
                                key={perm.key}
                                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card px-3 py-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-foreground">
                                    {perm.label}
                                  </p>
                                  <p className="truncate text-[11px] text-muted-foreground">
                                    {perm.description}
                                  </p>
                                </div>
                                <PermissionSwitch
                                  checked={isEnabled}
                                  disabled={readOnly || isSaving}
                                  label={`${perm.label} for ${profile.full_name || profile.email}`}
                                  onCheckedChange={(next) =>
                                    handleToggleSinglePermission(
                                      profile,
                                      perm.key,
                                      next
                                    )
                                  }
                                />
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
