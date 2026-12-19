"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Play, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

const DEMO_ENGINEER_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? ""
const DEMO_ENGINEER_PASSWORD =
  process.env.NEXT_PUBLIC_DEMO_PASSWORD?.trim() ?? ""

const DEMO_MANAGER_EMAIL =
  process.env.NEXT_PUBLIC_DEMO_MANAGER_EMAIL?.trim() ?? ""
const DEMO_MANAGER_PASSWORD =
  process.env.NEXT_PUBLIC_DEMO_MANAGER_PASSWORD?.trim() ?? ""

interface TryDemoButtonProps {
  size?: "default" | "lg"
  showNote?: boolean
  noteAlign?: "left" | "center"
  className?: string
}

/**
 * Signs in using the configured read-only manager and/or engineer demo
 * credentials. Each button hides automatically when its env vars are unset.
 */
export function TryDemoButton({
  size = "default",
  showNote = true,
  noteAlign = "left",
  className,
}: TryDemoButtonProps) {
  const router = useRouter()
  const [loadingRole, setLoadingRole] = React.useState<
    "manager" | "engineer" | null
  >(null)

  const hasManagerDemo = Boolean(DEMO_MANAGER_EMAIL && DEMO_MANAGER_PASSWORD)
  const hasEngineerDemo = Boolean(DEMO_ENGINEER_EMAIL && DEMO_ENGINEER_PASSWORD)

  if (!hasManagerDemo && !hasEngineerDemo) {
    return null
  }

  async function handleDemoSignIn(mode: "manager" | "engineer") {
    const email = mode === "manager" ? DEMO_MANAGER_EMAIL : DEMO_ENGINEER_EMAIL
    const password =
      mode === "manager" ? DEMO_MANAGER_PASSWORD : DEMO_ENGINEER_PASSWORD

    setLoadingRole(mode)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error || !data.user) {
        toast.error(error?.message ?? "Unable to sign in to the demo account.")
        return
      }

      if (mode === "manager") {
        router.push("/dashboard")
        router.refresh()
        return
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, assigned_site_id")
        .eq("id", data.user.id)
        .maybeSingle()

      if (profile?.assigned_site_id) {
        router.push(`/sites/${profile.assigned_site_id}`)
      } else if (
        profile?.role === "manager" ||
        profile?.role === "demo_manager"
      ) {
        router.push("/dashboard")
      } else {
        router.push("/sites")
      }
      router.refresh()
    } catch {
      toast.error("Unable to start the demo right now. Please try again.")
    } finally {
      setLoadingRole(null)
    }
  }

  return (
    <div
      className={cn(
        "flex flex-col",
        noteAlign === "center" ? "items-center" : "items-start",
        className
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-2.5",
          noteAlign === "center" ? "justify-center" : "justify-start"
        )}
      >
        {hasManagerDemo && (
          <Button
            type="button"
            size={size}
            variant="secondary"
            disabled={loadingRole !== null}
            onClick={() => handleDemoSignIn("manager")}
            className="gap-1.5 border border-navy/25 bg-navy text-white hover:bg-navy/90 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {loadingRole === "manager" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Opening manager demo...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-4 text-safety" />
                <span>Try the manager demo</span>
              </>
            )}
          </Button>
        )}

        {hasEngineerDemo && (
          <Button
            type="button"
            size={size}
            variant="outline"
            disabled={loadingRole !== null}
            onClick={() => handleDemoSignIn("engineer")}
            className="gap-1.5 border-navy/30 bg-card hover:bg-accent dark:border-slate-600"
          >
            {loadingRole === "engineer" ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Opening engineer demo...</span>
              </>
            ) : (
              <>
                <Play className="size-3.5 fill-current text-safety" />
                <span>Try the engineer demo</span>
              </>
            )}
          </Button>
        )}
      </div>

      {showNote && (
        <span className="mt-1.5 text-[11px] text-muted-foreground">
          Read-only demo. No signup needed.
        </span>
      )}
    </div>
  )
}
