import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Building2, Calendar, MapPin } from "lucide-react"
import { AddSiteDialog } from "@/components/dashboard/add-site-dialog"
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
import { Skeleton } from "@/components/ui/skeleton"
import {
  formatShortDate,
  isManagerNavigationRole,
  isRealManagerRole,
  SITE_STATUS_META,
  type SiteRecord,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function SitesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-28" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-2 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

async function SitesContent() {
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
    .select("role, assigned_site_id")
    .eq("id", user.id)
    .maybeSingle()

  const resolvedRole =
    profile?.role ??
    (typeof user.user_metadata?.role === "string"
      ? user.user_metadata.role
      : "engineer")
  const isManager = isManagerNavigationRole(resolvedRole)
  const isRealManager = isRealManagerRole(resolvedRole)

  if (!isManager && profile?.assigned_site_id) {
    redirect(`/sites/${profile.assigned_site_id}`)
  }

  const { data, error: sitesError } = await supabase
    .from("sites")
    .select(
      "id, name, location, client, start_date, end_date, status, progress_percent, ifc_file_url, created_at"
    )
    .order("created_at", { ascending: false })

  const sites = (data ?? []) as SiteRecord[]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Sites
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Construction sites, timelines, and per-site 3D BIM (IFC) workspaces.
          </p>
        </div>
        {isRealManager && <AddSiteDialog />}
      </div>

      {sitesError ? (
        <RetryBanner
          title="Could not load sites"
          message={sitesError.message}
        />
      ) : !isManager ? (
        <Card className="border-dashed">
          <CardHeader className="items-center py-14 text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-safety/15 text-safety">
              <Building2 className="size-6" />
            </div>
            <CardTitle className="text-lg">
              Your manager hasn&apos;t assigned you to a site yet
            </CardTitle>
            <CardDescription className="max-w-md">
              Once your project manager assigns you to a construction site on the
              Team page, your site workspace, progress logs, and 3D BIM model
              will open here automatically.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : sites.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="items-center py-10 text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
              <Building2 className="size-6" />
            </div>
            <CardTitle className="text-lg">No sites yet</CardTitle>
            <CardDescription className="max-w-md">
              Click &ldquo;Add New Site&rdquo; above to add your first construction
              project and unlock its daily log, budget, and 3D model.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sites.map((site) => {
            const statusMeta =
              SITE_STATUS_META[site.status] ?? SITE_STATUS_META.active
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
                        <CardTitle className="truncate text-base font-semibold group-hover:text-safety">
                          {site.name}
                        </CardTitle>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0" />
                          <span className="truncate">{site.location}</span>
                        </div>
                      </div>
                      <Badge variant="outline" className={statusMeta.className}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Client:{" "}
                      <span className="font-medium text-foreground">
                        {site.client}
                      </span>
                    </p>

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

                    <div className="flex items-center gap-1.5 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                      <Calendar className="size-3.5" />
                      <span>
                        {formatShortDate(site.start_date)} &rarr;{" "}
                        {formatShortDate(site.end_date)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function SitesPage() {
  return (
    <Suspense fallback={<SitesSkeleton />}>
      <SitesContent />
    </Suspense>
  )
}
