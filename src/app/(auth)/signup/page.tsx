"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  HardHat,
  Loader2,
} from "lucide-react"
import { AuthShell } from "@/components/auth-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

type UserRole = "manager" | "engineer"

const ROLE_OPTIONS: {
  value: UserRole
  label: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  {
    value: "manager",
    label: "Manager",
    description: "Full access across all sites, reports, and BIM models",
    icon: Building2,
  },
  {
    value: "engineer",
    label: "Site Engineer",
    description: "Upload photos, logs, and issues for your assigned site",
    icon: HardHat,
  },
]

export default function SignupPage() {
  const router = useRouter()
  const [fullName, setFullName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [role, setRole] = React.useState<UserRole>("engineer")
  const [error, setError] = React.useState<string | null>(null)
  const [confirmationSent, setConfirmationSent] = React.useState(false)
  const [loading, setLoading] = React.useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const supabase = createClient()
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })

      if (signUpError) {
        setError(signUpError.message)
        return
      }

      if (data.session) {
        router.push("/")
        router.refresh()
        return
      }

      setConfirmationSent(true)
    } catch {
      setError("Unable to create your account right now. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Create your SiteSync account"
      subtitle="Choose a demo role to test manager or site engineer permissions"
    >
      {confirmationSent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-safety/15 text-safety">
            <CheckCircle2 className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Check your email to confirm
            </h2>
            <p className="text-sm text-muted-foreground">
              We sent a verification link to{" "}
              <span className="font-medium text-foreground">{email}</span>.
              Confirm your email address and then sign in.
            </p>
          </div>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/login" />}
            className="h-9 w-full"
          >
            Back to sign in
          </Button>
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
            <Label htmlFor="full-name">Full name</Label>
            <Input
              id="full-name"
              type="text"
              autoComplete="name"
              required
              placeholder="Alex Rivera"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Work email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="alex@sitesync.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-2">
            <Label>Role (Demo selector)</Label>
            <div className="grid grid-cols-2 gap-2.5">
              {ROLE_OPTIONS.map((option) => {
                const Icon = option.icon
                const selected = role === option.value

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setRole(option.value)}
                    aria-pressed={selected}
                    className={cn(
                      "flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors",
                      selected
                        ? "border-safety bg-safety/10 text-foreground ring-1 ring-safety/40"
                        : "border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={cn(
                          "size-4",
                          selected ? "text-safety" : "text-muted-foreground"
                        )}
                      />
                      <span className="text-sm font-medium text-foreground">
                        {option.label}
                      </span>
                    </div>
                    <span className="text-[11px] leading-snug text-muted-foreground">
                      {option.description}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="h-9 w-full bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating account...
              </>
            ) : (
              "Create account"
            )}
          </Button>

          <p className="pt-1 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-safety hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
