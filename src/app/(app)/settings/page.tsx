import { Suspense } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { createClient } from "@/lib/supabase/server"

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  )
}

async function SettingsContent() {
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
    .select("full_name, email, role, assigned_site_id")
    .eq("id", user.id)
    .maybeSingle()

  const role: "manager" | "engineer" =
    (profile?.role ?? user.user_metadata?.role) === "manager"
      ? "manager"
      : "engineer"
  const email = user.email ?? profile?.email ?? ""
  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : ""
  const fullName =
    profile?.full_name || metaName || email.split("@")[0] || "User"

  const assignedSiteId = profile?.assigned_site_id ?? null
  let assignedSiteName: string | null = null
  if (assignedSiteId) {
    const { data: site } = await supabase
      .from("sites")
      .select("name")
      .eq("id", assignedSiteId)
      .maybeSingle()
    assignedSiteName = site?.name ?? null
  }

  const configuredDemoEmail =
    process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim().toLowerCase() ?? ""
  const serverIsDemoAccount = Boolean(
    configuredDemoEmail && email.trim().toLowerCase() === configuredDemoEmail
  )

  return (
    <ProfileSettingsForm
      userId={user.id}
      email={email}
      initialFullName={fullName}
      role={role}
      assignedSiteId={assignedSiteId}
      assignedSiteName={assignedSiteName}
      serverIsDemoAccount={serverIsDemoAccount}
    />
  )
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  )
}
