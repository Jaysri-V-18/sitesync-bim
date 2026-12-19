import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { GlobalIssuesTable } from "@/components/issues/global-issues-table"
import { RetryBanner } from "@/components/retry-banner"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  extractAuthorName,
  extractSiteName,
  isDemoManagerRole,
  isManagerNavigationRole,
  type IssueRecord,
  type IssueWithDetails,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

function IssuesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Card key={idx}>
            <CardHeader>
              <Skeleton className="h-5 w-64" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-4 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

async function GlobalIssuesContent() {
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

  const role =
    profile?.role ??
    (typeof user.user_metadata?.role === "string"
      ? user.user_metadata.role
      : "engineer")

  if (!isManagerNavigationRole(role)) {
    if (profile?.assigned_site_id) {
      redirect(`/sites/${profile.assigned_site_id}?tab=issues`)
    }
    redirect("/sites")
  }

  const [issuesResult, sitesResult] = await Promise.all([
    supabase
      .from("issues")
      .select(
        "id, site_id, created_by, title, description, severity, status, ifc_element_id, photo_url, created_at, sites(name), profiles(full_name)"
      )
      .order("created_at", { ascending: false }),
    supabase.from("sites").select("id, name").order("name", { ascending: true }),
  ])

  const queryError =
    issuesResult.error?.message ?? sitesResult.error?.message ?? null

  if (queryError) {
    return (
      <RetryBanner
        title="Could not load issues"
        message={queryError}
      />
    )
  }

  const rawIssues = (issuesResult.data ?? []) as IssueRecord[]
  const sites = (sitesResult.data ?? []) as SiteSummary[]

  const photoPaths = Array.from(
    new Set(
      rawIssues
        .map((i) => i.photo_url)
        .filter(
          (url): url is string =>
            Boolean(url) &&
            !url!.startsWith("http://") &&
            !url!.startsWith("https://")
        )
    )
  )

  const signedPhotoMap = new Map<string, string>()
  if (photoPaths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from("site-files")
      .createSignedUrls(photoPaths, 3600)

    if (signedList) {
      for (const item of signedList) {
        if (item.path && item.signedUrl) {
          signedPhotoMap.set(item.path, item.signedUrl)
        }
      }
    }
  }

  const issues: IssueWithDetails[] = rawIssues.map((issue) => ({
    ...issue,
    authorName: extractAuthorName(issue.profiles),
    siteName: extractSiteName(issue.sites),
    photoSignedUrl: issue.photo_url
      ? issue.photo_url.startsWith("http://") ||
        issue.photo_url.startsWith("https://")
        ? issue.photo_url
        : (signedPhotoMap.get(issue.photo_url) ?? null)
      : null,
  }))

  return (
    <GlobalIssuesTable
      initialIssues={issues}
      sites={sites}
      readOnly={isDemoManagerRole(role)}
    />
  )
}

export default function IssuesPage() {
  return (
    <Suspense fallback={<IssuesSkeleton />}>
      <GlobalIssuesContent />
    </Suspense>
  )
}
