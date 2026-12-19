"use client"

import * as React from "react"
import Link from "next/link"
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

const DEMO_EMAIL = (process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? "").toLowerCase()

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("")
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError("Please enter your work email address.")
      return
    }

    setLoading(true)
    try {
      // Never send a reset link for the read-only demo account, while still
      // displaying the identical confirmation message.
      if (DEMO_EMAIL && trimmedEmail.toLowerCase() === DEMO_EMAIL) {
        setSubmittedEmail(trimmedEmail)
        return
      }

      const supabase = createClient()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      )

      if (resetError) {
        const lower = resetError.message.toLowerCase()
        if (lower.includes("rate limit") || lower.includes("too many")) {
          setError(
            "Too many reset requests. Please wait a minute and try again."
          )
          return
        }
        if (lower.includes("invalid email") || lower.includes("unable to validate")) {
          setError("Please enter a valid email address.")
          return
        }
        // For any non-validation auth response (such as unknown email), show
        // the exact same confirmation message so account existence is never leaked.
      }

      setSubmittedEmail(trimmedEmail)
    } catch {
      setError("Unable to send reset link right now. Please check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send you a link to choose a new password"
    >
      {submittedEmail ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-safety/15 text-safety">
            <CheckCircle2 className="size-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-foreground">
              Check your email
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              If an account exists for{" "}
              <span className="font-medium text-foreground">
                {submittedEmail}
              </span>
              , we&apos;ve sent a password reset link. Please check your inbox
              and spam folder.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/login" />}
              className="h-9 w-full gap-1.5"
            >
              <ArrowLeft className="size-4" />
              <span>Back to sign in</span>
            </Button>
          </div>
        </div>
      ) : (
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
            <Label htmlFor="forgot-email">Work email</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              placeholder="engineer@sitesync.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
                <span>Sending reset link...</span>
              </>
            ) : (
              "Send reset link"
            )}
          </Button>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-medium text-safety hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
