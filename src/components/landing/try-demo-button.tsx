"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Play } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

const DEMO_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? ""
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD?.trim() ?? ""

interface TryDemoButtonProps {
  size?: "default" | "lg"
  showNote?: boolean
  noteAlign?: "left" | "center"
  className?: string
}

/**
 * Signs in using the configured read-only demo credentials and redirects
 * directly to the demo user's assigned site workspace. Hidden when env vars are unset.
 */
export function TryDemoButton({
  size = "default",
  showNote = true,
  noteAlign = "left",
  className,
}: TryDemoButtonProps) {
  const router = useRouter()
  const [loading, setLoading] = React.useState(false)

  if (!DEMO_EMAIL || !DEMO_PASSWORD) {
    return null
  }

  async function handleDemoSignIn() {
    setLoading(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      })

      if (error || !data.user) {
        toast.error(error?.message ?? "Unable to sign in to the demo account.")
        return
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, assigned_site_id")
        .eq("id", data.user.id)
        .maybeSingle()

      if (profile?.assigned_site_id) {
        router.push(`/sites/${profile.assigned_site_id}`)
      } else if (profile?.role === "manager") {
        router.push("/dashboard")
      } else {
        router.push("/sites")
      }
      router.refresh()
    } catch {
      toast.error("Unable to start the demo right now. Please try again.")
    } finally {
      setLoading(false)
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
      <Button
        type="button"
        size={size}
        variant="secondary"
        disabled={loading}
        onClick={handleDemoSignIn}
        className="gap-1.5 border border-navy/20 bg-navy text-white hover:bg-navy/90 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>Opening demo...</span>
          </>
        ) : (
          <>
            <Play className="size-3.5 fill-current text-safety" />
            <span>Try the demo</span>
          </>
        )}
      </Button>
      {showNote && (
        <span className="mt-1.5 text-[11px] text-muted-foreground">
          Read-only demo. No signup needed.
        </span>
      )}
    </div>
  )
}
