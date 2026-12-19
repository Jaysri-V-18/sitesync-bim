"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
} from "lucide-react"
import { toast } from "sonner"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

const DEMO_EMAIL = (process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? "").toLowerCase()
const DEMO_MANAGER_EMAIL = (
  process.env.NEXT_PUBLIC_DEMO_MANAGER_EMAIL?.trim() ?? ""
).toLowerCase()

function isConfiguredDemoEmail(rawEmail: string): boolean {
  const lower = rawEmail.trim().toLowerCase()
  return Boolean(
    (DEMO_EMAIL && lower === DEMO_EMAIL) ||
      (DEMO_MANAGER_EMAIL && lower === DEMO_MANAGER_EMAIL)
  )
}

function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const code = searchParams.get("code")

  const [checkingSession, setCheckingSession] = React.useState(true)
  const [hasRecoverySession, setHasRecoverySession] = React.useState(false)
  const [isDemoAccount, setIsDemoAccount] = React.useState(false)
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [success, setSuccess] = React.useState(false)
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    let active = true
    const supabase = createClient()

    async function verifySession() {
      try {
        if (code) {
          await supabase.auth.exchangeCodeForSession(code)
        }
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!active) return
        if (user) {
          setHasRecoverySession(true)
          const userEmail = (user.email ?? "").toLowerCase()
          setIsDemoAccount(isConfiguredDemoEmail(userEmail))
        } else {
          setHasRecoverySession(false)
        }
      } catch {
        if (active) setHasRecoverySession(false)
      } finally {
        if (active) setCheckingSession(false)
      }
    }

    void verifySession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (
        (event === "PASSWORD_RECOVERY" ||
          event === "SIGNED_IN" ||
          event === "INITIAL_SESSION") &&
        session?.user
      ) {
        setHasRecoverySession(true)
        const userEmail = (session.user.email ?? "").toLowerCase()
        setIsDemoAccount(isConfiguredDemoEmail(userEmail))
        setCheckingSession(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [code])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (isDemoAccount) {
      setError("The demo account can't be changed.")
      return
    }

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.")
      return
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please enter the same password twice.")
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (updateError) {
        setError(updateError.message)
        return
      }

      setSuccess(true)
      toast.success("Your password has been updated")
    } catch {
      setError("Unable to update your password right now. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  if (checkingSession) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin text-safety" />
        <span>Verifying your reset link...</span>
      </div>
    )
  }

  if (isDemoAccount) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <Lock className="size-5" />
        </div>
        <p className="text-sm font-medium text-foreground">
          The demo account can&apos;t be changed.
        </p>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/login" />}
          className="h-9 w-full"
        >
          Back to sign in
        </Button>
      </div>
    )
  }

  if (!hasRecoverySession && !success) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Reset link expired or invalid
          </h2>
          <p className="text-sm text-muted-foreground">
            Please request a fresh password reset link from the forgot password
            page.
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <Button
            nativeButton={false}
            render={<Link href="/forgot-password" />}
            className="h-9 w-full bg-safety text-safety-foreground hover:bg-safety/90"
          >
            Request new reset link
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/login" />}
            className="h-9 w-full"
          >
            Back to sign in
          </Button>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Password updated
          </h2>
          <p className="text-sm text-muted-foreground">
            Your password has been changed. You can now open your SiteSync BIM
            workspace.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            router.push("/dashboard")
            router.refresh()
          }}
          className="h-9 w-full bg-safety text-safety-foreground hover:bg-safety/90"
        >
          Go to workspace
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="reset-password">New password</Label>
        <Input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          placeholder="At least 6 characters"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="h-9"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="reset-password-confirm">Confirm new password</Label>
        <Input
          id="reset-password-confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="h-9"
        />
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="h-9 w-full bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
      >
        {loading ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>Updating password...</span>
          </>
        ) : (
          "Update password"
        )}
      </Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a new password for your SiteSync BIM account"
    >
      <React.Suspense
        fallback={
          <div className="py-6 text-center text-sm text-muted-foreground">
            Loading password reset form...
          </div>
        }
      >
        <ResetPasswordForm />
      </React.Suspense>
    </AuthShell>
  )
}
