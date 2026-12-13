"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Building2, HardHat, Loader2, Shield, Users } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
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
import type { ProfileRecord, SiteSummary, UserRole } from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

interface TeamManagementTableProps {
  initialProfiles: ProfileRecord[]
  sites: SiteSummary[]
  currentUserId: string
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

/**
 * Manager workspace table for assigning engineers to sites and updating user roles.
 */
export function TeamManagementTable({
  initialProfiles,
  sites,
  currentUserId,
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

  async function handleRoleChange(
    profile: ProfileRecord,
    nextValue: string | null
  ) {
    if (!nextValue || (nextValue !== "manager" && nextValue !== "engineer")) {
      return
    }
    const nextRole = nextValue as UserRole
    if (nextRole === profile.role) return
    if (profile.id === currentUserId) {
      toast.error("You cannot change your own manager role.")
      return
    }

    const previousProfiles = profiles
    const nextSiteId = nextRole === "manager" ? null : profile.assigned_site_id
    setSavingUserId(profile.id)
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === profile.id
          ? { ...p, role: nextRole, assigned_site_id: nextSiteId }
          : p
      )
    )

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("profiles")
        .update({ role: nextRole, assigned_site_id: nextSiteId })
        .eq("id", profile.id)

      if (error) {
        setProfiles(previousProfiles)
        toast.error(error.message)
        return
      }

      toast.success(
        `${profile.full_name || profile.email} is now a ${nextRole === "manager" ? "Manager" : "Site Engineer"}`
      )
      router.refresh()
    } catch {
      setProfiles(previousProfiles)
      toast.error("Failed to update user role.")
    } finally {
      setSavingUserId(null)
    }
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
            Assign site engineers to construction sites and manage workspace roles.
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

      {/* Team List Card */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4 text-safety" />
            Workspace Members ({profiles.length})
          </CardTitle>
          <CardDescription>
            Changes to roles and site assignments take effect immediately.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {profiles.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No user profiles found yet.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {/* Desktop Column Header */}
              <div className="hidden grid-cols-12 gap-4 bg-muted/35 px-6 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase md:grid">
                <div className="col-span-4">Member</div>
                <div className="col-span-3">Email</div>
                <div className="col-span-2">Role</div>
                <div className="col-span-3">Assigned Site</div>
              </div>

              {profiles.map((profile) => {
                const isSelf = profile.id === currentUserId
                const isSaving = savingUserId === profile.id
                const assignedSiteName = profile.assigned_site_id
                  ? siteNameById.get(profile.assigned_site_id) ?? "Assigned site"
                  : "Unassigned"

                return (
                  <div
                    key={profile.id}
                    className="grid grid-cols-1 items-center gap-3 px-4 py-4 sm:px-6 md:grid-cols-12 md:gap-4"
                  >
                    {/* Name + Avatar */}
                    <div className="flex items-center gap-3 md:col-span-4">
                      <Avatar size="default" className="size-9 shrink-0">
                        <AvatarFallback className="bg-navy text-xs font-semibold text-navy-foreground dark:bg-safety dark:text-safety-foreground">
                          {getInitials(profile.full_name, profile.email)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {profile.full_name || "Unnamed User"}
                          </span>
                          {isSelf && (
                            <Badge variant="secondary" className="text-[10px]">
                              You
                            </Badge>
                          )}
                          {isSaving && (
                            <Loader2 className="size-3.5 animate-spin text-safety" />
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground md:hidden">
                          {profile.email || "No email stored"}
                        </p>
                      </div>
                    </div>

                    {/* Email (Desktop) */}
                    <div className="hidden min-w-0 text-sm text-muted-foreground md:col-span-3 md:block">
                      <span className="block truncate">
                        {profile.email || "—"}
                      </span>
                    </div>

                    {/* Role Selector */}
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 md:col-span-2 md:block">
                      <span className="text-xs font-medium text-muted-foreground md:hidden">
                        Role
                      </span>
                      <Select
                        value={profile.role}
                        onValueChange={(value) =>
                          handleRoleChange(profile, value)
                        }
                        disabled={isSelf || isSaving}
                      >
                        <SelectTrigger
                          aria-label={`Role for ${profile.full_name || profile.email}`}
                          className="h-9 w-full sm:w-36 md:w-full"
                        >
                          <span className="truncate">
                            {profile.role === "manager" ? "Manager" : "Engineer"}
                          </span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manager">Manager</SelectItem>
                          <SelectItem value="engineer">Engineer</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Assigned Site Selector */}
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 md:col-span-3 md:block">
                      <span className="text-xs font-medium text-muted-foreground md:hidden">
                        Assigned Site
                      </span>
                      {profile.role === "manager" ? (
                        <div className="inline-flex h-9 w-full items-center gap-1.5 rounded-lg border border-border/60 bg-muted/30 px-3 text-xs text-muted-foreground sm:w-48 md:w-full">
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
                            disabled={isSaving}
                          >
                            <SelectTrigger
                              aria-label={`Assigned site for ${profile.full_name || profile.email}`}
                              className="h-9 w-full sm:w-48 md:w-full"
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
                              className="hidden shrink-0 text-xs font-medium text-safety hover:underline xl:inline"
                            >
                              Open
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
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
