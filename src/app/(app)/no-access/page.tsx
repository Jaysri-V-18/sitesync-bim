import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Building2, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { isManagerNavigationRole } from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/server"

async function NoAccessContent() {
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

  const isManager = isManagerNavigationRole(profile?.role)
  const primaryHref = isManager
    ? "/dashboard"
    : profile?.assigned_site_id
      ? `/sites/${profile.assigned_site_id}`
      : "/sites"

  const primaryLabel = isManager
    ? "Back to Dashboard"
    : profile?.assigned_site_id
      ? "Open My Assigned Site"
      : "Go to Sites"

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-8">
      <Card className="w-full max-w-md border-amber-500/35 text-center shadow-sm">
        <CardHeader className="items-center pb-2">
          <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="size-6" />
          </div>
          <p className="font-mono text-xs font-semibold tracking-wider text-amber-600 uppercase dark:text-amber-400">
            Access Restricted
          </p>
          <CardTitle className="text-xl">
            You don&apos;t have access to this site
          </CardTitle>
          <CardDescription>
            Site engineers can only view and submit updates for the construction site assigned by their project manager.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-center gap-2.5 pt-4">
          <Button
            nativeButton={false}
            render={<Link href={primaryHref} />}
            className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
          >
            <Building2 className="size-4" />
            <span>{primaryLabel}</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default function NoAccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Skeleton className="h-64 w-full max-w-md rounded-xl" />
        </div>
      }
    >
      <NoAccessContent />
    </Suspense>
  )
}
